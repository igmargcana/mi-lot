-- 0002: role helpers, new-user handling, audit helper, Row Level Security

-- ---------------------------------------------------------------------------
-- Role helpers (SECURITY DEFINER so policies can read membership without recursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.has_org_role(p_org uuid, p_roles public.member_role[] default null)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_super_admin() or exists (
    select 1 from public.organization_members m
    where m.organization_id = p_org
      and m.user_id = auth.uid()
      and m.active
      and (p_roles is null or m.role = any (p_roles))
  );
$$;

create or replace function public.is_service_call()
returns boolean language sql stable set search_path = '' as $$
  select coalesce(auth.jwt() ->> 'role', '') = 'service_role';
$$;

-- Organization id from a storage path "<org-uuid>/..."; null when malformed.
create or replace function public.org_from_path(p_name text)
returns uuid language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p_name, '/', 1)::uuid;
exception when others then
  return null;
end $$;

-- ---------------------------------------------------------------------------
-- Audit helper (append-only)
-- ---------------------------------------------------------------------------
create or replace function public.write_audit(
  p_org uuid, p_action text, p_entity_type text, p_entity_id uuid, p_before jsonb default null, p_after jsonb default null)
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_logs (organization_id, actor_id, action, entity_type, entity_id, before, after)
  values (p_org, auth.uid(), p_action, p_entity_type, p_entity_id, p_before, p_after);
$$;

create or replace function public.audit_logs_block_changes()
returns trigger language plpgsql as $$
begin
  raise exception 'audit_logs is append-only';
end $$;

create trigger audit_logs_no_update before update or delete on public.audit_logs
  for each row execute function public.audit_logs_block_changes();

-- Generic row audit for configuration tables
create or replace function public.audit_row_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid;
  v_id uuid;
begin
  if tg_op = 'DELETE' then
    v_org := case when tg_table_name = 'organizations' then old.id else old.organization_id end;
    v_id := old.id;
    perform public.write_audit(v_org, lower(tg_op), tg_table_name, v_id, to_jsonb(old), null);
    return old;
  end if;
  v_org := case when tg_table_name = 'organizations' then new.id else new.organization_id end;
  v_id := new.id;
  perform public.write_audit(v_org, lower(tg_op), tg_table_name, v_id,
    case when tg_op = 'UPDATE' then to_jsonb(old) end, to_jsonb(new));
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array['organizations', 'organization_members', 'campaigns', 'payment_methods',
                           'application_settings', 'message_templates', 'ticket_templates']
  loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_row_change()',
                   t || '_audit', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- New auth user: create profile and accept open invitations
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_locale text := coalesce(new.raw_user_meta_data ->> 'locale', 'pap');
begin
  if v_locale not in ('pap', 'nl', 'en') then
    v_locale := 'pap';
  end if;

  insert into public.profiles (id, email, full_name, locale)
  values (new.id, lower(new.email), nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), v_locale)
  on conflict (id) do nothing;

  insert into public.organization_members (organization_id, user_id, role)
  select i.organization_id, new.id, i.role
  from public.organization_invitations i
  where i.email = lower(new.email) and i.accepted_at is null
  on conflict (organization_id, user_id) do nothing;

  update public.organization_invitations
     set accepted_at = now()
   where email = lower(new.email) and accepted_at is null;

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.is_super_admin out of reach of normal updates
create or replace function public.profiles_guard()
returns trigger language plpgsql as $$
begin
  if new.is_super_admin is distinct from old.is_super_admin
     and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and current_user not in ('postgres', 'supabase_admin') then
    raise exception 'is_super_admin can only be changed by the platform';
  end if;
  new.email := old.email;
  return new;
end $$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.organization_invitations enable row level security;
alter table public.campaigns enable row level security;
alter table public.customers enable row level security;
alter table public.payment_methods enable row level security;
alter table public.registrations enable row level security;
alter table public.tickets enable row level security;
alter table public.reservations enable row level security;
alter table public.payments enable row level security;
alter table public.ticket_templates enable row level security;
alter table public.generated_tickets enable row level security;
alter table public.message_templates enable row level security;
alter table public.whatsapp_messages enable row level security;
alter table public.raffle_results enable row level security;
alter table public.audit_logs enable row level security;
alter table public.application_settings enable row level security;

-- Anonymous visitors get nothing from tables; public pages go through server routes.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;

-- Transactional tables: authenticated users may only read; writes go through functions.
revoke insert, update, delete on public.registrations, public.tickets, public.reservations,
  public.payments, public.raffle_results, public.audit_logs, public.generated_tickets,
  public.whatsapp_messages, public.organizations, public.organization_members
  from authenticated;

