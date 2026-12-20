-- 0006: lets a signed-in user without an organization know whether first-time setup is still open
create or replace function public.setup_open()
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.organizations);
$$;
revoke execute on function public.setup_open() from public, anon;
grant execute on function public.setup_open() to authenticated;
