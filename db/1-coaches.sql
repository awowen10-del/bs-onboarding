-- Step 1 of 2: who the coaches are. Changes nothing for anyone using the tracker today.
-- Run in Supabase > SQL Editor. Then add each coach. They make their own
-- login: on the tracker they ask for a code, it's emailed to this address, and they choose a password.
--   insert into public.coaches (email, name, role) values ('their@email', 'Dan', 'coach');
-- Ash is role 'owner'. This repo is public, so never save real addresses in this file.
-- Someone leaves:  update public.coaches set active = false where name = 'Dan';   (shuts them out at once)
begin;
create table if not exists public.coaches (
  email  text primary key check (email = lower(trim(email))),
  name   text not null unique check (name ~ '^[A-Za-z][A-Za-z ''-]{0,38}$'),
  role   text not null default 'coach' check (role in ('coach', 'owner')),
  active boolean not null default true
);
alter table public.coaches enable row level security;
revoke all on public.coaches from anon, authenticated, public;
grant select on public.coaches to authenticated;
grant all on public.coaches to service_role;
drop policy if exists "see your own row" on public.coaches;
create policy "see your own row" on public.coaches for select to authenticated
  using (email = lower((select auth.jwt() ->> 'email')));

-- Is the person asking a coach who is still switched on? Looked up every time, so switching
-- someone off works straight away, not when their session next runs out.
create or replace function public.is_coach() returns boolean
  language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.coaches c where c.active and c.email = lower(auth.jwt() ->> 'email'))
$$;
revoke all on function public.is_coach() from public, anon;
grant execute on function public.is_coach() to authenticated;
commit;
