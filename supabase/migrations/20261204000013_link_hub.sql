-- samoilov.org/go: the owner's link hub (socials). One row; anyone can read it; only the owner edits it, through
-- the steam Edge Function (it validates links and stores copies of icons/profile pictures).
create table public.link_hub (
  id           smallint primary key default 1 check (id = 1),
  title        text not null default '' check (char_length(title) <= 60),
  description  text not null default '' check (char_length(description) <= 300),
  avatar       text not null default '',
  theme        text not null default 'crimson',
  accent       text not null default '' check (accent = '' or accent ~ '^#[0-9a-f]{6}$'),
  button_style text not null default 'pill' check (button_style in ('pill', 'rounded', 'square', 'outline')),
  effects      boolean not null default true,
  -- [{id, label, url, icon: 'site'|'avatar'|'none', iconUrl}]
  links        jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array' and jsonb_array_length(links) <= 40),
  updated_at   timestamptz not null default now()
);
insert into public.link_hub (id, title) values (1, 'samoilov') on conflict do nothing;
alter table public.link_hub enable row level security;
create policy "hub: anyone can read" on public.link_hub for select to anon, authenticated using (true);
revoke all on table public.link_hub from anon, authenticated;
grant select on table public.link_hub to anon, authenticated;
grant select, insert, update on table public.link_hub to service_role;

-- Public bucket for the hub's icons and profile pictures (copies, so visitors never load third-party images).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hub', 'hub', true, 1048576, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'])
on conflict (id) do nothing;
