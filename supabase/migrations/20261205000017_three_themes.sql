-- New themes: Ragnarök, Hollow, Neon Coast. Allow them as public page themes.
alter table public.profiles drop constraint if exists profiles_page_theme_check;
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'abyss', 'void', 'frost', 'autumn', 'synthwave', 'cyberpunk', 'anime', 'manga', 'underground',
                        'ragnarok', 'hollow', 'neoncoast', 'terminal'));
