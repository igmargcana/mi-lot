-- Add Spanish ('es'). The app now offers Papiamentu and Spanish only (IGC, 2026-12-20).
-- 'nl' and 'en' stay valid in the database so existing rows keep working; the app no longer offers them.

alter table public.organizations drop constraint organizations_default_locale_check,
  add constraint organizations_default_locale_check check (default_locale in ('pap', 'es', 'nl', 'en'));
alter table public.profiles drop constraint profiles_locale_check,
  add constraint profiles_locale_check check (locale in ('pap', 'es', 'nl', 'en'));
alter table public.customers drop constraint customers_locale_check,
  add constraint customers_locale_check check (locale in ('pap', 'es', 'nl', 'en'));
alter table public.registrations drop constraint registrations_locale_check,
  add constraint registrations_locale_check check (locale in ('pap', 'es', 'nl', 'en'));
alter table public.message_templates drop constraint message_templates_locale_check,
  add constraint message_templates_locale_check check (locale in ('pap', 'es', 'nl', 'en'));

-- Functions that clamp unknown locales to 'pap' must accept 'es'. Their bodies are otherwise unchanged,
-- so patch the stored definition instead of repeating it (grants are kept by CREATE OR REPLACE).
do $$
declare
  f record;
  v_def text;
begin
  for f in
    select p.oid from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('handle_new_user', 'register_tickets')
  loop
    v_def := pg_get_functiondef(f.oid);
    if position($q$('pap', 'nl', 'en')$q$ in v_def) = 0 then
      raise exception 'locale list not found in function %', f.oid::regprocedure;
    end if;
    execute replace(v_def, $q$('pap', 'nl', 'en')$q$, $q$('pap', 'es', 'nl', 'en')$q$);
  end loop;
end $$;

-- New organizations also get Spanish payment-method names and message templates.
do $$
declare
  v_def text := pg_get_functiondef('public.bootstrap_organization'::regproc);
  v_tail text := $q$has expired because no payment was received.');$q$;
begin
  if position(v_tail in v_def) = 0 or position($q$"en": "Cash"}$q$ in v_def) = 0 then
    raise exception 'bootstrap_organization changed; update this migration';
  end if;
  v_def := replace(v_def, $q$"en": "Cash"}$q$, $q$"en": "Cash", "es": "Efectivo"}$q$);
  v_def := replace(v_def, $q$"en": "Bank transfer"}$q$, $q$"en": "Bank transfer", "es": "Transferencia bancaria"}$q$);
  v_def := replace(v_def, v_tail, $q$has expired because no payment was received.'),
    (v_org, 'registration_confirmation', 'es',
     E'Hola {{customer_name}},\n\nMuchas gracias por tu registro en {{campaign_name}}.\n\nTu(s) número(s): {{ticket_numbers}}.\n\nTotal: XCG {{total_amount}}\n\nEstado: {{payment_status}}\n\nAquí está tu boleto digital.\n\n¡Mucha suerte!\n\nMi Lot – Digital Raffle Manager'),
    (v_org, 'payment_confirmation', 'es',
     E'Hola {{customer_name}},\n\nHemos recibido tu pago para {{campaign_name}}. Tu(s) número(s) {{ticket_numbers}} están PAGADOS.\n\n¡Mucha suerte!'),
    (v_org, 'reservation_expired', 'es',
     E'Hola {{customer_name}},\n\nTu reserva de {{ticket_numbers}} en {{campaign_name}} ha vencido porque no recibimos el pago.');$q$);
  execute v_def;
end $$;

-- Existing organizations: same Spanish defaults, without touching anything the organizer edited.
update public.payment_methods set name = name || '{"es": "Efectivo"}'::jsonb
 where kind = 'cash' and not (name ? 'es');
update public.payment_methods set name = name || '{"es": "Transferencia bancaria"}'::jsonb
 where kind = 'bank_transfer' and not (name ? 'es');

insert into public.message_templates (organization_id, key, locale, body)
select o.id, t.key, 'es', t.body
from public.organizations o
cross join (values
  ('registration_confirmation',
   E'Hola {{customer_name}},\n\nMuchas gracias por tu registro en {{campaign_name}}.\n\nTu(s) número(s): {{ticket_numbers}}.\n\nTotal: XCG {{total_amount}}\n\nEstado: {{payment_status}}\n\nAquí está tu boleto digital.\n\n¡Mucha suerte!\n\nMi Lot – Digital Raffle Manager'),
  ('payment_confirmation',
   E'Hola {{customer_name}},\n\nHemos recibido tu pago para {{campaign_name}}. Tu(s) número(s) {{ticket_numbers}} están PAGADOS.\n\n¡Mucha suerte!'),
  ('reservation_expired',
   E'Hola {{customer_name}},\n\nTu reserva de {{ticket_numbers}} en {{campaign_name}} ha vencido porque no recibimos el pago.')
) as t(key, body)
on conflict do nothing;
