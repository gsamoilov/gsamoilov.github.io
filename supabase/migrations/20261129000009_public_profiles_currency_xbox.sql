-- Public profile pages, per-account currency, and Xbox linking without a bio code.

-- 1) Profile settings the user may change themselves.
alter table public.profiles
  add column public_page boolean not null default true,
  add column page_theme  text    not null default 'crimson'
    check (page_theme in ('crimson', 'abyss', 'void', 'frost', 'autumn', 'synthwave', 'cyberpunk', 'terminal')),
  add column currency    text    not null default 'USD' check (currency ~ '^[A-Z]{3}$');

-- Users may update their own row, but only these three columns (column-level grant below);
-- steamid / name / avatar are still written only by the steam-auth Edge Function.
create policy "profiles: update own settings"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
grant update (public_page, page_theme, currency) on table public.profiles to authenticated;

-- Fast "people" search by Steam name (public pages only).
create index profiles_persona_name_lower on public.profiles (lower(persona_name)) where public_page;

-- 2) Xbox links are now made by gamertag alone (no proof), marked unverified. Several samoilov accounts
--    may claim the same gamertag, so an unverified claim can never block the real owner.
--    PlayStation keeps its proof step and stays one-account-per-PSN-ID.
alter table public.linked_accounts drop constraint if exists linked_accounts_platform_account_id_key;
alter table public.linked_accounts add column verified boolean not null default true;
create unique index linked_accounts_psn_unique on public.linked_accounts (account_id) where platform = 'psn';
