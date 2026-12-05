-- Retired themes → replacements: Abyss → Alien Sea, Frost → Ragnarök, Synthwave → Neon Coast.
alter table public.profiles drop constraint if exists profiles_page_theme_check;
update public.profiles set page_theme = case page_theme
  when 'abyss' then 'aliensea' when 'frost' then 'ragnarok' when 'synthwave' then 'neoncoast' else page_theme end;
alter table public.profiles add constraint profiles_page_theme_check
  check (page_theme in ('crimson', 'aliensea', 'void', 'autumn', 'cyberpunk', 'anime', 'manga', 'underground',
                        'ragnarok', 'hollow', 'neoncoast', 'terminal'));
update public.link_hub set theme = case theme
  when 'abyss' then 'aliensea' when 'frost' then 'ragnarok' when 'synthwave' then 'neoncoast' else theme end;
