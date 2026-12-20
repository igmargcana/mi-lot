-- 0007 (Phase 2): campaign guards, status transitions, staff reservations, lucky pick, customer search

-- ---------------------------------------------------------------------------
-- Campaign guards
--  * New campaigns always start as Draft without a permit, created by the caller.
--  * Digits cannot change once numbers exist; the range cannot shrink past live numbers.
--  * A campaign with registrations cannot be deleted (only directly; cascades from an organization pass).
-- ---------------------------------------------------------------------------
create or replace function public.campaigns_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if not public.is_service_call() then
      new.status := 'draft';
      new.permit_reference := null;
      new.permit_confirmed_by := null;
      new.permit_confirmed_at := null;
      new.created_by := auth.uid();
    end if;
    return new;
  end if;

  if tg_op = 'DELETE' then
    if pg_trigger_depth() = 1 and exists (select 1 from public.registrations where campaign_id = old.id) then
      raise exception 'CAMPAIGN_HAS_REGISTRATIONS';
    end if;
    return old;
  end if;

  if new.digits <> old.digits and exists (select 1 from public.tickets where campaign_id = old.id) then
    raise exception 'NUMBERS_LOCKED';
  end if;
  if (new.range_start > old.range_start or new.range_end < old.range_end) and exists (
      select 1 from public.tickets
       where campaign_id = old.id and status in ('reserved', 'registered', 'paid', 'blocked')
         and (number < new.range_start or number > new.range_end)) then
    raise exception 'RANGE_EXCLUDES_TICKETS';
  end if;
  return new;
end $$;

create trigger campaigns_guard_insert before insert on public.campaigns
  for each row execute function public.campaigns_guard();
create trigger campaigns_guard_update before update of digits, range_start, range_end on public.campaigns
  for each row execute function public.campaigns_guard();
create trigger campaigns_guard_delete before delete on public.campaigns
  for each row execute function public.campaigns_guard();

