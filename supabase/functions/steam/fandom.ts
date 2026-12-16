/**
 * A game's Fandom wiki, for games with no independent wiki. Fandom pages can't be framed and sit behind a
 * bot check, but each wiki's api.php answers, so the built-in reader shows it like any other wiki.
 */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { getJson, HOUR } from './logic.ts';

export interface FandomHit { name: string; url: string; hub?: string; language?: string; pageViews?: number }
export interface FandomWiki { id: string; name: string; host: string; base: string; api: string; article: string; main: string; exact: boolean }

export const FANDOM_HOST = /^[a-z0-9-]+\.fandom\.com$/;
const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/^the /, '').trim();

/**
 * The likeliest wiki for a game from Fandom's search: an English games wiki with real traffic whose name or
 * address has the game's first word or its initials ("GTA" for Grand Theft Auto); the most viewed wins.
 * Exported for tests.
 */
export function pickFandom(game: string, hits: FandomHit[]): { hit: FandomHit; exact: boolean } | null {
  const words = norm(game).split(' ').filter(Boolean);
  if (!words.length) return null;
  const initials = words.slice(0, 3).map((w) => w[0]).join('');
  let best: FandomHit | null = null;
  for (const h of hits.slice(0, 5)) {
    let host = '';
    try { host = new URL(h.url).host; } catch { continue; }
    if (!FANDOM_HOST.test(host) || h.hub !== 'games' || (h.language ?? 'en') !== 'en' || (h.pageViews ?? 0) < 1000) continue;
    const text = ` ${norm(h.name)} ${norm(host.split('.')[0])} `;
    const related = text.includes(` ${words[0]}`) || (initials.length === 3 && text.includes(` ${initials}`));
    if (related && (!best || (h.pageViews ?? 0) > (best.pageViews ?? 0))) best = h;
  }
  return best && { hit: best, exact: ` ${norm(best.name)} `.includes(` ${words.join(' ')} `) };
}

export function fandomWiki(db: ReturnType<typeof adminClient>, game: string): Promise<{ wiki: FandomWiki | null }> {
  const key = norm(game).slice(0, 120);
  if (!key) return Promise.resolve({ wiki: null });
  return cached(db, `fandom:${key}`, 30 * 24 * HOUR, async () => {
    const s = new URL('https://services.fandom.com/unified-search/community-search');
    s.search = new URLSearchParams({ query: game.slice(0, 120), lang: 'en', limit: '5' }).toString();
    const { status, body } = await getJson(s);
    if (status !== 200) throw new Error(`fandom search ${status}`);
    const pick = pickFandom(game, (body?.results ?? []) as FandomHit[]);
    if (!pick) return { wiki: null };
    const host = new URL(pick.hit.url).host;
    const info = await getJson(`https://${host}/api.php?action=query&meta=siteinfo&format=json&formatversion=2`);
    const main = info.body?.query?.general?.mainpage;
    if (info.status !== 200 || typeof main !== 'string') return { wiki: null };
    return {
      wiki: {
        id: `fandom:${host}`, name: String(info.body.query.general.sitename ?? pick.hit.name), host, base: `https://${host}`,
        api: `https://${host}/api.php`, article: `https://${host}/wiki/`, main: main.replace(/ /g, '_'), exact: pick.exact,
      },
    };
  });
}
