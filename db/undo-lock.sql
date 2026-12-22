-- Emergency undo of 2-lock-tracker.sql: puts the tracker back to open. Only if nobody can get in.
begin;
grant select, insert, update on public.bodysculpt to anon, authenticated;
drop policy if exists "open again" on public.bodysculpt;
create policy "open again" on public.bodysculpt for all to anon, authenticated using (true) with check (true);
commit;
