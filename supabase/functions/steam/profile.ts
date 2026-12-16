/** Phase 5: profile stats, friends in-game, and prices (CheapShark). Used by the `steam` Edge Function. */
import type { adminClient } from '../_shared/clients.ts';
import { cached, forget, getPlayerSummaries } from '../_shared/steamApi.ts';
import { api, getJson, HOUR, loadGlobalPercents, loadSchema, MIN, UA } from './logic.ts';
import { combineStats, type GamingStats, type PlatGame } from '../_shared/gamingStats.ts';
import { selfRatio, type SelfStats } from './shelf.ts';
import type { ConsoleLibrary } from './psn.ts';

type Db = ReturnType<typeof adminClient>;

/** Runs `f` over items with at most `limit` in flight. */
export async function mapLimit<T, R>(items: T[], limit: number, f: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await f(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

// ---------------------------------------------------------------- stats

export const STATS_SAMPLE = 30;

export interface RareAchievement {
  appid: number;
  game: string;
  name: string;
  description: string;
  icon: string;
  percent: number;
  unlockedAt: number;
}

export type ProfileStats =
  | { state: 'private' }
  | {
      state: 'ok';
      generatedAt: string;
      totalMinutes: number;
      gamesOwned: number;
      gamesPlayed: number;
      sampledGames: number;
      avgCompletion: number | null; // % across sampled games where you have at least one achievement
      achievementsEarned: number;
      perfectGames: number;
      rarest: RareAchievement[];
      topGames: { appid: number; name: string; minutes: number }[];
      /** every played game; achievements only for the sampled ones (total 0 otherwise) */
      games: SteamGameStat[];
    };

export type SteamGameStat = PlatGame & { appid: number; hasStats: boolean };

/** A player's unlocked achievements in one game (apiname → unlock time), cached 12 h. */
export const playerUnlocked = (db: Db, steamid: string, appid: number) =>
  cached(db, `statach:${steamid}:${appid}`, 12 * HOUR, async () => {
    const res = await getJson(api('ISteamUserStats/GetPlayerAchievements/v1/', { steamid, appid }, true));
    const out: Record<string, number> = {};
    for (const a of res.body?.playerstats?.achievements ?? []) if (a.achieved === 1) out[a.apiname] = Number(a.unlocktime ?? 0);
    return out;
  });

/** Earned / defined achievements in one Steam game. */
export async function steamAchCount(db: Db, steamid: string, appid: number) {
  const [schema, unlocked] = await Promise.all([loadSchema(db, appid), playerUnlocked(db, steamid, appid)]);
  return { earned: schema.filter((a) => a.id in unlocked).length, total: schema.length };
}

/** Stats as sent to the browser: without the per-game lines (only the server needs those). */
export const slimStats = (s: ProfileStats | null): ProfileStats | null => {
  if (s?.state !== 'ok') return s;
  const { games: _games, ...rest } = s;
  return rest as ProfileStats;
};

/** Steam stats plus linked PlayStation / Xbox libraries, merged (see combineStats). */
export function combinedStats(s: ProfileStats | null, psn: ConsoleLibrary, xbox: ConsoleLibrary, self: (SelfStats & { name: string })[] = []): GamingStats {
  const con = (lib: ConsoleLibrary): PlatGame[] =>
    lib.state === 'ok' ? lib.games.map((g) => ({ name: g.name, minutes: g.minutes ?? 0, earned: g.trophies?.earned ?? 0, total: g.trophies?.total ?? 0 })) : [];
  const ok = s?.state === 'ok' ? s : null;
  const own = self.map((g) => ({ name: g.name, minutes: g.minutes ?? 0, ratio: selfRatio(g) }));
  return combineStats({ steam: ok?.games ?? [], psn: con(psn), xbox: con(xbox) }, ok ? { steam: ok.totalMinutes } : undefined, own);
}

/** Steam store app types that aren't games: 2 mod (tModLoader), 6 software (Wallpaper Engine, Soundpad), 13 tool. */
const NOT_GAME = new Set([2, 6, 13]);
/** The apps among `appids` that Steam files as software, mods or tools (one store call per 50; unknown apps count as games). */
export async function nonGames(appids: number[]): Promise<Set<number>> {
  const chunks: number[][] = [];
  for (let i = 0; i < appids.length; i += 50) chunks.push(appids.slice(i, i + 50));
  const found = await mapLimit(chunks, 3, async (chunk) => {
    try {
      const input = { ids: chunk.map((appid) => ({ appid })), context: { language: 'english', country_code: 'US' }, data_request: {} };
      const { status, body } = await getJson(api('IStoreBrowseService/GetItems/v1/', { input_json: JSON.stringify(input) }, true));
      if (status !== 200) return [];
      return ((body?.response?.store_items ?? []) as any[]).filter((it) => NOT_GAME.has(Number(it?.type))).map((it) => Number(it.appid));
    } catch {
      return []; // can't tell: keep them
    }
  });
  return new Set(found.flat());
}

async function computeStats(db: Db, steamid: string): Promise<ProfileStats> {
  const { status, body } = await getJson(
    api('IPlayerService/GetOwnedGames/v1/', { steamid, include_appinfo: 1, include_played_free_games: 1 }, true),
  );
  if (status !== 200) throw new Error(`owned ${status}`);
  const r = body?.response ?? {};
  if (!('game_count' in r)) return { state: 'private' };
  const all = ((r.games ?? []) as any[]).map((g) => ({
    appid: Number(g.appid),
    name: String(g.name ?? ''),
    minutes: Number(g.playtime_forever ?? 0),
    hasStats: !!g.has_community_visible_stats,
  }));
  // software (Wallpaper Engine, Soundpad…) and mods aren't games: they'd top the playtime and rarity lists
  const skip = await nonGames(all.map((g) => g.appid));
  const games = all.filter((g) => !skip.has(g.appid));
  const played = games.filter((g) => g.minutes > 0).sort((a, b) => b.minutes - a.minutes);
  const sample = played.filter((g) => g.hasStats).slice(0, STATS_SAMPLE);

  const perGame = await mapLimit(sample, 6, async (g) => {
    try {
      const [schema, global, unlocked] = await Promise.all([
        loadSchema(db, g.appid),
        loadGlobalPercents(db, g.appid),
        playerUnlocked(db, steamid, g.appid),
      ]);
      return { g, schema, global, unlocked };
    } catch {
      return null; // one failing game shouldn't break the card
    }
  });

  let earnedTotal = 0;
  let perfect = 0;
  const completions: number[] = [];
  const rare: RareAchievement[] = [];
  const ach = new Map<number, { earned: number; total: number }>();
  for (const x of perGame) {
    if (!x || !x.schema.length) continue;
    const earned = x.schema.filter((a) => a.id in x.unlocked);
    ach.set(x.g.appid, { earned: earned.length, total: x.schema.length });
    earnedTotal += earned.length;
    if (earned.length) completions.push(earned.length / x.schema.length);
    if (earned.length === x.schema.length) perfect++;
    for (const a of earned) {
      const pct = x.global[a.id];
      if (pct === undefined || !Number.isFinite(pct)) continue;
      rare.push({ appid: x.g.appid, game: x.g.name, name: a.name, description: a.description, icon: a.icon, percent: pct, unlockedAt: x.unlocked[a.id] });
    }
  }
  rare.sort((a, b) => a.percent - b.percent);

  return {
    state: 'ok',
    generatedAt: new Date().toISOString(),
    totalMinutes: games.reduce((n, g) => n + g.minutes, 0),
    gamesOwned: games.length,
    gamesPlayed: played.length,
    sampledGames: sample.length,
    avgCompletion: completions.length ? Math.round((completions.reduce((a, b) => a + b, 0) / completions.length) * 1000) / 10 : null,
    achievementsEarned: earnedTotal,
    perfectGames: perfect,
    rarest: rare.slice(0, 5),
    topGames: played.slice(0, 5).map(({ appid, name, minutes }) => ({ appid, name, minutes })),
    games: played.map(({ appid, name, minutes, hasStats }) => ({ appid, name, minutes, hasStats, earned: ach.get(appid)?.earned ?? 0, total: ach.get(appid)?.total ?? 0 })),
  };
}

/** Cached 6 h. `refresh` recomputes if the cached copy is older than 10 minutes. */
export async function profileStats(db: Db, steamid: string, refresh = false): Promise<ProfileStats> {
  const key = `profilestats3:${steamid}`; // 2: added per-game lines; 3: software left out
  if (refresh) {
    const { data } = await db.from('steam_cache').select('fetched_at').eq('key', key).maybeSingle();
    if (!data || Date.now() - new Date(data.fetched_at).getTime() > 10 * MIN * 1000) {
      forget(key);
      await db.from('steam_cache').delete().eq('key', key);
    }
  }
  return cached(db, key, 6 * HOUR, () => computeStats(db, steamid));
}

// ---------------------------------------------------------------- friends

export interface FriendInGame {
  steamid: string;
  name: string;
  avatar: string;
  profileUrl: string;
  appid: number;
  game: string;
}

export type FriendsNow =
  | { state: 'private' }
  | { state: 'ok'; total: number; privateCount: number; online: number; inGame: FriendInGame[] };

/** Friends currently in a game (optionally only `appid`). Your friend list must be public. */
export async function friendsNow(db: Db, steamid: string, appid?: number): Promise<FriendsNow> {
  const list = await cached(db, `friendlist:${steamid}`, HOUR, async () => {
    const { status, body } = await getJson(api('ISteamUser/GetFriendList/v1/', { steamid, relationship: 'friend' }, true));
    if (status === 401 || status === 403) return { private: true, ids: [] as string[] };
    if (status !== 200) throw new Error(`friendlist ${status}`);
    return { private: false, ids: ((body?.friendslist?.friends ?? []) as any[]).map((f) => String(f.steamid)) };
  });
  if (list.private) return { state: 'private' };

  const summaries = await cached(db, `friendsum:${steamid}`, 2 * MIN, async () => {
    const chunks: string[][] = [];
    for (let i = 0; i < list.ids.length; i += 100) chunks.push(list.ids.slice(i, i + 100));
    const all = (await mapLimit(chunks, 3, (c) => getPlayerSummaries(c))).flat();
    return all.map((p) => ({
      steamid: p.steamid,
      name: p.personaname,
      avatar: p.avatarfull,
      profileUrl: p.profileurl,
      public: p.communityvisibilitystate === 3,
      online: (p.personastate ?? 0) > 0,
      appid: p.gameid ? Number(p.gameid) : null,
      game: p.gameextrainfo ?? '',
    }));
  });

  const inGame = summaries
    .filter((f) => f.appid && (!appid || f.appid === appid))
    .map((f) => ({ steamid: f.steamid, name: f.name, avatar: f.avatar, profileUrl: f.profileUrl, appid: f.appid!, game: f.game }))
    .sort((a, b) => a.game.localeCompare(b.game) || a.name.localeCompare(b.name));
  return {
    state: 'ok',
    total: list.ids.length,
    privateCount: summaries.filter((f) => !f.public).length,
    online: summaries.filter((f) => f.online).length,
    inGame,
  };
}

// ---------------------------------------------------------------- prices (CheapShark)

const CS = 'https://www.cheapshark.com/api/1.0';
const STEAM_STORE_ID = '1';

export interface PriceInfo {
  appid: number;
  title: string;
  best: { store: string; price: number; retail: number; savings: number; url: string } | null;
  steam: { price: number; retail: number; savings: number } | null;
  lowestEver: { price: number; date: number } | null;
}

async function csJson(path: string): Promise<any> {
  const { status, body } = await getJson(`${CS}${path}`, { headers: { 'User-Agent': UA } });
  if (status === 429) throw new Error('CheapShark rate limit');
  if (status !== 200) throw new Error(`cheapshark ${status}`);
  return body;
}

const storeNames = (db: Db) =>
  cached(db, 'cs:stores', 24 * HOUR, async () => {
    const out: Record<string, string> = {};
    for (const s of (await csJson('/stores')) ?? []) out[String(s.storeID)] = String(s.storeName);
    return out;
  });

/** Current deals for up to 25 Steam games, USD. Games CheapShark doesn't track come back with nulls. */
export async function prices(db: Db, appids: number[]): Promise<PriceInfo[]> {
  const ids = [...new Set(appids)].slice(0, 25);
  // Steam appid -> CheapShark gameID (rarely changes)
  const csIds = await mapLimit(ids, 4, (appid) =>
    cached(db, `cs:id:${appid}`, 7 * 24 * HOUR, async () => {
      const list = (await csJson(`/games?steamAppID=${appid}`)) as any[];
      const hit = (list ?? []).find((g) => String(g.steamAppID) === String(appid));
      return { id: hit ? String(hit.gameID) : null, title: hit ? String(hit.external ?? '') : '' };
    }).catch(() => ({ id: null, title: '' })),
  );
  const stores = await storeNames(db).catch(() => ({} as Record<string, string>));

  const out = await mapLimit(ids, 4, async (appid) => {
    const ref = csIds[ids.indexOf(appid)];
    const empty: PriceInfo = { appid, title: ref.title, best: null, steam: null, lowestEver: null };
    if (!ref.id) return empty;
    try {
      const g = await cached(db, `cs:game:${ref.id}`, HOUR, () => csJson(`/games?id=${ref.id}`));
      const deals = ((g?.deals ?? []) as any[]).map((d) => ({
        storeID: String(d.storeID),
        dealID: String(d.dealID),
        price: Number(d.price),
        retail: Number(d.retailPrice),
        savings: Math.round(Number(d.savings)),
      }));
      const best = deals.sort((a, b) => a.price - b.price)[0];
      const steam = deals.find((d) => d.storeID === STEAM_STORE_ID);
      return {
        appid,
        title: String(g?.info?.title ?? ref.title),
        best: best
          ? {
              store: stores[best.storeID] ?? `Store ${best.storeID}`,
              price: best.price,
              retail: best.retail,
              savings: best.savings,
              url: `https://www.cheapshark.com/redirect?dealID=${encodeURIComponent(best.dealID)}`,
            }
          : null,
        steam: steam ? { price: steam.price, retail: steam.retail, savings: steam.savings } : null,
        lowestEver: g?.cheapestPriceEver ? { price: Number(g.cheapestPriceEver.price), date: Number(g.cheapestPriceEver.date) } : null,
      };
    } catch {
      return empty;
    }
  });
  // games CheapShark doesn't track (EA's, like Battlefield 6): Steam's own US price, so there's still a number
  return mapLimit(out, 4, async (p) => {
    if (p.best) return p;
    const s = await steamPrice(db, p.appid).catch(() => null);
    if (!s) return p;
    return { ...p, steam: s, best: { store: 'Steam', ...s, url: `https://store.steampowered.com/app/${p.appid}/` } };
  });
}

/** Steam's own US price for one game (null: free, not sold, or unknown), cached an hour. Exported for tests. */
export const steamPrice = (db: Db, appid: number) =>
  cached(db, `steamprice:${appid}`, HOUR, async () => {
    const { status, body } = await getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&cc=us&filters=price_overview`);
    if (status !== 200) throw new Error(`appdetails ${status}`);
    return priceFromOverview(body?.[appid]?.data?.price_overview);
  });

/** Steam's price_overview (cents) as dollars. Exported for tests. */
export function priceFromOverview(o: any): { price: number; retail: number; savings: number } | null {
  if (!o || typeof o.final !== 'number' || o.currency !== 'USD') return null;
  return { price: o.final / 100, retail: (o.initial ?? o.final) / 100, savings: Number(o.discount_percent ?? 0) };
}

// ---------------------------------------------------------------- friends who also use samoilov

export interface SiteFriend {
  steamid: string;
  /** they left their samoilov page public (link to /u/<steamid>) */
  publicPage: boolean;
  name: string;
  avatar: string;
  profileUrl: string;
  inGame: { appid: number; game: string } | null;
}

/** Your Steam friends who have signed in to samoilov too (no friend requests needed). */
export async function friendsOnSite(db: Db, steamid: string): Promise<{ state: 'private' } | { state: 'ok'; friends: SiteFriend[] }> {
  const now = await friendsNow(db, steamid); // fills the friend list + summaries caches
  if (now.state === 'private') return { state: 'private' };
  const list = await cached(db, `friendlist:${steamid}`, HOUR, async () => ({ private: false, ids: [] as string[] }));
  if (!list.ids.length) return { state: 'ok', friends: [] };
  const members = new Set<string>();
  const pages = new Map<string, boolean>();
  for (let i = 0; i < list.ids.length; i += 200) {
    const { data } = await db.from('profiles').select('steamid, public_page').in('steamid', list.ids.slice(i, i + 200));
    for (const r of data ?? []) {
      members.add(String(r.steamid));
      pages.set(String(r.steamid), r.public_page !== false);
    }
  }
  if (!members.size) return { state: 'ok', friends: [] };
  const summaries = await getPlayerSummaries([...members].slice(0, 100));
  return {
    state: 'ok',
    friends: summaries
      .map((p) => ({
        steamid: p.steamid,
        publicPage: pages.get(p.steamid) ?? false,
        name: p.personaname,
        avatar: p.avatarfull,
        profileUrl: p.profileurl,
        inGame: p.gameid ? { appid: Number(p.gameid), game: p.gameextrainfo ?? '' } : null,
      }))
      .sort((a, b) => Number(!!b.inGame) - Number(!!a.inGame) || a.name.localeCompare(b.name)),
  };
}
