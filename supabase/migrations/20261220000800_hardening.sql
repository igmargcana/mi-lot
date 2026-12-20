-- 0008: security-advisor cleanup. Trigger functions get a fixed search_path and are not callable through the API.
alter function public.profiles_guard() set search_path = '';
alter function public.set_updated_at() set search_path = '';
alter function public.audit_logs_block_changes() set search_path = '';
revoke execute on function public.audit_row_change() from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.campaigns_guard() from public, anon, authenticated;
revoke execute on function public.profiles_guard() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.audit_logs_block_changes() from public, anon, authenticated;
