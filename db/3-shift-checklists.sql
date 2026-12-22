-- Where the coaches' post-session checklists live. Run in Supabase > SQL Editor.
-- They hold health and personal details, so nobody can reach this table from a browser at all,
-- signed in or not. Only the tracker's own server can, after it has checked who is asking.
begin;
create table if not exists public.shift_checklists (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.shift_checklists enable row level security;
revoke all on public.shift_checklists from anon, authenticated, public;
grant all on public.shift_checklists to service_role;
commit;
