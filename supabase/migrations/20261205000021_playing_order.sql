-- Playing games can be put in your own order. New games have no position yet and show first (newest first).
alter table public.playing add column if not exists position integer;
grant update (position) on table public.playing to authenticated;
