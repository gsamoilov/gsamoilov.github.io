-- Profile editor: custom link, bio, favorite games, showcased achievements; site badges; two new themes.
-- Avatar and name are never editable here: they always come from Steam (Steam moderates them).

alter table public.profiles drop constraint if exists profiles_page_theme_check;
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'abyss', 'void', 'frost', 'autumn', 'synthwave', 'cyberpunk', 'anime', 'manga', 'terminal'));

alter table public.profiles
  -- samoilov.org/u/<handle>; lowercase, checked and moderated by the steam Edge Function
  add column handle            text unique check (handle ~ '^[a-z0-9_-]{3,20}$'),
  add column handle_changed_at timestamptz,
  add column bio               text not null default '' check (char_length(bio) <= 600),
  -- [{platform:'steam'|'igdb', id, name, cover?}], at most 6
  add column favorite_games    jsonb not null default '[]'::jsonb check (jsonb_typeof(favorite_games) = 'array' and jsonb_array_length(favorite_games) <= 6),
  add column showcase_mode     text not null default 'rarest' check (showcase_mode in ('rarest', 'showcase')),
  -- [{appid, game, apiname, name, icon, percent}] verified as earned when saved, at most 6
  add column showcase          jsonb not null default '[]'::jsonb check (jsonb_typeof(showcase) = 'array' and jsonb_array_length(showcase) <= 6);

-- These new columns are written only by the Edge Function (validation + moderation), so no new column grants.

-- Site badges (fun achievements for using samoilov). Read: own row; public pages read them via the Edge Function.
create table public.user_badges (
  user_id   uuid not null references auth.users (id) on delete cascade,
  badge     text not null check (badge ~ '^[a-z0-9-]{2,32}$'),
  earned_at timestamptz not null default now(),
  primary key (user_id, badge)
);
alter table public.user_badges enable row level security;
create policy "badges: read own" on public.user_badges for select to authenticated using (user_id = (select auth.uid()));
revoke all on table public.user_badges from anon, authenticated;
grant select on table public.user_badges to authenticated;
grant select, insert, update, delete on table public.user_badges to service_role;
