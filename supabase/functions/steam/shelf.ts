/**
 * Profile shelves. "Games played" = everything you've played on Steam (playtime > 0), PlayStation and Xbox,
 * plus games you added by hand, minus ones you hid. "Quest Log" = games you want to play (added by hand).
 */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { api, getJson, HOUR } from './logic.ts';
import { psnLibrary, type ConsoleLibrary } from './psn.ts';
import { xboxLibrary } from './xbox.ts';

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
}

/** Steam games with any playtime, most played first (cached 6 h). */
async function steamPlayed(db: Db, steamid: string): Promise<ShelfGame[]> {
  return cached(db, `played:${steamid}`, 6 * HOUR, async () => {
    const { status, body } = await getJson(api('IPlayerService/GetOwnedGames/v1/', { steamid, include_appinfo: 1, include_played_free_games: 1 }, true));
    if (status !== 200) throw new Error(`owned ${status}`);
    return ((body?.response?.games ?? []) as any[])
      .filter((g) => Number(g.playtime_forever ?? 0) > 0)
      .sort((a, b) => b.playtime_forever - a.playtime_forever)
      .map((g) => ({ platform: 'steam', id: String(g.appid), name: String(g.name ?? ''), cover: '', minutes: Number(g.playtime_forever), source: 'auto' }) as ShelfGame);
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
  for (const g of [...manual, ...auto]) {
    const k = key(g);
    if (hidden.has(k) || seen.has(k)) continue;
    seen.add(k);
    out.push(g);
  }
  // most played first; hand-added ones without hours keep their place at the front
  return out.sort((a, b) => (a.source === 'manual' && a.minutes === null ? -1 : 0) - (b.source === 'manual' && b.minutes === null ? -1 : 0) || (b.minutes ?? 0) - (a.minutes ?? 0));
}

export async function shelf(db: Db, userId: string, steamid: string) {
  const quiet = <T,>(p: Promise<T>, fallback: T) => p.catch(() => fallback);
  const [steam, psn, xbox, rows] = await Promise.all([
    quiet(steamPlayed(db, steamid), [] as ShelfGame[]),
    quiet(psnLibrary(db, userId), { state: 'unlinked' } as ConsoleLibrary),
    quiet(xboxLibrary(db, userId), { state: 'unlinked' } as ConsoleLibrary),
    db.from('game_shelf').select('list, platform, game_id, name, cover, added_at').eq('user_id', userId).order('added_at', { ascending: false }),
  ]);
  const own = (rows.data ?? []) as any[];
  const row = (r: any): ShelfGame => ({ platform: r.platform, id: r.game_id, name: r.name, cover: r.cover, minutes: null, source: 'manual' });
  const hidden = new Set(own.filter((r) => r.list === 'hidden').map((r) => `${r.platform}:${r.game_id}`));
  return {
    played: mergeShelf([...steam, ...fromConsole('psn', psn), ...fromConsole('xbox', xbox)], own.filter((r) => r.list === 'played').map(row), hidden),
    quest: own.filter((r) => r.list === 'quest').map(row),
    hiddenCount: hidden.size,
  };
}
