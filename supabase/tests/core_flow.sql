-- Core business-flow smoke test. Runs in one transaction and rolls back, so it leaves no data behind.
-- Run against the DEV database only (SQL editor, psql, or the Supabase MCP execute_sql tool).
-- Every row in the final result should have ok = true.
begin;
create temp table t_results (step text, ok boolean, info text) on commit drop;
grant all on t_results to authenticated, service_role;

insert into auth.users (id, instance_id, email, raw_user_meta_data, aud, role)
values ('11111111-1111-1111-1111-111111111111', '00000000-0000-0000-0000-000000000000', 'admin@test.dev', '{"full_name":"Test Admin"}', 'authenticated', 'authenticated');

select set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  v_org uuid; v_c2 uuid; v_c7 uuid; r jsonb; r2 jsonb; v_reg uuid; s jsonb; v_err text; v_lbl text;
begin
  v_org := public.bootstrap_organization('Test Org', 'test-org');
  insert into t_results values ('bootstrap', v_org is not null, v_org::text);

  insert into public.campaigns (organization_id, name, slug, prize_name, ticket_price, digits, range_start, range_end, reservation_minutes)
  values (v_org, 'Two digit', 'two-digit', 'TV', 5, 2, 0, 99, 30) returning id into v_c2;
  insert into public.campaigns (organization_id, name, slug, prize_name, ticket_price, digits, range_start, range_end)
  values (v_org, 'Seven digit', 'seven-digit', 'Car', 10, 7, 0, 9999999) returning id into v_c7;

  begin
    perform public.set_campaign_status(v_c2, 'active');
    insert into t_results values ('activate without permit blocked', false, 'no error');
  exception when others then
    insert into t_results values ('activate without permit blocked', sqlerrm = 'PERMIT_REQUIRED', sqlerrm);
  end;
  perform public.set_campaign_status(v_c2, 'active', 'PERMIT-123');
  perform public.set_campaign_status(v_c7, 'active', 'PERMIT-124');

  r := public.register_tickets(v_c2, array[0, 7, 99], '{"full_name":"Ana Maria","phone_e164":"+59995123456","locale":"pap"}', 'staff');
  select string_agg(number_label, ',' order by number) into v_lbl from public.tickets where campaign_id = v_c2;
  insert into t_results values ('leading zeros 2-digit', v_lbl = '00,07,99', v_lbl);
  insert into t_results values ('amount due 3x5', (r->>'amount_due')::numeric = 15, r->>'amount_due');

  begin
    perform public.register_tickets(v_c2, array[5, 7], '{"full_name":"Bob","phone_e164":"+59995000001"}', 'staff');
    insert into t_results values ('duplicate blocked', false, 'no error');
  exception when others then
    get stacked diagnostics v_err = pg_exception_detail;
    insert into t_results values ('duplicate blocked', sqlerrm = 'NUMBERS_TAKEN' and v_err = '7', sqlerrm || ' ' || v_err);
  end;
  insert into t_results select 'number 5 not left behind', count(*) = 0, count(*)::text from public.tickets where campaign_id = v_c2 and number = 5;

  begin
    perform public.register_tickets(v_c2, array[12], '{"full_name":"Pub","phone_e164":"+59995000002"}', 'public', null, null, true);
    insert into t_results values ('public needs server', false, 'no error');
  exception when others then
    insert into t_results values ('public needs server', sqlerrm = 'FORBIDDEN', sqlerrm);
  end;

  v_reg := (r->>'registration_id')::uuid;
  r2 := public.record_payment(v_reg, 5);
  insert into t_results values ('partial payment', r2->>'payment_status' = 'partially_paid', r2->>'payment_status');
  r2 := public.record_payment(v_reg, 10);
  insert into t_results values ('full payment', r2->>'payment_status' = 'paid', r2->>'payment_status');
  insert into t_results select 'tickets paid', bool_and(status = 'paid'), string_agg(status::text, ',') from public.tickets where registration_id = v_reg;

  r := public.register_tickets(v_c7, array[123, 9999999], '{"full_name":"Carlos","phone_e164":"+5999700000"}', 'staff');
  select string_agg(number_label, ',' order by number) into v_lbl from public.tickets where campaign_id = v_c7;
  insert into t_results values ('leading zeros 7-digit', v_lbl = '0000123,9999999', v_lbl);
  s := public.campaign_stats(v_c7);
  insert into t_results values ('7-digit stats', (s->>'total')::bigint = 10000000 and (s->>'available')::bigint = 9999998, s::text);
  s := public.campaign_stats(v_c2);
  insert into t_results values ('2-digit stats', (s->>'paid')::int = 3 and (s->>'available')::int = 97 and (s->>'actual_revenue')::numeric = 15, s::text);
  perform public.block_numbers(v_c2, array[13], 'unlucky');
  s := public.campaign_stats(v_c2);
  insert into t_results values ('block number', (s->>'blocked')::int = 1 and (s->>'available')::int = 96, s->>'available');
end $$;

-- Public registration as the server (service role) with a reservation, then force expiry
select set_config('request.jwt.claims', '{"role":"service_role"}', true);
set local role service_role;
do $$
declare v_c uuid; r jsonb;
begin
  select id into v_c from public.campaigns where slug = 'two-digit';
  r := public.register_tickets(v_c, array[42, 43], '{"full_name":"Web Buyer","phone_e164":"+59995111111","whatsapp_consent":true}', 'public', null, null, true);
  insert into t_results select 'public reserved', bool_and(status = 'reserved'), string_agg(number_label || ':' || status, ',') from public.tickets where registration_id = (r->>'registration_id')::uuid;
  insert into t_results values ('public returns tokens', jsonb_array_length(r->'tickets') = 2, (r->'tickets'->0->>'label'));
  insert into t_results values ('verify token works', (public.verify_ticket(r->'tickets'->0->>'token')->>'found')::boolean, public.verify_ticket(r->'tickets'->0->>'token')::text);
  insert into t_results values ('bad token not found', not (public.verify_ticket('nope')->>'found')::boolean, 'ok');
end $$;
reset role;
update public.reservations set expires_at = now() - interval '1 minute';
select public.release_expired_reservations();
insert into t_results
  select 'expired reservation released', bool_and(t.status = 'expired'), string_agg(t.number_label || ':' || t.status, ',')
    from public.tickets t join public.campaigns c on c.id = t.campaign_id where c.slug = 'two-digit' and t.number in (42, 43);
insert into t_results
  select 'paid tickets kept', bool_and(t.status = 'paid'), string_agg(t.number_label || ':' || t.status, ',')
    from public.tickets t join public.campaigns c on c.id = t.campaign_id where c.slug = 'two-digit' and t.number in (0, 7, 99);
insert into t_results
  select 'audit written', count(*) > 5, count(*)::text from public.audit_logs a join public.organizations o on o.id = a.organization_id where o.slug = 'test-org';

select * from t_results;
rollback;
