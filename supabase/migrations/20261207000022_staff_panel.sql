-- Staff panel (samoilov.org/staff): feedback inbox, "last seen" for activity stats, and a site-wide announcement.

-- The site owner is always samoilov.org/u/yum (re-asserted here in case the row was created after migration 12).
update public.profiles set role = 'owner' where steamid = '76561199467818742';

-- When a signed-in user last opened the site (written by the steam function's `seen` action, at most every 10 min).
alter table public.profiles add column if not exists last_seen_at timestamptz;
create index if not exists profiles_last_seen on public.profiles (last_seen_at desc);
create index if not exists profiles_created on public.profiles (created_at desc);

-- Feedback from the "Send feedback" button. Anyone may send (signed in or not); only staff read it, through the
-- Edge Function. No direct access for anon/authenticated at all.
create table public.feedback (
  id          bigint generated always as identity primary key,
  user_id     uuid references auth.users (id) on delete set null,
  kind        text not null default 'other' check (kind in ('bug', 'idea', 'other')),
  message     text not null check (char_length(message) between 1 and 2000),
  page        text not null default '' check (char_length(page) <= 300),
  contact     text not null default '' check (char_length(contact) <= 200),
  device      text not null default '' check (char_length(device) <= 200),
  -- hashed sender address, only for rate limiting (never shown)
  sender_hash text not null default '',
  status      text not null default 'new' check (status in ('new', 'seen', 'done')),
  staff_note  text not null default '' check (char_length(staff_note) <= 1000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index feedback_created on public.feedback (created_at desc);
create index feedback_sender on public.feedback (sender_hash, created_at desc);
alter table public.feedback enable row level security;
revoke all on table public.feedback from anon, authenticated;
grant select, insert, update, delete on table public.feedback to service_role;

-- One-row table for site-wide settings. Everyone can read the announcement; only the owner changes it (Edge Function).
create table public.site_settings (
  id                 int primary key default 1 check (id = 1),
  announcement       text not null default '' check (char_length(announcement) <= 280),
  announcement_level text not null default 'info' check (announcement_level in ('info', 'warn')),
  announcement_link  text not null default '' check (char_length(announcement_link) <= 300),
  updated_at         timestamptz not null default now()
);
insert into public.site_settings (id) values (1) on conflict do nothing;
alter table public.site_settings enable row level security;
create policy "site_settings: anyone reads" on public.site_settings for select to anon, authenticated using (true);
grant select on table public.site_settings to anon, authenticated;
grant select, insert, update on table public.site_settings to service_role;
