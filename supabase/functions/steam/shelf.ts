/**
 * Profile shelves. "Games played" = everything you've played on Steam (playtime > 0), PlayStation and Xbox,
 * plus games you added by hand, minus ones you hid. "Wishlist" = games you want to play (added by hand).
 */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { api, appDetails, getJson, HOUR } from './logic.ts';
import { releaseTime } from '../_shared/dates.ts';
import { igdbConfigured, igdbQuery } from './catalog.ts';
import { psnLibrary, type ConsoleLibrary } from './psn.ts';
import { xboxLibrary } from './xbox.ts';
import { steamArt } from './art.ts';
import { nonGames } from './profile.ts';

type Db = ReturnType<typeof adminClient>;

export interface ShelfGame {
  platform: 'steam' | 'igdb' | 'psn' | 'xbox';
  id: string;
  name: string;
  cover: string;
  /** minutes played, when known */
  minutes: number | null;
  /** where it came from: automatic (a linked library) or added by hand */
  source: 'auto' | 'manual';
  /** wishlist only: when it comes out, if that's still ahead and known to the day */
  releaseAt?: number | null;
  /** wishlist, Steam: the art only exists at Steam's hashed paths (the plain header is a grey stand-in) */
  hashedArt?: boolean;
  /** played, Steam: software, a mod or a tool (Wallpaper Engine, Soundpad), hidden unless asked for */
  software?: boolean;
  /** played, added by hand: the stats its owner typed in (unverified) */
  self?: SelfStats;
}

export interface SelfStats {
  minutes: number | null;
  /** achievements as a fraction, or as a percentage; at most one of the two */
  got: number | null;
  total: number | null;
  pct: number | null;
  device: string | null;
  beaten: boolean;
}

const SELF_COLS = 'minutes, ach_got, ach_total, ach_pct, device, beaten';
const selfOf = (r: any): SelfStats => ({
  minutes: r.minutes ?? null, got: r.ach_got ?? null, total: r.ach_total ?? null,
  pct: r.ach_pct === null || r.ach_pct === undefined ? null : Number(r.ach_pct), device: r.device ?? null, beaten: !!r.beaten,
});
/** Achievement progress as 0..1, or null when none was typed in. */
export const selfRatio = (s: SelfStats) => (s.got !== null && s.total ? Math.min(1, s.got / s.total) : s.pct !== null ? s.pct / 100 : null);

/** Someone's self-logged games (added by hand, with stats typed in), for their profile totals and favourites. */
export async function selfLogged(db: Db, userId: string): Promise<(SelfStats & { platform: string; id: string; name: string })[]> {
  const { data } = await db.from('game_shelf').select(`platform, game_id, name, ${SELF_COLS}`).eq('user_id', userId).eq('list', 'played');
  return ((data ?? []) as any[]).map((r) => ({ platform: r.platform, id: r.game_id, name: r.name, ...selfOf(r) }));
}

/** Release times for wishlisted games that aren't out yet (Steam store dates; IGDB for the rest). */
async function withRelease(db: Db, quest: ShelfGame[]): Promise<ShelfGame[]> {
  const now = Date.now();
  const igdbIds = quest.filter((g) => g.platform === 'igdb' && /^\d+$/.test(g.id)).map((g) => g.id);
  const [steam, art, igdb] = await Promise.all([
    Promise.all(quest.map((g) => (g.platform === 'steam' ? appDetails(db, Number(g.id)).then((d) => (d ? releaseTime(d.releaseDate) : null), () => null) : null))),
    // newer games' plain header is a grey stand-in the browser can't tell apart: say which ones need the hashed path
    Promise.all(quest.map((g) => (g.platform === 'steam' ? steamArt(db, Number(g.id)).then((a) => !!a.header && !a.header.includes(`/apps/${g.id}/header`), () => false) : false))),
    igdbIds.length && igdbConfigured()
      ? cached(db, `igdbrelease:${[...igdbIds].sort().join(',')}`, 24 * HOUR, () =>
        igdbQuery(db, 'games', `fields first_release_date; where id = (${igdbIds.join(',')}); limit 50;`)
          .then((rows) => Object.fromEntries(rows.map((r: any) => [String(r.id), r.first_release_date ? Number(r.first_release_date) * 1000 : null])))).catch(() => ({}))
      : ({} as Record<string, number | null>),
  ]);
  return quest.map((g, i) => {
    const at = g.platform === 'steam' ? steam[i] : (igdb as Record<string, number | null>)[g.id] ?? null;
    return { ...g, releaseAt: at && at > now ? at : null, ...(art[i] && { hashedArt: true }) };
  });
}

