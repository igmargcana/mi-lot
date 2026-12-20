-- 0003: business functions. All writes to transactional tables happen here, in one transaction each.

-- ---------------------------------------------------------------------------
-- Organization bootstrap and membership
-- ---------------------------------------------------------------------------
create or replace function public.bootstrap_organization(p_name text, p_slug text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_org uuid;
  v_first boolean;
begin
  if v_uid is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  v_first := not exists (select 1 from public.organizations);
  if not v_first and not public.is_super_admin() then
    raise exception 'FORBIDDEN' using detail = 'Only a super admin can create more organizations';
  end if;

  insert into public.organizations (name, slug) values (trim(p_name), lower(trim(p_slug))) returning id into v_org;
  insert into public.organization_members (organization_id, user_id, role) values (v_org, v_uid, 'admin');
  if v_first then
    update public.profiles set is_super_admin = true where id = v_uid;
  end if;

  insert into public.payment_methods (organization_id, kind, name, sort_order) values
    (v_org, 'cash', '{"pap": "Kèsh", "nl": "Contant", "en": "Cash"}', 1),
    (v_org, 'bank_transfer', '{"pap": "Transferensia di banko", "nl": "Bankoverschrijving", "en": "Bank transfer"}', 2);

  insert into public.application_settings (organization_id, key, value) values
    (v_org, 'reservation_default_minutes', '1440'),
    (v_org, 'retention_months', '24'),
    (v_org, 'mask_phone_on_tickets', 'true'),
    (v_org, 'public_rate_limit', '{"per_ip_per_10_min": 5, "max_numbers": 20}'),
    (v_org, 'whatsapp_enabled', 'false'),
    (v_org, 'require_mfa_for_admins', 'false');

  insert into public.message_templates (organization_id, key, locale, body) values
    (v_org, 'registration_confirmation', 'pap',
     E'Saludo {{customer_name}},\n\nMasha danki pa bo registrashon na {{campaign_name}}.\n\nBo number di lot ta: {{ticket_numbers}}.\n\nTotal: XCG {{total_amount}}\n\nStatus: {{payment_status}}\n\nAki ta bo lot digital.\n\nMasha suerte!\n\nMi Lot – Digital Raffle Manager'),
    (v_org, 'registration_confirmation', 'nl',
     E'Beste {{customer_name}},\n\nHartelijk dank voor je registratie bij {{campaign_name}}.\n\nJe lotnummer(s): {{ticket_numbers}}.\n\nTotaal: XCG {{total_amount}}\n\nStatus: {{payment_status}}\n\nHier is je digitale lot.\n\nVeel geluk!\n\nMi Lot – Digital Raffle Manager'),
    (v_org, 'registration_confirmation', 'en',
     E'Hello {{customer_name}},\n\nThank you for registering for {{campaign_name}}.\n\nYour ticket number(s): {{ticket_numbers}}.\n\nTotal: XCG {{total_amount}}\n\nStatus: {{payment_status}}\n\nHere is your digital ticket.\n\nGood luck!\n\nMi Lot – Digital Raffle Manager'),
    (v_org, 'payment_confirmation', 'pap',
     E'Saludo {{customer_name}},\n\nNos a risibí bo pago pa {{campaign_name}}. Bo number(nan) {{ticket_numbers}} ta PAGÁ.\n\nMasha suerte!'),
    (v_org, 'payment_confirmation', 'nl',
     E'Beste {{customer_name}},\n\nWe hebben je betaling voor {{campaign_name}} ontvangen. Je nummer(s) {{ticket_numbers}} zijn BETAALD.\n\nVeel geluk!'),
    (v_org, 'payment_confirmation', 'en',
     E'Hello {{customer_name}},\n\nWe received your payment for {{campaign_name}}. Your number(s) {{ticket_numbers}} are PAID.\n\nGood luck!'),
    (v_org, 'reservation_expired', 'pap',
     E'Saludo {{customer_name}},\n\nBo reservashon pa {{ticket_numbers}} na {{campaign_name}} a vense pasobra nos no a risibí pago.'),
    (v_org, 'reservation_expired', 'nl',
     E'Beste {{customer_name}},\n\nJe reservering voor {{ticket_numbers}} bij {{campaign_name}} is verlopen omdat er geen betaling is ontvangen.'),
    (v_org, 'reservation_expired', 'en',
     E'Hello {{customer_name}},\n\nYour reservation for {{ticket_numbers}} in {{campaign_name}} has expired because no payment was received.');

  return v_org;
end $$;

create or replace function public.invite_member(p_org uuid, p_email text, p_role public.member_role)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(trim(p_email));
  v_user uuid;
begin
  if not public.has_org_role(p_org, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'INVALID_EMAIL';
  end if;

  select id into v_user from auth.users where lower(email) = v_email;
  if v_user is not null then
    insert into public.profiles (id, email) values (v_user, v_email) on conflict (id) do nothing;
    insert into public.organization_members (organization_id, user_id, role)
    values (p_org, v_user, p_role)
    on conflict (organization_id, user_id) do update set role = excluded.role, active = true;
    return 'added';
  end if;

  insert into public.organization_invitations (organization_id, email, role, invited_by)
  values (p_org, v_email, p_role, auth.uid())
  on conflict (organization_id, email) where accepted_at is null do update set role = excluded.role;
  return 'invited';
end $$;

create or replace function public.update_member(p_member uuid, p_role public.member_role, p_active boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_row public.organization_members;
begin
  select * into v_row from public.organization_members where id = p_member;
  if not found or not public.has_org_role(v_row.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if v_row.user_id = auth.uid() and (p_role <> 'admin' or not p_active) then
    raise exception 'CANNOT_DEMOTE_SELF';
  end if;
  update public.organization_members set role = p_role, active = p_active where id = p_member;
end $$;

-- ---------------------------------------------------------------------------
-- Campaign status (permit gate)
-- ---------------------------------------------------------------------------
create or replace function public.set_campaign_status(
  p_campaign uuid, p_status public.campaign_status, p_permit_reference text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
begin
  select * into v_c from public.campaigns where id = p_campaign for update;
  if not found or not public.has_org_role(v_c.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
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
end $$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
create or replace function public.new_verify_token()
returns text language sql volatile set search_path = '' as $$
  select translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/=', '-_');
$$;

create or replace function public.sha256_hex(p_text text)
returns text language sql immutable set search_path = '' as $$
  select encode(extensions.digest(p_text, 'sha256'), 'hex');
$$;

create or replace function public.refresh_sold_out(p_campaign uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_live bigint;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  select count(*) into v_live from public.tickets
   where campaign_id = p_campaign and status in ('reserved', 'registered', 'paid', 'blocked');
  if v_c.status = 'active' and v_live >= (v_c.range_end - v_c.range_start + 1) then
    update public.campaigns set status = 'sold_out' where id = p_campaign;
  elsif v_c.status = 'sold_out' and v_live < (v_c.range_end - v_c.range_start + 1) then
    update public.campaigns set status = 'active' where id = p_campaign;
  end if;
end $$;

-- Recalculate a registration from its payments and move its tickets accordingly.
create or replace function public.recompute_registration(p_registration uuid)
returns public.payment_status language plpgsql security definer set search_path = '' as $$
declare
  v_reg public.registrations;
  v_paid numeric(12, 2);
  v_status public.payment_status;
begin
  select * into v_reg from public.registrations where id = p_registration for update;
  if v_reg.payment_status in ('cancelled', 'refunded') then
    return v_reg.payment_status;
  end if;

  select coalesce(sum(amount), 0) into v_paid from public.payments
   where registration_id = p_registration and status = 'recorded' and review_state in ('not_needed', 'approved');

  v_status := case
    when v_paid >= v_reg.amount_due then 'paid'
    when v_paid > 0 then 'partially_paid'
    else 'pending' end;

  update public.registrations set amount_paid = v_paid, payment_status = v_status where id = p_registration;

  if v_status = 'paid' then
    update public.tickets set status = 'paid', status_changed_at = now()
     where registration_id = p_registration and status in ('reserved', 'registered');
  elsif v_status = 'partially_paid' then
    update public.tickets set status = 'registered', status_changed_at = now()
     where registration_id = p_registration and status in ('reserved', 'paid');
  elsif v_status = 'pending' then
    -- a voided payment moves paid numbers back to registered-unpaid (never back to a timer)
    update public.tickets set status = 'registered', status_changed_at = now()
     where registration_id = p_registration and status = 'paid';
  end if;

  if v_status in ('paid', 'partially_paid') then
    update public.reservations
       set state = 'converted',
           history = history || jsonb_build_object('at', now(), 'event', 'converted', 'payment_status', v_status)
     where registration_id = p_registration and state in ('active', 'extended');
  end if;

  return v_status;
end $$;

-- ---------------------------------------------------------------------------
-- Atomic registration
-- p_customer: {"full_name", "phone_e164", "email", "locale", "whatsapp_consent"}
-- p_payment (staff only, optional): {"amount", "method_id", "reference", "notes"}
-- ---------------------------------------------------------------------------
create or replace function public.register_tickets(
  p_campaign uuid,
  p_numbers integer[],
  p_customer jsonb,
  p_source public.registration_source,
  p_payment_method uuid default null,
  p_notes text default null,
  p_terms_accepted boolean default false,
  p_payment jsonb default null,
  p_ip_hash text default null)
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
          p_ip_hash, p_notes)
  returning id into v_reg_id;

  v_ticket_status := case when p_source = 'public' and v_c.reservation_minutes is not null
                          then 'reserved' else 'registered' end;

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
    v_expires := now() + make_interval(mins => v_c.reservation_minutes);
    insert into public.reservations (organization_id, registration_id, expires_at, history)
    values (v_c.organization_id, v_reg_id, v_expires,
            jsonb_build_array(jsonb_build_object('at', now(), 'event', 'created', 'expires_at', v_expires)));
  end if;

  -- Optional immediate payment for staff registrations
  if p_source = 'staff' and p_payment is not null and coalesce((p_payment ->> 'amount')::numeric, 0) > 0 then
    perform public.record_payment(v_reg_id, (p_payment ->> 'amount')::numeric,
                                  nullif(p_payment ->> 'method_id', '')::uuid, now(),
                                  p_payment ->> 'reference', p_payment ->> 'notes', null);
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

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create or replace function public.record_payment(
  p_registration uuid,
  p_amount numeric,
  p_method uuid default null,
  p_paid_at timestamptz default now(),
  p_reference text default null,
  p_notes text default null,
  p_proof_path text default null,
  p_needs_review boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_reg public.registrations;
  v_is_admin boolean;
  v_payment uuid;
  v_status public.payment_status;
begin
  select * into v_reg from public.registrations where id = p_registration;
  if not found then raise exception 'REGISTRATION_NOT_FOUND'; end if;

  -- Customer proof uploads arrive through the server (service call) and always wait for review
  if public.is_service_call() then
    p_needs_review := true;
  elsif not public.has_org_role(v_reg.organization_id, array['admin', 'sales_agent']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;

  if v_reg.payment_status in ('cancelled', 'refunded') then raise exception 'REGISTRATION_CLOSED'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'INVALID_AMOUNT'; end if;

  v_is_admin := public.has_org_role(v_reg.organization_id, array['admin']::public.member_role[]);
  if not v_is_admin and not p_needs_review and p_amount > (v_reg.amount_due - v_reg.amount_paid) then
    raise exception 'AMOUNT_EXCEEDS_OUTSTANDING';
  end if;

  insert into public.payments (organization_id, registration_id, amount, method_id, paid_at, reference, notes,
                               proof_path, review_state, recorded_by)
  values (v_reg.organization_id, p_registration, round(p_amount, 2), p_method, coalesce(p_paid_at, now()),
          p_reference, p_notes, p_proof_path,
          case when p_needs_review then 'pending_review' else 'not_needed' end::public.payment_review, auth.uid())
  returning id into v_payment;

  v_status := public.recompute_registration(p_registration);
  perform public.write_audit(v_reg.organization_id, 'record_payment', 'payments', v_payment, null,
    jsonb_build_object('amount', p_amount, 'registration_id', p_registration, 'needs_review', p_needs_review));

  return jsonb_build_object('payment_id', v_payment, 'payment_status', v_status);
end $$;

create or replace function public.review_payment(p_payment uuid, p_approve boolean)
returns public.payment_status language plpgsql security definer set search_path = '' as $$
declare
  v_p public.payments;
begin
  select * into v_p from public.payments where id = p_payment for update;
  if not found or not public.has_org_role(v_p.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if v_p.review_state <> 'pending_review' then raise exception 'NOT_PENDING_REVIEW'; end if;
  update public.payments
     set review_state = case when p_approve then 'approved' else 'rejected' end::public.payment_review,
         reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_payment;
  perform public.write_audit(v_p.organization_id, case when p_approve then 'approve_payment' else 'reject_payment' end,
                             'payments', p_payment, to_jsonb(v_p), null);
  return public.recompute_registration(v_p.registration_id);
end $$;

create or replace function public.void_payment(p_payment uuid, p_reason text, p_refund boolean default false)
returns public.payment_status language plpgsql security definer set search_path = '' as $$
declare
  v_p public.payments;
begin
  select * into v_p from public.payments where id = p_payment for update;
  if not found or not public.has_org_role(v_p.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  update public.payments
     set status = case when p_refund then 'refunded' else 'voided' end::public.payment_record_status,
         notes = concat_ws(E'\n', notes, p_reason)
   where id = p_payment;
  perform public.write_audit(v_p.organization_id, case when p_refund then 'refund_payment' else 'void_payment' end,
                             'payments', p_payment, to_jsonb(v_p), jsonb_build_object('reason', p_reason));
  return public.recompute_registration(v_p.registration_id);
end $$;

-- ---------------------------------------------------------------------------
-- Reservations
-- ---------------------------------------------------------------------------
create or replace function public.release_expired_reservations()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_r record;
  v_count integer := 0;
  v_campaign uuid;
begin
  for v_r in
    select r.id, r.registration_id, r.organization_id
      from public.reservations r
      join public.registrations g on g.id = r.registration_id
     where r.state in ('active', 'extended') and r.expires_at <= now()
       and g.amount_paid = 0
       and not exists (select 1 from public.payments p
                        where p.registration_id = g.id and p.status = 'recorded' and p.review_state = 'pending_review')
     order by r.expires_at
     for update of r skip locked
  loop
    update public.tickets set status = 'expired', status_changed_at = now()
     where registration_id = v_r.registration_id and status = 'reserved';
    update public.registrations set payment_status = 'cancelled'
     where id = v_r.registration_id returning campaign_id into v_campaign;
    update public.reservations
       set state = 'expired', history = history || jsonb_build_object('at', now(), 'event', 'expired')
     where id = v_r.id;
    perform public.refresh_sold_out(v_campaign);
    insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id)
    values (v_r.organization_id, null, 'reservation_expired', 'reservations', v_r.id);
    v_count := v_count + 1;
  end loop;
  return v_count;
end $$;

create or replace function public.extend_reservation(p_registration uuid, p_new_expiry timestamptz)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_res public.reservations;
  v_reg public.registrations;
begin
  select * into v_reg from public.registrations where id = p_registration;
  if not found or not public.has_org_role(v_reg.organization_id, array['admin', 'sales_agent']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if p_new_expiry <= now() then raise exception 'EXPIRY_IN_PAST'; end if;
  select * into v_res from public.reservations where registration_id = p_registration for update;
  if not found then raise exception 'NO_RESERVATION'; end if;

  if v_res.state = 'expired' then
    -- Re-activate only if every number is still free
    begin
      update public.tickets set status = 'reserved', status_changed_at = now()
       where registration_id = p_registration and status = 'expired';
    exception when unique_violation then
      raise exception 'NUMBERS_TAKEN';
    end;
    update public.registrations set payment_status = 'pending' where id = p_registration;
    perform public.refresh_sold_out(v_reg.campaign_id);
  elsif v_res.state not in ('active', 'extended') then
    raise exception 'RESERVATION_CLOSED';
  end if;

  update public.reservations
     set expires_at = p_new_expiry, state = 'extended', extended_by = auth.uid(),
         history = history || jsonb_build_object('at', now(), 'event', 'extended', 'by', auth.uid(), 'expires_at', p_new_expiry)
   where id = v_res.id;
  perform public.write_audit(v_reg.organization_id, 'extend_reservation', 'reservations', v_res.id,
                             to_jsonb(v_res), jsonb_build_object('expires_at', p_new_expiry));
end $$;

create or replace function public.cancel_registration(p_registration uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_reg public.registrations;
begin
  select * into v_reg from public.registrations where id = p_registration for update;
  if not found or not public.has_org_role(v_reg.organization_id, array['admin', 'sales_agent']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  if v_reg.amount_paid > 0 then
    raise exception 'HAS_PAYMENTS' using detail = 'Refund or void the payments first';
  end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;

  update public.tickets set status = 'cancelled', status_changed_at = now()
   where registration_id = p_registration and status in ('reserved', 'registered');
  update public.registrations set payment_status = 'cancelled', notes = concat_ws(E'\n', notes, p_reason)
   where id = p_registration;
  update public.reservations
     set state = 'cancelled', history = history || jsonb_build_object('at', now(), 'event', 'cancelled', 'by', auth.uid())
   where registration_id = p_registration and state in ('active', 'extended', 'expired');
  perform public.refresh_sold_out(v_reg.campaign_id);
  perform public.write_audit(v_reg.organization_id, 'cancel_registration', 'registrations', p_registration,
                             to_jsonb(v_reg), jsonb_build_object('reason', p_reason));
end $$;

-- ---------------------------------------------------------------------------
-- Blocking numbers
-- ---------------------------------------------------------------------------
create or replace function public.block_numbers(p_campaign uuid, p_numbers integer[], p_reason text default null)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_n integer;
  v_count integer := 0;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  if not found or not public.has_org_role(v_c.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  foreach v_n in array p_numbers loop
    if v_n < v_c.range_start or v_n > v_c.range_end then raise exception 'NUMBER_OUT_OF_RANGE'; end if;
    begin
      insert into public.tickets (organization_id, campaign_id, number, digits, status, block_reason)
      values (v_c.organization_id, p_campaign, v_n, v_c.digits, 'blocked', p_reason);
      v_count := v_count + 1;
    exception when unique_violation then
      raise exception 'NUMBERS_TAKEN' using detail = v_n::text;
    end;
  end loop;
  perform public.refresh_sold_out(p_campaign);
  perform public.write_audit(v_c.organization_id, 'block_numbers', 'campaigns', p_campaign, null,
                             jsonb_build_object('numbers', p_numbers, 'reason', p_reason));
  return v_count;
end $$;

create or replace function public.unblock_numbers(p_campaign uuid, p_numbers integer[])
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_count integer;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  if not found or not public.has_org_role(v_c.organization_id, array['admin']::public.member_role[]) then
    raise exception 'FORBIDDEN';
  end if;
  update public.tickets set status = 'released', status_changed_at = now()
   where campaign_id = p_campaign and number = any (p_numbers) and status = 'blocked';
  get diagnostics v_count = row_count;
  perform public.refresh_sold_out(p_campaign);
  perform public.write_audit(v_c.organization_id, 'unblock_numbers', 'campaigns', p_campaign, null,
                             jsonb_build_object('numbers', p_numbers));
  return v_count;
end $$;

-- ---------------------------------------------------------------------------
-- Dashboard statistics (all from live data)
-- ---------------------------------------------------------------------------
create or replace function public.campaign_stats(p_campaign uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_c public.campaigns;
  v_total bigint;
  v_reserved bigint;
  v_registered bigint;
  v_paid bigint;
  v_blocked bigint;
  v_customers bigint;
  v_actual numeric;
  v_outstanding numeric;
begin
  select * into v_c from public.campaigns where id = p_campaign;
  if not found or not public.has_org_role(v_c.organization_id) then
    raise exception 'FORBIDDEN';
  end if;

  v_total := v_c.range_end - v_c.range_start + 1;
  select count(*) filter (where status = 'reserved'),
         count(*) filter (where status = 'registered'),
         count(*) filter (where status = 'paid'),
         count(*) filter (where status = 'blocked')
    into v_reserved, v_registered, v_paid, v_blocked
    from public.tickets where campaign_id = p_campaign;

  select count(distinct customer_id) into v_customers from public.registrations
   where campaign_id = p_campaign and payment_status not in ('cancelled', 'refunded');

  select coalesce(sum(p.amount), 0) into v_actual
    from public.payments p join public.registrations r on r.id = p.registration_id
   where r.campaign_id = p_campaign and p.status = 'recorded' and p.review_state in ('not_needed', 'approved');

  select coalesce(sum(amount_due - amount_paid), 0) into v_outstanding from public.registrations
   where campaign_id = p_campaign and payment_status in ('pending', 'partially_paid');

  return jsonb_build_object(
    'total', v_total,
    'available', v_total - v_reserved - v_registered - v_paid - v_blocked,
    'reserved', v_reserved,
    'registered', v_registered + v_paid,
    'paid', v_paid,
    'unpaid', v_reserved + v_registered,
    'blocked', v_blocked,
    'customers', v_customers,
    'potential_revenue', round((v_total - v_blocked) * v_c.ticket_price, 2),
    'actual_revenue', v_actual,
    'outstanding', v_outstanding,
    'sales_pct', case when v_total - v_blocked > 0
                      then round(100.0 * (v_reserved + v_registered + v_paid) / (v_total - v_blocked), 1) else 0 end,
    'paid_pct', case when v_total - v_blocked > 0
                     then round(100.0 * v_paid / (v_total - v_blocked), 1) else 0 end);
end $$;

-- Daily registrations and revenue in Curacao time for the last p_days days
create or replace function public.campaign_daily(p_campaign uuid, p_days integer default 30)
returns table (day date, registrations bigint, tickets bigint, revenue numeric)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.campaigns where id = p_campaign;
  if v_org is null or not public.has_org_role(v_org) then
    raise exception 'FORBIDDEN';
  end if;
  return query
  with days as (
    select generate_series(((now() at time zone 'America/Curacao')::date - (p_days - 1)),
                           (now() at time zone 'America/Curacao')::date, interval '1 day')::date as d
  ),
  regs as (
    select (r.created_at at time zone 'America/Curacao')::date as d, count(*) as n,
           sum((select count(*) from public.tickets t where t.registration_id = r.id)) as t
      from public.registrations r where r.campaign_id = p_campaign group by 1
  ),
  pays as (
    select (p.paid_at at time zone 'America/Curacao')::date as d, sum(p.amount) as amt
      from public.payments p join public.registrations r on r.id = p.registration_id
     where r.campaign_id = p_campaign and p.status = 'recorded' and p.review_state in ('not_needed', 'approved')
     group by 1
  )
  select days.d, coalesce(regs.n, 0), coalesce(regs.t, 0)::bigint, coalesce(pays.amt, 0)
    from days left join regs on regs.d = days.d left join pays on pays.d = days.d
   order by days.d;
end $$;

-- ---------------------------------------------------------------------------
-- Public ticket verification (no personal data)
-- ---------------------------------------------------------------------------
create or replace function public.verify_ticket(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce((
    select jsonb_build_object(
      'found', true,
      'campaign_name', c.name,
      'ticket_number', t.number_label,
      'ticket_status', t.status,
      'payment_status', r.payment_status,
      'draw_at', c.draw_at,
      'valid', t.status in ('reserved', 'registered', 'paid'))
      from public.tickets t
      join public.campaigns c on c.id = t.campaign_id
      left join public.registrations r on r.id = t.registration_id
     where t.verify_token_hash = public.sha256_hex(p_token)), jsonb_build_object('found', false));
$$;

-- ---------------------------------------------------------------------------
-- Function privileges
-- ---------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated, service_role;
grant execute on function public.verify_ticket(text) to anon;
-- internal helpers are not callable from the API
revoke execute on function public.recompute_registration(uuid) from authenticated;
revoke execute on function public.refresh_sold_out(uuid) from authenticated;
revoke execute on function public.write_audit(uuid, text, text, uuid, jsonb, jsonb) from authenticated;
revoke execute on function public.release_expired_reservations() from authenticated;
alter default privileges in schema public revoke execute on functions from public, anon;
