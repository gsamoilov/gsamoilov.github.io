-- Self-logged stats on games added by hand to "Games played" (Nintendo games, games played outside Steam/PSN/Xbox):
-- hours, achievement progress (a % or a got/total fraction), where it was played and whether it's beaten.
-- Shown with an "added by you" mark, and counted in profile totals next to the verified numbers.
alter table public.game_shelf
  add column minutes   int check (minutes between 0 and 600000),
  add column ach_got   int check (ach_got between 0 and 10000),
  add column ach_total int check (ach_total between 1 and 10000),
  add column ach_pct   numeric(5,2) check (ach_pct between 0 and 100),
  add column device    text check (device in ('switch', 'pc', 'playstation', 'xbox', 'mobile', 'other')),
  add column beaten    boolean not null default false,
  add constraint game_shelf_ach_fraction check ((ach_got is null) = (ach_total is null) and (ach_got is null or ach_got <= ach_total)),
  add constraint game_shelf_ach_one_kind check (ach_got is null or ach_pct is null),
  add constraint game_shelf_stats_played_only check (list = 'played' or (minutes is null and ach_got is null and ach_pct is null and device is null and not beaten));

-- editing your own stats in place (upsert)
create policy "shelf: edit own" on public.game_shelf for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant update on table public.game_shelf to authenticated;
