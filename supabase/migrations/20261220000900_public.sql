-- 0009 (Phase 3): public registration support

-- Secret link for the customer's confirmation page (only the hash is stored) and who filled in the form
alter table public.registrations
  add column access_token_hash text unique,
  add column submitted_by jsonb;

-- Rate limit for public registrations: at most 8 per device/network per 15 minutes
create or replace function public.registrations_rate_limit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.source = 'public' and new.ip_hash is not null then
    if (select count(*) from public.registrations
         where ip_hash = new.ip_hash and created_at > now() - interval '15 minutes') >= 8 then
      raise exception 'RATE_LIMITED';
    end if;
  end if;
  return new;
end $$;
create trigger registrations_rate_limit before insert on public.registrations
  for each row execute function public.registrations_rate_limit();
create index if not exists registrations_ip_hash_idx on public.registrations (ip_hash, created_at) where ip_hash is not null;

-- Live number updates for public pages through Realtime Broadcast.
-- Payload is only the number and a coarse state; never customer data.
create or replace function public.broadcast_ticket_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_state text;
begin
  v_state := case
    when new.status = 'reserved' then 'reserved'
    when new.status in ('registered', 'paid', 'blocked') then 'taken'
    else 'available' end;
  if tg_op = 'UPDATE' and old.status = new.status then
    return null;
  end if;
  begin
    perform realtime.send(jsonb_build_object('number', new.number, 'state', v_state),
                          'ticket', 'campaign-numbers:' || new.campaign_id::text, false);
  exception when others then
    null; -- a failed broadcast must never block a sale
  end;
  return null;
end $$;
create trigger tickets_broadcast after insert or update of status on public.tickets
  for each row execute function public.broadcast_ticket_change();

revoke execute on function public.registrations_rate_limit() from public, anon, authenticated;
revoke execute on function public.broadcast_ticket_change() from public, anon, authenticated;