/** Steam games with any playtime, most played first (cached 6 h). */
async function steamPlayed(db: Db, steamid: string): Promise<ShelfGame[]> {
  return cached(db, `played2:${steamid}`, 6 * HOUR, async () => { // 2: software marked
    const { status, body } = await getJson(api('IPlayerService/GetOwnedGames/v1/', { steamid, include_appinfo: 1, include_played_free_games: 1 }, true));
    if (status !== 200) throw new Error(`owned ${status}`);
    const played = ((body?.response?.games ?? []) as any[]).filter((g) => Number(g.playtime_forever ?? 0) > 0);
    const sw = await nonGames(played.map((g) => Number(g.appid)));
    return played
      .sort((a, b) => b.playtime_forever - a.playtime_forever)
      .map((g) => ({ platform: 'steam', id: String(g.appid), name: String(g.name ?? ''), cover: '', minutes: Number(g.playtime_forever), source: 'auto', ...(sw.has(Number(g.appid)) && { software: true }) }) as ShelfGame);
  });
}

const fromConsole = (platform: 'psn' | 'xbox', lib: ConsoleLibrary): ShelfGame[] =>
  lib.state === 'ok'
    ? lib.games.map((g) => ({ platform, id: g.trophyRef?.id ?? g.name, name: g.name, cover: g.image, minutes: g.minutes, source: 'auto' as const }))
    : [];

/** Merge automatic + manual, drop hidden ones and duplicates. Exported for tests. */
export function mergeShelf(auto: ShelfGame[], manual: ShelfGame[], hidden: Set<string>): ShelfGame[] {
  const key = (g: { platform: string; id: string }) => `${g.platform}:${g.id}`;
  const seen = new Set<string>();
  const out: ShelfGame[] = [];
  for (const g of [...auto, ...manual]) { // a game in both keeps its library hours
    const k = key(g);
    if (hidden.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(g);
  }
  // most played first; hand-added ones without hours go at the end
  const byHand = (g: ShelfGame) => (g.source === 'manual' && g.minutes === null ? 1 : 0);
  return out.sort((a, b) => byHand(a) - byHand(b) || (b.minutes ?? 0) - (a.minutes ?? 0));
}

export async function shelf(db: Db, userId: string, steamid: string) {
  const quiet = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [steam, psn, xbox, rows] = await Promise.all([
    quiet(steamPlayed(db, steamid), [] as ShelfGame[]),
    quiet(psnLibrary(db, userId), { state: 'unlinked' } as ConsoleLibrary),
    quiet(xboxLibrary(db, userId), { state: 'unlinked' } as ConsoleLibrary),
    db.from('game_shelf').select(`list, platform, game_id, name, cover, added_at, ${SELF_COLS}`).eq('user_id', userId).order('added_at', { ascending: false }),
  ]);
  const own = (rows.data ?? []) as any[];
  const row = (r: any): ShelfGame => {
    const g: ShelfGame = { platform: r.platform, id: r.game_id, name: r.name, cover: r.cover, minutes: r.minutes ?? null, source: 'manual' };
    if (r.list === 'played') g.self = selfOf(r);
    return g;
  };
  const hidden = new Set(own.filter((r) => r.list === 'hidden').map((r) => `${r.platform}:${r.game_id}`));
  return {
    played: mergeShelf([...steam, ...fromConsole('psn', psn), ...fromConsole('xbox', xbox)], own.filter((r) => r.list === 'played').map(row), hidden),
    quest: await withRelease(db, own.filter((r) => r.list === 'quest').map(row)),
    hiddenCount: hidden.size,
  };
}
