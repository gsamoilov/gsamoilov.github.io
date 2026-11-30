-- Profile shelves: "Games played" (filled automatically from Steam/PlayStation/Xbox; you can add games or hide
-- some) and the Quest Log (games you want to play). Users edit their own rows directly (RLS).
create table public.game_shelf (
  user_id   uuid not null references auth.users (id) on delete cascade default auth.uid(),
  list      text not null check (list in ('played', 'hidden', 'quest')),
  platform  text not null check (platform in ('steam', 'igdb', 'psn', 'xbox')),
  game_id   text not null check (length(game_id) between 1 and 64),
  name      text not null default '' check (length(name) <= 200),
  -- only images from the game databases we use, so nobody can put arbitrary pictures on their page
  cover     text not null default '' check (cover = '' or cover ~ '^https://(images\.igdb\.com|shared\.(akamai|fastly|cloudflare)\.steamstatic\.com|cdn\.(akamai|cloudflare)\.steamstatic\.com|image\.api\.playstation\.com|psnobj\.prod\.dl\.playstation\.net|images-eds-ssl\.xboxlive\.com|store-images\.s-microsoft\.com)/[^\s"''<>]{1,400}$'),
  added_at  timestamptz not null default now(),
  primary key (user_id, list, platform, game_id)
);
alter table public.game_shelf enable row level security;
create policy "shelf: read own"   on public.game_shelf for select to authenticated using (user_id = (select auth.uid()));
create policy "shelf: add own"    on public.game_shelf for insert to authenticated with check (user_id = (select auth.uid()));
create policy "shelf: remove own" on public.game_shelf for delete to authenticated using (user_id = (select auth.uid()));
revoke all on table public.game_shelf from anon, authenticated;
grant select, insert, delete on table public.game_shelf to authenticated;
grant select, insert, update, delete on table public.game_shelf to service_role;
-- at most 300 rows per list per user, checked on insert
create or replace function public.game_shelf_limit() returns trigger language plpgsql as $$
begin
  if (select count(*) from public.game_shelf where user_id = new.user_id and list = new.list) >= 300 then
    raise exception 'list is full';
  end if;
  return new;
end $$;
create trigger game_shelf_limit before insert on public.game_shelf for each row execute function public.game_shelf_limit();