-- ---------------------------------------------------------------------------
-- Campaign status with allowed transitions (permit gate unchanged)
-- ---------------------------------------------------------------------------
create or replace function public.set_campaign_status(
  p_campaign uuid, p_status public.campaign_status, p_permit_reference text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_allowed public.campaign_status[];
begin
  select * into v_c from public.campaigns where id = p_campaign for update;
  if not found or not public.has_org_role(v_c.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if p_status = v_c.status then return; end if;

  v_allowed := case v_c.status
    when 'draft'    then array['active', 'cancelled']
    when 'active'   then array['paused', 'closed', 'cancelled']
    when 'paused'   then array['active', 'closed', 'cancelled']
    when 'sold_out' then array['paused', 'closed', 'cancelled']
    when 'closed'   then array['active', 'completed', 'cancelled']
    else array[]::text[]
  end::public.campaign_status[];
  if not (p_status = any (v_allowed)) then
    raise exception 'INVALID_STATUS_CHANGE' using detail = v_c.status::text || '->' || p_status::text;
  end if;

  if p_status = 'active' and v_c.permit_confirmed_at is null then
    if coalesce(trim(p_permit_reference), '') = '' then
      raise exception 'PERMIT_REQUIRED' using detail = 'Confirm the local raffle permit before activating';
    end if;
    update public.campaigns
       set permit_reference = trim(p_permit_reference), permit_confirmed_by = auth.uid(), permit_confirmed_at = now()
     where id = p_campaign;
  end if;

  update public.campaigns set status = p_status where id = p_campaign;
  perform public.write_audit(v_c.organization_id, 'campaign_status', 'campaigns', p_campaign,
                             jsonb_build_object('status', v_c.status), jsonb_build_object('status', p_status));
  if p_status = 'active' then
    perform public.refresh_sold_out(p_campaign);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- register_tickets: staff may hold numbers as a timed reservation (p_reserve_minutes)
-- ---------------------------------------------------------------------------
drop function public.register_tickets(uuid, integer[], jsonb, public.registration_source, uuid, text, boolean, jsonb, text);

create function public.register_tickets(
  p_campaign uuid,
  p_numbers integer[],
  p_customer jsonb,
  p_source public.registration_source,
  p_payment_method uuid default null,
  p_notes text default null,
  p_terms_accepted boolean default false,
  p_payment jsonb default null,
  p_ip_hash text default null,
  p_reserve_minutes integer default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_numbers integer[];
  v_taken integer[];
  v_customer_id uuid;
  v_reg_id uuid;
  v_ref text;
  v_locale text := coalesce(p_customer ->> 'locale', 'pap');
  v_phone text := p_customer ->> 'phone_e164';
  v_name text := trim(coalesce(p_customer ->> 'full_name', ''));
  v_expires timestamptz;
  v_minutes integer;
  v_token text;
  v_tokens jsonb := '[]'::jsonb;
  v_n integer;
  v_ticket_status public.ticket_status;
  v_pay_status public.payment_status;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  if not found then
    raise exception 'CAMPAIGN_NOT_FOUND';
  end if;

  -- Who may call
  if p_source = 'staff' then
    if not public.has_org_role(v_c.organization_id, array['admin', 'sales_agent']::public.member_role[]) then
      raise exception 'FORBIDDEN';
    end if;
    if v_c.status not in ('active', 'paused') then
      raise exception 'CAMPAIGN_NOT_OPEN' using detail = v_c.status::text;
    end if;
    if p_reserve_minutes is not null and (p_reserve_minutes < 5 or p_reserve_minutes > 43200) then
      raise exception 'INVALID_RESERVATION';
    end if;
    v_minutes := p_reserve_minutes;
  else
    if not public.is_service_call() then
      raise exception 'FORBIDDEN' using detail = 'Public registrations must come through the server';
    end if;
    if v_c.status <> 'active' then
      raise exception 'CAMPAIGN_NOT_OPEN' using detail = v_c.status::text;
    end if;
    if (v_c.registration_opens_at is not null and now() < v_c.registration_opens_at)
       or (v_c.registration_closes_at is not null and now() > v_c.registration_closes_at) then
      raise exception 'REGISTRATION_WINDOW_CLOSED';
    end if;
    if not p_terms_accepted then
      raise exception 'TERMS_NOT_ACCEPTED';
    end if;
    v_minutes := v_c.reservation_minutes;
  end if;

  -- Validate input
  if v_locale not in ('pap', 'nl', 'en') then v_locale := 'pap'; end if;
  if length(v_name) < 2 then raise exception 'INVALID_NAME'; end if;
  if v_phone is null or v_phone !~ '^\+[1-9][0-9]{6,14}$' then raise exception 'INVALID_PHONE'; end if;

  select array_agg(distinct n order by n) into v_numbers from unnest(p_numbers) as n;
  if v_numbers is null or cardinality(v_numbers) = 0 then raise exception 'NO_NUMBERS'; end if;
  if cardinality(v_numbers) > v_c.max_numbers_per_registration then
    raise exception 'TOO_MANY_NUMBERS' using detail = v_c.max_numbers_per_registration::text;
  end if;
  if exists (select 1 from unnest(v_numbers) n where n < v_c.range_start or n > v_c.range_end) then
    raise exception 'NUMBER_OUT_OF_RANGE';
  end if;

  -- Fast path check (the unique index below is the real guarantee)
  select array_agg(number order by number) into v_taken from public.tickets
   where campaign_id = p_campaign and number = any (v_numbers)
     and status in ('reserved', 'registered', 'paid', 'blocked');
  if v_taken is not null then
    raise exception 'NUMBERS_TAKEN' using detail = array_to_string(v_taken, ',');
  end if;

  -- Customer (one per phone per organization)
  insert into public.customers (organization_id, full_name, phone_e164, email, locale, whatsapp_consent_at)
  values (v_c.organization_id, v_name, v_phone, nullif(lower(trim(p_customer ->> 'email')), ''), v_locale,
          case when (p_customer ->> 'whatsapp_consent')::boolean then now() end)
  on conflict (organization_id, phone_e164) do update
     set full_name = excluded.full_name,
         email = coalesce(excluded.email, public.customers.email),
         locale = excluded.locale,
         whatsapp_consent_at = coalesce(public.customers.whatsapp_consent_at, excluded.whatsapp_consent_at)
  returning id into v_customer_id;

  v_ref := 'ML-' || to_char(now() at time zone 'America/Curacao', 'YY') || '-'
           || lpad(nextval('public.registration_ref_seq')::text, 6, '0');

  insert into public.registrations (organization_id, campaign_id, customer_id, reference_code, source, created_by,
                                    amount_due, payment_method_id, locale, terms_accepted_at, privacy_accepted_at,
                                    ip_hash, notes)
  values (v_c.organization_id, p_campaign, v_customer_id, v_ref, p_source, auth.uid(),
          round(v_c.ticket_price * cardinality(v_numbers), 2), p_payment_method, v_locale,
          case when p_terms_accepted then now() end, case when p_terms_accepted then now() end,
          p_ip_hash, nullif(trim(p_notes), ''))
  returning id into v_reg_id;

  v_ticket_status := case when v_minutes is not null then 'reserved' else 'registered' end;

  begin
    foreach v_n in array v_numbers loop
      v_token := public.new_verify_token();
      insert into public.tickets (organization_id, campaign_id, registration_id, number, digits, status, verify_token_hash)
      values (v_c.organization_id, p_campaign, v_reg_id, v_n, v_c.digits, v_ticket_status, public.sha256_hex(v_token));
      v_tokens := v_tokens || jsonb_build_object('number', v_n, 'label', lpad(v_n::text, v_c.digits, '0'), 'token', v_token);
    end loop;
  exception when unique_violation then
    -- Someone committed the same number a moment ago: report which ones
    select array_agg(number order by number) into v_taken from public.tickets
     where campaign_id = p_campaign and number = any (v_numbers)
       and status in ('reserved', 'registered', 'paid', 'blocked');
    raise exception 'NUMBERS_TAKEN' using detail = coalesce(array_to_string(v_taken, ','), '');
  end;

  if v_ticket_status = 'reserved' then
    v_expires := now() + make_interval(mins => v_minutes);
    insert into public.reservations (organization_id, registration_id, expires_at, history)
    values (v_c.organization_id, v_reg_id, v_expires,
            jsonb_build_array(jsonb_build_object('at', now(), 'event', 'created', 'expires_at', v_expires, 'by', auth.uid())));
  end if;

  -- Optional immediate payment for staff registrations
  if p_source = 'staff' and p_payment is not null and coalesce((p_payment ->> 'amount')::numeric, 0) > 0 then
    perform public.record_payment(v_reg_id, (p_payment ->> 'amount')::numeric,
                                  nullif(p_payment ->> 'method_id', '')::uuid, now(),
                                  nullif(p_payment ->> 'reference', ''), nullif(p_payment ->> 'notes', ''), null);
  end if;

  perform public.refresh_sold_out(p_campaign);
  perform public.write_audit(v_c.organization_id, 'register', 'registrations', v_reg_id, null,
    jsonb_build_object('numbers', v_numbers, 'source', p_source, 'reference', v_ref));

  select payment_status into v_pay_status from public.registrations where id = v_reg_id;

  return jsonb_build_object(
    'registration_id', v_reg_id,
    'reference_code', v_ref,
    'customer_id', v_customer_id,
    'amount_due', round(v_c.ticket_price * cardinality(v_numbers), 2),
    'payment_status', v_pay_status,
    'expires_at', v_expires,
    'tickets', v_tokens);
end $$;

revoke execute on function public.register_tickets(uuid, integer[], jsonb, public.registration_source, uuid, text, boolean, jsonb, text, integer) from public, anon;
grant execute on function public.register_tickets(uuid, integer[], jsonb, public.registration_source, uuid, text, boolean, jsonb, text, integer) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Lucky pick: random free numbers. Small ranges pick from the full free list; large ranges sample.
-- ---------------------------------------------------------------------------
create or replace function public.lucky_pick(p_campaign uuid, p_count integer default 1, p_exclude integer[] default '{}')
returns integer[] language plpgsql volatile security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_size bigint;
  v_result integer[] := '{}';
  v_n integer;
  v_tries integer := 0;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  if not found or not (public.has_org_role(v_c.organization_id) or public.is_service_call()) then
    raise exception 'FORBIDDEN';
  end if;
  p_count := least(greatest(coalesce(p_count, 1), 1), v_c.max_numbers_per_registration, 100);
  v_size := v_c.range_end - v_c.range_start + 1;

  if v_size <= 20000 then
    select coalesce(array_agg(n), '{}') into v_result from (
      select g.n from generate_series(v_c.range_start, v_c.range_end) as g(n)
       where not (g.n = any (coalesce(p_exclude, '{}')))
         and not exists (select 1 from public.tickets t
                          where t.campaign_id = p_campaign and t.number = g.n
                            and t.status in ('reserved', 'registered', 'paid', 'blocked'))
       order by random() limit p_count) s;
    return v_result;
  end if;

  while cardinality(v_result) < p_count and v_tries < p_count * 50 loop
    v_tries := v_tries + 1;
    v_n := v_c.range_start + floor(random() * v_size)::integer;
    if v_n = any (v_result) or v_n = any (coalesce(p_exclude, '{}')) then continue; end if;
    if exists (select 1 from public.tickets t
                where t.campaign_id = p_campaign and t.number = v_n
                  and t.status in ('reserved', 'registered', 'paid', 'blocked')) then continue; end if;
    v_result := v_result || v_n;
  end loop;
  return v_result;
end $$;

revoke execute on function public.lucky_pick(uuid, integer, integer[]) from public, anon;
grant execute on function public.lucky_pick(uuid, integer, integer[]) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Customer search with totals. Runs as the caller, so RLS limits it to their organizations.
-- p_query matches name, phone digits, or an exact ticket number label (e.g. 0042).
-- ---------------------------------------------------------------------------
create or replace function public.search_customers(
  p_org uuid,
  p_query text default null,
  p_campaign uuid default null,
  p_payment_status public.payment_status default null,
  p_from date default null,
  p_to date default null,
  p_limit integer default 50,
  p_offset integer default 0)
returns table (
  id uuid, full_name text, phone_e164 text, email text, locale text, whatsapp_consent_at timestamptz,
  created_at timestamptz, registrations bigint, tickets bigint, amount_due numeric, amount_paid numeric,
  last_registration_at timestamptz, total_count bigint)
language sql stable security invoker set search_path = '' as $$
  with q as (
    select nullif(trim(p_query), '') as text,
           nullif(regexp_replace(coalesce(p_query, ''), '\D', '', 'g'), '') as digits,
           '%' || replace(replace(replace(trim(coalesce(p_query, '')), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pattern
  ),
  base as (
    select c.* from public.customers c, q
     where c.organization_id = p_org
       and (q.text is null
            or c.full_name ilike q.pattern
            or c.email ilike q.pattern
            or (q.digits is not null and length(q.digits) >= 3 and c.phone_e164 like '%' || q.digits || '%')
            or exists (select 1 from public.tickets t join public.registrations r on r.id = t.registration_id
                        where r.customer_id = c.id and t.number_label = q.text
                          and (p_campaign is null or t.campaign_id = p_campaign)))
       and ((p_campaign is null and p_payment_status is null and p_from is null and p_to is null)
            or exists (select 1 from public.registrations r
                        where r.customer_id = c.id
                          and (p_campaign is null or r.campaign_id = p_campaign)
                          and (p_payment_status is null or r.payment_status = p_payment_status)
                          and (p_from is null or r.created_at >= (p_from::timestamp at time zone 'America/Curacao'))
                          and (p_to is null or r.created_at < ((p_to + 1)::timestamp at time zone 'America/Curacao'))))
  )
  select b.id, b.full_name, b.phone_e164, b.email, b.locale, b.whatsapp_consent_at, b.created_at,
         coalesce(a.regs, 0), coalesce(tk.n, 0), coalesce(a.due, 0), coalesce(a.paid, 0), a.last_at,
         count(*) over ()
    from base b
    left join lateral (
      select count(*) as regs, sum(r.amount_due) as due, sum(r.amount_paid) as paid, max(r.created_at) as last_at
        from public.registrations r
       where r.customer_id = b.id and r.payment_status not in ('cancelled', 'refunded')
         and (p_campaign is null or r.campaign_id = p_campaign)) a on true
    left join lateral (
      select count(*) as n from public.tickets t join public.registrations r on r.id = t.registration_id
       where r.customer_id = b.id and t.status in ('reserved', 'registered', 'paid')
         and (p_campaign is null or t.campaign_id = p_campaign)) tk on true
   order by a.last_at desc nulls last, b.full_name
   limit least(greatest(coalesce(p_limit, 50), 1), 200) offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke execute on function public.search_customers(uuid, text, uuid, public.payment_status, date, date, integer, integer) from public, anon;
grant execute on function public.search_customers(uuid, text, uuid, public.payment_status, date, date, integer, integer) to authenticated;

