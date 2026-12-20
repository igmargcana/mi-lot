-- MI LOT – Digital Raffle Manager
-- 0001: core schema (types, tables, constraints, indexes, timestamps)

create extension if not exists pg_trgm with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enum types
-- ---------------------------------------------------------------------------
create type public.member_role as enum ('admin', 'sales_agent', 'viewer');
create type public.campaign_status as enum ('draft', 'active', 'paused', 'sold_out', 'closed', 'completed', 'cancelled');
create type public.ticket_status as enum ('reserved', 'registered', 'paid', 'blocked', 'cancelled', 'expired', 'released');
create type public.payment_status as enum ('pending', 'partially_paid', 'paid', 'cancelled', 'refunded');
create type public.reservation_state as enum ('active', 'extended', 'converted', 'expired', 'cancelled');
create type public.payment_review as enum ('not_needed', 'pending_review', 'approved', 'rejected');
create type public.payment_record_status as enum ('recorded', 'voided', 'refunded');
create type public.registration_source as enum ('public', 'staff');
create type public.ticket_mode as enum ('per_number', 'combined');
create type public.payment_kind as enum ('cash', 'bank_transfer', 'other');
create type public.wa_channel as enum ('cloud_api', 'manual');
create type public.wa_status as enum ('queued', 'sent', 'delivered', 'read', 'failed');
create type public.prize_delivery_status as enum ('pending', 'delivered', 'not_applicable');

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Organizations, profiles, membership
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  logo_path text,
  default_locale text not null default 'pap' check (default_locale in ('pap', 'nl', 'en')),
  currency text not null default 'XCG',
  timezone text not null default 'America/Curacao',
  contact_phone text,
  whatsapp_number text,
  email text,
  address text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  phone text,
  locale text not null default 'pap' check (locale in ('pap', 'nl', 'en')),
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.member_role not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, user_id)
);
create index organization_members_user_idx on public.organization_members (user_id);

create table public.organization_invitations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  email text not null check (email = lower(email) and email like '%@%'),
  role public.member_role not null,
  invited_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index organization_invitations_open_idx
  on public.organization_invitations (organization_id, email) where accepted_at is null;
create index organization_invitations_email_idx on public.organization_invitations (email) where accepted_at is null;

-- ---------------------------------------------------------------------------
-- Campaigns
-- ---------------------------------------------------------------------------
create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) between 2 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,80}$'),
  description text,
  prize_name text not null,
  prize_description text,
  prize_image_path text,
  background_path text,
  logo_path text,
  ticket_price numeric(12, 2) not null check (ticket_price >= 0),
  digits smallint not null check (digits between 2 and 7),
  range_start integer not null check (range_start >= 0),
  range_end integer not null,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  draw_at timestamptz,
  contact_phone text,
  whatsapp_number text,
  payment_instructions jsonb not null default '{}'::jsonb,
  terms jsonb not null default '{}'::jsonb,
  eligibility jsonb not null default '{}'::jsonb,
  privacy_notice jsonb not null default '{}'::jsonb,
  status public.campaign_status not null default 'draft',
  reservation_minutes integer check (reservation_minutes is null or reservation_minutes between 5 and 43200),
  max_numbers_per_registration integer not null default 20 check (max_numbers_per_registration between 1 and 500),
  ticket_mode public.ticket_mode not null default 'combined',
  allow_proof_upload boolean not null default false,
  default_template_id uuid,
  permit_reference text,
  permit_confirmed_by uuid references public.profiles (id) on delete set null,
  permit_confirmed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_range_order check (range_end >= range_start),
  constraint campaigns_range_fits_digits check (range_end < (10 ^ digits)::bigint),
  constraint campaigns_window_order check (
    registration_opens_at is null or registration_closes_at is null or registration_opens_at < registration_closes_at),
  constraint campaigns_close_before_draw check (
    registration_closes_at is null or draw_at is null or registration_closes_at <= draw_at),
  constraint campaigns_active_needs_permit check (
    status in ('draft', 'cancelled') or permit_confirmed_at is not null)
);
create index campaigns_org_status_idx on public.campaigns (organization_id, status);

-- ---------------------------------------------------------------------------
-- Customers and registrations
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  full_name text not null,
  phone_e164 text not null check (phone_e164 ~ '^\+[1-9][0-9]{6,14}$'),
  email text,
  locale text not null default 'pap' check (locale in ('pap', 'nl', 'en')),
  whatsapp_consent_at timestamptz,
  marketing_consent_at timestamptz,
  notes text,
  anonymized_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, phone_e164)
);
create index customers_name_trgm_idx on public.customers using gin (full_name extensions.gin_trgm_ops);

create sequence public.registration_ref_seq;

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind public.payment_kind not null,
  name jsonb not null,               -- {"pap": "...", "nl": "...", "en": "..."}
  instructions jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payment_methods_org_idx on public.payment_methods (organization_id);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  customer_id uuid not null references public.customers (id) on delete restrict,
  reference_code text not null unique,
  source public.registration_source not null,
  created_by uuid references public.profiles (id) on delete set null,
  amount_due numeric(12, 2) not null check (amount_due >= 0),
  amount_paid numeric(12, 2) not null default 0 check (amount_paid >= 0),
  payment_status public.payment_status not null default 'pending',
  payment_method_id uuid references public.payment_methods (id) on delete set null,
  locale text not null default 'pap' check (locale in ('pap', 'nl', 'en')),
  terms_accepted_at timestamptz,
  privacy_accepted_at timestamptz,
  ip_hash text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index registrations_campaign_created_idx on public.registrations (campaign_id, created_at desc);
