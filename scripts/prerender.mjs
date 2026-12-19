// GitHub Pages has no rewrites: a path with no file answers 404 (the app still loads from 404.html, but search
// engines and link previews see a dead page). So the games people actually open get real files:
// dist/game/<appid>.html and dist/game/<appid>/play.html, each the app's index.html with that game's title,
// description and preview image. Games outside the list still answer 404 (until the site moves to a host with rewrites).
// Runs after `vite build`; without the backend config (local builds) it does nothing.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const URL = process.env.VITE_SUPABASE_URL, KEY = process.env.VITE_SUPABASE_ANON_KEY;
if (!URL || !KEY) {
  console.log('prerender: no backend config, skipped');
  process.exit(0);
}

const call = async (body) => {
  const r = await fetch(`${URL}/functions/v1/steam`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'content-type': 'application/json', origin: 'https://samoilov.org' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  if (!r.ok) throw new Error(`${body.action}: HTTP ${r.status}`);
  return r.json();
};

const games = new Map(); // appid -> name
try {
  const [index, popular, trending] = await Promise.all([call({ action: 'search-index' }), call({ action: 'charts', kind: 'popular' }), call({ action: 'charts', kind: 'trending' })]);
  for (const e of [...popular, ...trending]) if (e.appid) games.set(e.appid, e.name);
  for (const [, appid, name] of index) if (appid && !games.has(appid)) games.set(appid, name);
} catch (e) {
  // a deploy shouldn't fail because the backend is slow: the pages still work, they just answer 404 like before
  console.warn('prerender: skipped,', e.message);
  process.exit(0);
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const shell = readFileSync('dist/index.html', 'utf8');
const page = (title, desc, url, image) =>
  shell
    .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta name="description" content="[^"]*"/, `<meta name="description" content="${esc(desc)}"`)
    .replace(/<meta property="og:title" content="[^"]*"/, `<meta property="og:title" content="${esc(title)}"`)
    .replace(/<meta property="og:description" content="[^"]*"/, `<meta property="og:description" content="${esc(desc)}"`)
    .replace(/<meta property="og:url" content="[^"]*"/, `<meta property="og:url" content="${esc(url)}"`)
    .replace(/<meta property="og:image" content="[^"]*"/, `<meta property="og:image" content="${esc(image)}"`)
    .replace('<meta name="twitter:card" content="summary"', '<meta name="twitter:card" content="summary_large_image"');

let n = 0;
for (const [appid, name] of games) {
  if (!/^\d+$/.test(String(appid))) continue;
  const image = `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/header.jpg`;
  mkdirSync(`dist/game/${appid}`, { recursive: true });
  writeFileSync(`dist/game/${appid}.html`, page(`${name} · samoilov.org`, `${name}: prices, deals, platforms and reviews, plus a companion with the wiki, missed achievements and patch notes.`, `https://samoilov.org/game/${appid}`, image));
  writeFileSync(`dist/game/${appid}/play.html`, page(`${name} · companion · samoilov.org`, `Playing ${name}? The wiki, your missed achievements, notes and patch notes, open next to the game.`, `https://samoilov.org/game/${appid}/play`, image));
  n++;
}
console.log(`prerender: ${n} games`);
