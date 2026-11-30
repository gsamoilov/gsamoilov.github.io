-- Roles and moderation. Only the steam Edge Function (service role) can change roles or run moderation actions;
-- users can read their own role (it's on their profile row) but never write it (no column grant).
alter table public.profiles
  add column role       text    not null default 'user' check (role in ('user', 'mod', 'owner')),
  -- hidden by a moderator: separate from the user's own public_page switch, so they can't simply turn it back on
  add column mod_hidden boolean not null default false;

-- The site owner (samoilov.org/u/yum).
update public.profiles set role = 'owner' where steamid = '76561199467818742';

-- Every moderation action, for accountability. Server-only.
create table public.mod_log (
  id      bigint generated always as identity primary key,
  actor   uuid references auth.users (id) on delete set null,
  target  uuid references auth.users (id) on delete set null,
  action  text not null,
  detail  jsonb not null default '{}'::jsonb,
  at      timestamptz not null default now()
);
alter table public.mod_log enable row level security;
revoke all on table public.mod_log from anon, authenticated;
grant select, insert on table public.mod_log to service_role;
