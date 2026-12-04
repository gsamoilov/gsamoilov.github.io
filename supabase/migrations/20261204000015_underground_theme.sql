-- New theme: Underground (purple ruins). Allow it as a public page theme.
alter table public.profiles drop constraint if exists profiles_page_theme_check;
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'abyss', 'void', 'frost', 'autumn', 'synthwave', 'cyberpunk', 'anime', 'manga', 'underground', 'terminal'));
