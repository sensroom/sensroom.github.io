-- Sensroom accounts. Paste into the Supabase SQL editor once; running it again is safe.
-- Players never touch a table. They can only call the functions at the bottom, and every one of those checks first that
--   1. the player is signed in, 2. that sign-in has not been ended from another PC, 3. a two-factor code was given if they turned it on.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  rev bigint not null default 1, doc jsonb not null, saved_at timestamptz not null default now(),
  constraint doc_is_small check (octet_length(doc::text) <= 600000)
);
create table if not exists private.pace (
  user_id uuid primary key references auth.users (id) on delete cascade,
  since timestamptz not null default now(), calls int not null default 0
);
alter table private.saves enable row level security; alter table private.saves force row level security;
alter table private.pace enable row level security; alter table private.pace force row level security;
revoke all on all tables in schema private from public, anon, authenticated;

-- Force row level security would also lock out the functions below, so their owner gets its own rule.
do $$ begin
  execute format('drop policy if exists owner_only on private.saves'); execute format('create policy owner_only on private.saves to %I using (true) with check (true)', current_user);
  execute format('drop policy if exists owner_only on private.pace'); execute format('create policy owner_only on private.pace to %I using (true) with check (true)', current_user);
end $$;

-- Who is calling, or an error. Also limits everyone to 120 calls a minute.
create or replace function private.caller() returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null or not exists (select 1 from auth.sessions s where s.id = nullif(auth.jwt() ->> 'session_id', '')::uuid and s.user_id = me) then
    raise exception 'signed_out' using errcode = 'PT401'; end if;
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' and exists (select 1 from auth.mfa_factors f where f.user_id = me and f.status = 'verified') then
    raise exception 'need_code' using errcode = 'PT403'; end if;
  insert into private.pace as p (user_id, calls) values (me, 1) on conflict (user_id) do update
    set calls = case when p.since < now() - interval '1 minute' then 1 else p.calls + 1 end, since = case when p.since < now() - interval '1 minute' then now() else p.since end
    returning calls into n;
  if n > 120 then raise exception 'slow_down' using errcode = 'PT429'; end if;
  return me;
end $$;

-- The player's save, sent only when it is newer than the one they know.
create or replace function public.pull(known bigint default -1) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.caller(); s private.saves;
begin
  select * into s from private.saves where user_id = me;
  if not found then return jsonb_build_object('rev', 0, 'doc', null); end if;
  return jsonb_build_object('rev', s.rev, 'doc', case when s.rev = known then null else s.doc end);
end $$;

-- Saves, but only on top of the version the player has seen. Otherwise nothing changes and their PC joins both saves and tries again.
create or replace function public.push(base bigint, doc jsonb) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.caller(); r bigint;
begin
  if jsonb_typeof(push.doc) is distinct from 'object' or exists (select 1 from jsonb_object_keys(push.doc) k where k not in ('v', 'settings', 'when', 'history', 'finder', 'presets', 'wiped')) then
    raise exception 'bad_save' using errcode = 'PT400'; end if;
  if octet_length(push.doc::text) > 600000 then raise exception 'too_big' using errcode = 'PT413'; end if;
  if push.base = 0 then insert into private.saves (user_id, doc) values (me, push.doc) on conflict (user_id) do nothing returning rev into r;
  else update private.saves s set doc = push.doc, rev = s.rev + 1, saved_at = now() where s.user_id = me and s.rev = push.base returning s.rev into r; end if;
  return jsonb_build_object('ok', r is not null, 'rev', coalesce(r, 0));
end $$;

-- Where the player is signed in. No IP addresses are handed out.
create or replace function public.my_sessions() returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.caller();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'since', s.created_at, 'used', greatest(s.updated_at, s.refreshed_at at time zone 'utc', s.created_at), 'agent', left(coalesce(s.user_agent, ''), 300), 'code', s.aal::text = 'aal2', 'here', s.id = (auth.jwt() ->> 'session_id')::uuid) order by s.created_at desc) from auth.sessions s where s.user_id = me), '[]'::jsonb);
end $$;
create or replace function public.end_session(which uuid) returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.caller(); begin delete from auth.sessions s where s.id = which and s.user_id = me; end $$;

-- Removes the account and everything in it. There is no way back.
create or replace function public.delete_account() returns void language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := private.caller(); begin delete from auth.users u where u.id = me; end $$;

-- Lets the weekly check see that the service is up. Gives nothing away.
create or replace function public.alive() returns boolean language sql stable set search_path = '' as $$ select true $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.pull(bigint), public.push(bigint, jsonb), public.my_sessions(), public.end_session(uuid), public.delete_account(), public.alive() from public, anon, authenticated;
grant execute on function public.pull(bigint), public.push(bigint, jsonb), public.my_sessions(), public.end_session(uuid), public.delete_account() to authenticated;
grant execute on function public.alive() to anon, authenticated;
