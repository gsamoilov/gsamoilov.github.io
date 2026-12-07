-- Autumn is retired: Western replaces it. New theme: Summit. (Terminal stays allowed; it's a secret in the menu.)
alter table public.profiles drop constraint if exists profiles_page_theme_check;
update public.profiles set page_theme = 'western' where page_theme = 'autumn';
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'aliensea', 'void', 'western', 'cyberpunk', 'anime', 'manga', 'underground',
                        'ragnarok', 'hollow', 'neoncoast', 'lightbulb', 'summit', 'terminal'));
update public.link_hub set theme = 'western' where theme = 'autumn';
