-- 0004: storage buckets with org-scoped policies, and the reservation expiry job

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-assets', 'public-assets', true, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('templates', 'templates', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('generated-tickets', 'generated-tickets', false, 10485760, array['image/png', 'image/jpeg', 'application/pdf']),
  ('payment-proofs', 'payment-proofs', false, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- Paths always start with the organization id: "<org-uuid>/<...>"

create policy "public-assets read" on storage.objects for select
  using (bucket_id = 'public-assets');
create policy "public-assets admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-assets'
              and public.has_org_role(public.org_from_path(name), array['admin']::public.member_role[]));
create policy "public-assets admin update" on storage.objects for update to authenticated
  using (bucket_id = 'public-assets'
         and public.has_org_role(public.org_from_path(name), array['admin']::public.member_role[]));
create policy "public-assets admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'public-assets'
         and public.has_org_role(public.org_from_path(name), array['admin']::public.member_role[]));

create policy "templates staff read" on storage.objects for select to authenticated
  using (bucket_id = 'templates' and public.has_org_role(public.org_from_path(name)));
create policy "templates admin write" on storage.objects for insert to authenticated
  with check (bucket_id = 'templates'
              and public.has_org_role(public.org_from_path(name), array['admin']::public.member_role[]));
create policy "templates admin delete" on storage.objects for delete to authenticated
  using (bucket_id = 'templates'
         and public.has_org_role(public.org_from_path(name), array['admin']::public.member_role[]));

-- Generated tickets are written by the server only; staff may read them
create policy "generated-tickets staff read" on storage.objects for select to authenticated
  using (bucket_id = 'generated-tickets' and public.has_org_role(public.org_from_path(name)));

-- Payment proofs: uploaded through server-issued signed URLs; staff who handle payments may read
create policy "payment-proofs staff read" on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs'
         and public.has_org_role(public.org_from_path(name), array['admin', 'sales_agent']::public.member_role[]));

-- Release expired reservations every minute
create extension if not exists pg_cron;
select cron.schedule('release-expired-reservations', '* * * * *', 'select public.release_expired_reservations()');
