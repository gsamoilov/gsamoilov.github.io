/**
 * Wikis added by hand on top of the generated Indie Wiki Buddy list: games whose best wiki lives on Fandom.
 * Fandom pages can't be framed (X-Frame-Options: SAMEORIGIN) and its article pages sit behind a bot check,
 * but its api.php answers, so the built-in reader shows them like any other wiki (CC BY-SA, credited).
 */
export const EXTRA_WIKIS = [
  {
    id: 'fandom-hades', keys: ['Hades', 'Hades II'], name: 'Hades Wiki', host: 'hades.fandom.com',
    base: 'https://hades.fandom.com', api: 'https://hades.fandom.com/api.php', article: 'https://hades.fandom.com/wiki/',
    main: 'Hades_Wiki', official: false,
  },
];
export const EXTRA_WIKI_HOSTS = new Set(EXTRA_WIKIS.map((w) => w.host));
