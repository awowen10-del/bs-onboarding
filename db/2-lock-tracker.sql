-- Step 2 of 2: only coaches can reach the tracker's data. Run in Supabase > SQL Editor, AFTER:
--   1. 1-coaches.sql has been run and Ash, Dan, Grace and Gaz are in it,
--   2. the new sign-in page is live and Ash has got in with his own login, and
--   3. the dashboard site has TRACKER_DB_KEY set (its card jobs used the public key before).
-- Sign-ups are open on this project, so being signed in is not enough: they must be in coaches.
-- The server functions use the secret key, which these rules don't apply to. Undo: undo-lock.sql
begin;
do $$ begin
  if not exists (select 1 from public.coaches where active and role = 'owner') then
    raise exception 'Stopped, nothing changed: no owner in the coaches list, so everyone would be locked out.';
  end if;
end $$;
alter table public.bodysculpt enable row level security;
do $$ declare p record; begin
  for p in select policyname from pg_policies where schemaname='public' and tablename='bodysculpt' loop
    execute format('drop policy %I on public.bodysculpt', p.policyname);
  end loop;
end $$;
revoke all on public.bodysculpt from anon, authenticated, public;
grant select, insert, update on public.bodysculpt to authenticated;
create policy "coaches only" on public.bodysculpt for all to authenticated
  using ((select public.is_coach())) with check ((select public.is_coach()));
commit;