create index registrations_customer_idx on public.registrations (customer_id);
create index registrations_status_idx on public.registrations (campaign_id, payment_status);

-- ---------------------------------------------------------------------------
-- Tickets (sparse: one row only for a number that is taken or blocked)
-- ---------------------------------------------------------------------------
create table public.tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  registration_id uuid references public.registrations (id) on delete cascade,
  number integer not null check (number >= 0),
  digits smallint not null check (digits between 2 and 7),
  number_label text generated always as (lpad(number::text, digits, '0')) stored,
  status public.ticket_status not null,
  verify_token_hash text unique,
  block_reason text,
  status_changed_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tickets_registration_required check (status = 'blocked' or status = 'released' or registration_id is not null)
);
-- The core duplicate guard: one live holder per number per campaign.
create unique index tickets_live_number_uidx on public.tickets (campaign_id, number)
  where status in ('reserved', 'registered', 'paid', 'blocked');
create index tickets_campaign_status_idx on public.tickets (campaign_id, status);
create index tickets_campaign_number_idx on public.tickets (campaign_id, number);
create index tickets_registration_idx on public.tickets (registration_id);

create table public.reservations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  registration_id uuid not null unique references public.registrations (id) on delete cascade,
  expires_at timestamptz not null,
  state public.reservation_state not null default 'active',
  extended_by uuid references public.profiles (id) on delete set null,
  history jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reservations_due_idx on public.reservations (expires_at) where state in ('active', 'extended');

-- ---------------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------------
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  method_id uuid references public.payment_methods (id) on delete set null,
  paid_at timestamptz not null default now(),
  reference text,
  proof_path text,
  review_state public.payment_review not null default 'not_needed',
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  status public.payment_record_status not null default 'recorded',
  recorded_by uuid references public.profiles (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_registration_idx on public.payments (registration_id);
create index payments_org_paid_at_idx on public.payments (organization_id, paid_at desc);

-- ---------------------------------------------------------------------------
-- Ticket designer and generated files
-- ---------------------------------------------------------------------------
create table public.ticket_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  width integer not null check (width between 200 and 4000),
  height integer not null check (height between 200 and 4000),
  size_preset text not null default 'portrait' check (size_preset in ('portrait', 'square', 'landscape', 'custom')),
  layout jsonb not null default '{"elements": []}'::jsonb,
  background jsonb not null default '{"type": "color", "value": "#0B1F3A"}'::jsonb,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ticket_templates_org_idx on public.ticket_templates (organization_id);

alter table public.campaigns
  add constraint campaigns_default_template_fk
  foreign key (default_template_id) references public.ticket_templates (id) on delete set null;

create table public.generated_tickets (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  registration_id uuid not null references public.registrations (id) on delete cascade,
  ticket_id uuid references public.tickets (id) on delete cascade,
  template_id uuid references public.ticket_templates (id) on delete set null,
  format text not null check (format in ('png', 'jpg', 'pdf')),
  storage_path text not null,
  payment_status_at_render public.payment_status not null,
  download_token_hash text not null unique,
  superseded_at timestamptz,
  created_at timestamptz not null default now()
);
create index generated_tickets_registration_idx on public.generated_tickets (registration_id);

-- ---------------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------------
create table public.message_templates (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  key text not null check (key in (
    'registration_confirmation', 'reservation_confirmation', 'payment_instructions',
    'payment_confirmation', 'ticket_delivery', 'reservation_expired', 'campaign_completed')),
  locale text not null check (locale in ('pap', 'nl', 'en')),
  body text not null,
  meta_template_name text,
  meta_language_code text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key, locale)
);

create table public.whatsapp_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  registration_id uuid references public.registrations (id) on delete set null,
  customer_id uuid references public.customers (id) on delete set null,
  template_key text not null,
  to_phone text not null,
  body text,
  channel public.wa_channel not null,
  meta_message_id text unique,
  status public.wa_status not null default 'queued',
  error_code text,
  error_detail text,
  attempts integer not null default 0,
  next_attempt_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index whatsapp_messages_queue_idx on public.whatsapp_messages (status, next_attempt_at);
create index whatsapp_messages_registration_idx on public.whatsapp_messages (registration_id);

-- ---------------------------------------------------------------------------
-- Results, audit, settings
-- ---------------------------------------------------------------------------
create table public.raffle_results (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  winning_number integer not null check (winning_number >= 0),
  drawn_at timestamptz not null,
  source text not null,
  winner_ticket_id uuid references public.tickets (id) on delete set null,
  winner_verified_by uuid references public.profiles (id) on delete set null,
  winner_verified_at timestamptz,
  prize_delivery_status public.prize_delivery_status not null default 'pending',
  notes text,
  published_at timestamptz,
  supersedes_id uuid references public.raffle_results (id) on delete restrict,
  correction_reason text,
  is_current boolean not null default true,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint raffle_results_correction_reason check (supersedes_id is null or correction_reason is not null)
);
create unique index raffle_results_current_idx on public.raffle_results (campaign_id) where is_current;

create table public.audit_logs (
  id bigint generated always as identity primary key,
  organization_id uuid references public.organizations (id) on delete set null,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
create index audit_logs_entity_idx on public.audit_logs (entity_type, entity_id);
create index audit_logs_org_at_idx on public.audit_logs (organization_id, at desc);

create table public.application_settings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  key text not null,
  value jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, key)
);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'organizations', 'profiles', 'organization_members', 'campaigns', 'customers', 'payment_methods',
    'registrations', 'tickets', 'reservations', 'payments', 'ticket_templates', 'message_templates',
    'whatsapp_messages', 'raffle_results', 'application_settings']
  loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()',
                   t || '_set_updated_at', t);
  end loop;
end $$;
