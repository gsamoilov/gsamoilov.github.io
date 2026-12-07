-- New theme: Overworld (a pixel sandbox world at dusk).
alter table public.profiles drop constraint if exists profiles_page_theme_check;
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'aliensea', 'void', 'western', 'cyberpunk', 'anime', 'manga', 'underground',
                        'ragnarok', 'hollow', 'neoncoast', 'lightbulb', 'summit', 'overworld', 'terminal'));