-- organizations
create policy organizations_select on public.organizations for select to authenticated
  using (public.has_org_role(id));
grant update (name, logo_path, default_locale, contact_phone, whatsapp_number, email, address)
  on public.organizations to authenticated;
create policy organizations_update on public.organizations for update to authenticated
  using (public.has_org_role(id, array['admin']::public.member_role[]))
  with check (public.has_org_role(id, array['admin']::public.member_role[]));

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = auth.uid() or public.is_super_admin() or exists (
      select 1 from public.organization_members me
      join public.organization_members them on them.organization_id = me.organization_id
      where me.user_id = auth.uid() and me.active and them.user_id = profiles.id));
revoke update on public.profiles from authenticated;
grant update (full_name, phone, locale) on public.profiles to authenticated;
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- organization_members (writes via functions)
create policy organization_members_select on public.organization_members for select to authenticated
  using (user_id = auth.uid() or public.has_org_role(organization_id));

-- organization_invitations
create policy organization_invitations_select on public.organization_invitations for select to authenticated
  using (public.has_org_role(organization_id, array['admin']::public.member_role[]));
create policy organization_invitations_delete on public.organization_invitations for delete to authenticated
  using (public.has_org_role(organization_id, array['admin']::public.member_role[]));
revoke insert, update on public.organization_invitations from authenticated;

-- Config tables: everyone in the org reads, admins write
do $$
declare t text;
begin
  foreach t in array array['campaigns', 'payment_methods', 'ticket_templates', 'message_templates', 'application_settings']
  loop
    execute format('create policy %I on public.%I for select to authenticated using (public.has_org_role(organization_id))',
                   t || '_select', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
                     with check (public.has_org_role(organization_id, array['admin']::public.member_role[]))$p$,
                   t || '_insert', t);
    execute format($p$create policy %I on public.%I for update to authenticated
                     using (public.has_org_role(organization_id, array['admin']::public.member_role[]))
                     with check (public.has_org_role(organization_id, array['admin']::public.member_role[]))$p$,
                   t || '_update', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
                     using (public.has_org_role(organization_id, array['admin']::public.member_role[]))$p$,
                   t || '_delete', t);
  end loop;
end $$;

-- Campaign status, permit and creator columns only change through functions
revoke update on public.campaigns from authenticated;
grant update (name, slug, description, prize_name, prize_description, prize_image_path, background_path, logo_path,
  ticket_price, digits, range_start, range_end, registration_opens_at, registration_closes_at, draw_at,
  contact_phone, whatsapp_number, payment_instructions, terms, eligibility, privacy_notice,
  reservation_minutes, max_numbers_per_registration, ticket_mode, allow_proof_upload, default_template_id)
  on public.campaigns to authenticated;

-- customers: staff who sell can create and edit; everyone in the org reads
create policy customers_select on public.customers for select to authenticated
  using (public.has_org_role(organization_id));
create policy customers_insert on public.customers for insert to authenticated
  with check (public.has_org_role(organization_id, array['admin', 'sales_agent']::public.member_role[]));
create policy customers_update on public.customers for update to authenticated
  using (public.has_org_role(organization_id, array['admin', 'sales_agent']::public.member_role[]))
  with check (public.has_org_role(organization_id, array['admin', 'sales_agent']::public.member_role[]));

-- Read-only transactional tables
create policy registrations_select on public.registrations for select to authenticated
  using (public.has_org_role(organization_id));
create policy tickets_select on public.tickets for select to authenticated
  using (public.has_org_role(organization_id));
create policy reservations_select on public.reservations for select to authenticated
  using (public.has_org_role(organization_id));
create policy payments_select on public.payments for select to authenticated
  using (public.has_org_role(organization_id));
create policy generated_tickets_select on public.generated_tickets for select to authenticated
  using (public.has_org_role(organization_id));
create policy raffle_results_select on public.raffle_results for select to authenticated
  using (public.has_org_role(organization_id));
create policy whatsapp_messages_select on public.whatsapp_messages for select to authenticated
  using (public.has_org_role(organization_id, array['admin', 'sales_agent']::public.member_role[]));
create policy audit_logs_select on public.audit_logs for select to authenticated
  using (public.has_org_role(organization_id, array['admin']::public.member_role[]));

-- Realtime for the staff number grid and dashboard
alter publication supabase_realtime add table public.tickets, public.registrations, public.payments;
