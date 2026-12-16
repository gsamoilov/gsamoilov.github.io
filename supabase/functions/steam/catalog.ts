/**
 * Phase 6: game search for every platform (IGDB) and Steam charts (Popular / Trending).
 * IGDB credentials come from Supabase secrets IGDB_CLIENT_ID / IGDB_CLIENT_SECRET (a Twitch app).
 * Without them, search falls back to Steam's store search.
 */
import type { adminClient } from '../_shared/clients.ts';
import { steamArts } from './art.ts';
import { cached, forget } from '../_shared/steamApi.ts';
import { mapLimit, nonGames } from './profile.ts';
import { api, currentPlayers, getJson, HOUR, MIN, search as steamSearch } from './logic.ts';

type Db = ReturnType<typeof adminClient>;
const STEAM_SOURCE = 1; // IGDB external game source id for Steam

// ---------------------------------------------------------------- IGDB

export const igdbConfigured = () => !!(Deno.env.get('IGDB_CLIENT_ID') && Deno.env.get('IGDB_CLIENT_SECRET'));

// parallel IGDB calls share one token request
let tokenInflight: Promise<string> | null = null;
function igdbToken(db: Db): Promise<string> {
  tokenInflight ??= fetchIgdbToken(db).finally(() => {
    tokenInflight = null;
  });
  return tokenInflight;
}

async function fetchIgdbToken(db: Db): Promise<string> {
  const id = Deno.env.get('IGDB_CLIENT_ID')!;
  const secret = Deno.env.get('IGDB_CLIENT_SECRET')!;
  const t = await cached(db, 'igdb:token', 30 * 24 * HOUR, async () => {
    const u = new URL('https://id.twitch.tv/oauth2/token');
    u.searchParams.set('client_id', id);
    u.searchParams.set('client_secret', secret);
    u.searchParams.set('grant_type', 'client_credentials');
    const res = await fetch(u, { method: 'POST' });
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.access_token) throw new Error(`twitch token ${res.status}`);
    return { token: String(body.access_token), expiresAt: Date.now() + Number(body.expires_in ?? 0) * 1000 };
  });
  if (t.expiresAt - Date.now() < 24 * 3600e3) {
    // about to expire: drop it and fetch a fresh one
    forget('igdb:token');
    await db.from('steam_cache').delete().eq('key', 'igdb:token');
    return fetchIgdbToken(db);
  }
  return t.token;
}

/** Raw IGDB query (Apicalypse). */
export const igdbQuery = (db: Db, endpoint: string, query: string) => igdb(db, endpoint, query);

async function igdb(db: Db, endpoint: string, query: string): Promise<any[]> {
  const token = await igdbToken(db);
  const res = await fetch(`https://api.igdb.com/v4/${endpoint}`, {
    method: 'POST',
    headers: { 'Client-ID': Deno.env.get('IGDB_CLIENT_ID')!, Authorization: `Bearer ${token}`, Accept: 'application/json' },
    body: query,
  });
  if (res.status === 401) {
    forget('igdb:token');
    await db.from('steam_cache').delete().eq('key', 'igdb:token');
  }
  if (!res.ok) throw new Error(`igdb ${res.status}`);
  return (await res.json()) as any[];
}

export const igdbCover = (imageId?: string, size = 't_cover_big') =>
  imageId ? `https://images.igdb.com/igdb/image/upload/${size}/${imageId}.jpg` : '';

export function steamAppidOf(g: any): number | null {
  for (const e of g?.external_games ?? []) {
    const src = typeof e.external_game_source === 'object' ? e.external_game_source?.id : e.external_game_source;
    if ((src ?? e.category) === STEAM_SOURCE && /^\d+$/.test(String(e.uid ?? ''))) return Number(e.uid);
  }
  return null;
}

export interface SearchResult {
  igdbId: number | null;
  appid: number | null; // Steam appid when the game is on Steam
  name: string;
  cover: string;
  year: number | null;
  platforms: string[];
}

const GAME_FIELDS =
  'name,slug,first_release_date,cover.image_id,platforms.abbreviation,platforms.name,' +
  'external_games.uid,external_games.category,external_games.external_game_source,total_rating_count,hypes,game_type,category';

function toResult(g: any): SearchResult {
  return {
    igdbId: Number(g.id),
    appid: steamAppidOf(g),
    name: String(g.name ?? ''),
    cover: igdbCover(g.cover?.image_id),
    year: g.first_release_date ? new Date(g.first_release_date * 1000).getUTCFullYear() : null,
    platforms: ((g.platforms ?? []) as any[]).map((p) => String(p.abbreviation ?? p.name ?? '')).filter(Boolean),
  };
}

export interface SearchResponse {
  results: SearchResult[];
  /** set when we fixed a typo, e.g. "witchr" -> "witcher" */
  correctedTo?: string;
}

const FILTER = 'version_parent = null & themes != (42)'; // main entries only; no adult-only games (theme 42 = Erotic)

/** IGDB full-text search + "name contains" search (sorted by popularity), merged and re-ranked. */
async function igdbSearchRaw(db: Db, t: string): Promise<any[]> {
  const q = t.replace(/["\\*]/g, ' ').trim();
  const [byText, byContains] = await Promise.all([
    igdb(db, 'games', `search "${q}"; fields ${GAME_FIELDS}; where ${FILTER}; limit 50;`),
    igdb(db, 'games', `fields ${GAME_FIELDS}; where name ~ *"${q}"* & ${FILTER}; sort total_rating_count desc; limit 40;`).catch(() => []),
  ]);
  const seen = new Set<number>();
  return [...byText, ...byContains].filter((g) => !seen.has(g.id) && seen.add(g.id));
}

/** How many results actually contain every word typed. */
const relevant = (rows: any[], t: string) => {
  const words = norm(t).split(' ').filter((w) => w.length >= 2);
  return rows.filter((g) => {
    const n = norm(String(g.name ?? ''));
    return words.every((w) => n.includes(w));
  }).length;
};

/** Search every platform via IGDB, popular first, with typo correction. Falls back to Steam store search. */
export async function searchGames(db: Db, term: string): Promise<SearchResponse> {
  const t = term.trim().slice(0, 80);
  if (t.length < 2) return { results: [] };
  if (!igdbConfigured()) {
    const hits = await steamSearch(db, t);
    return { results: hits.map((h) => ({ igdbId: null, appid: h.appid, name: h.name, cover: '', year: null, platforms: ['PC'] })) };
  }
  return cached(db, `igdbsearch4:${t.toLowerCase()}`, 6 * HOUR, async () => {
    let rows = await igdbSearchRaw(db, t);
    let correctedTo: string | undefined;
    if (relevant(rows, t) < 3) {
      const fixed = correctTerm(t, await spellingVocab(db));
      if (fixed && fixed !== norm(t)) {
        const rows2 = await igdbSearchRaw(db, fixed);
        if (relevant(rows2, fixed) > relevant(rows, t)) {
          rows = rows2;
          correctedTo = fixed;
        }
      }
    }
    return { results: rankSearch(rows.filter(isMainGame), correctedTo ?? t).slice(0, 24).map(toResult), ...(correctedTo ? { correctedTo } : {}) };
  });
}

/**
 * The ~2000 most-rated games, compact, for instant matches in the browser while the real search runs.
 * Rebuilt from IGDB by itself once a week (the cache expiring is the schedule). Rows: [igdbId, appid, name,
 * cover image id, year, platforms joined by ·].
 */
export type IndexRow = [number, number | null, string, string, number | null, string];
export async function searchIndex(db: Db): Promise<IndexRow[]> {
  if (!igdbConfigured()) return [];
  return cached(db, 'igdb:index1', 7 * 24 * HOUR, async () => {
    const pages = await mapLimit([0, 500, 1000, 1500], 2, (offset) =>
      igdb(db, 'games', `fields ${GAME_FIELDS}; where total_rating_count > 30 & ${FILTER}; sort total_rating_count desc; limit 500; offset ${offset};`),
    );
    const rows = pages.flat().filter(isMainGame).map((g): IndexRow => {
      const r = toResult(g);
      return [r.igdbId!, r.appid, r.name, String(g.cover?.image_id ?? ''), r.year, r.platforms.slice(0, 4).join('·')];
    });
    if (rows.length < 500) throw new Error('igdb index came back short'); // keep the old copy rather than cache a gap
    return rows;
  });
}

// ---------------------------------------------------------------- spelling correction

/** Words from the ~5000 most-rated games, weighted by how popular the games using them are. Cached a week. */
async function spellingVocab(db: Db): Promise<Record<string, number>> {
  return cached(db, 'igdb:vocab', 7 * 24 * HOUR, async () => {
    const pages = await mapLimit([0, 500, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500], 3, (offset) =>
      igdb(db, 'games', `fields name,total_rating_count; where total_rating_count > 5 & ${FILTER}; sort total_rating_count desc; limit 500; offset ${offset};`).catch(() => []),
    );
    return buildVocab(pages.flat().map((g: any) => ({ name: String(g.name ?? ''), count: Number(g.total_rating_count ?? 0) })));
  });
}

export function buildVocab(games: { name: string; count: number }[]): Record<string, number> {
  const v: Record<string, number> = {};
  for (const g of games) {
    const w = Math.log10(2 + g.count);
    for (const tok of norm(g.name).split(' ')) if (tok.length >= 3 && !/^\d+$/.test(tok)) v[tok] = (v[tok] ?? 0) + w;
  }
  return v;
}

/** Optimal-string-alignment distance (Levenshtein + adjacent swaps), stopping early past `max`. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    let rowMin = Infinity;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      rowMin = Math.min(rowMin, d[i][j]);
    }
    if (rowMin > max) return max + 1;
  }
  return d[a.length][b.length];
}

/** Fix each misspelled word to the closest popular game-name word ("witchr" -> "witcher", "eldn ring" -> "elden ring"). */
export function correctTerm(term: string, vocab: Record<string, number>): string {
  const words = norm(term).split(' ').filter(Boolean);
  const entries = Object.entries(vocab);
  return words
    .map((w) => {
      if (w.length < 3 || /^\d+$/.test(w) || vocab[w]) return w;
      const max = w.length <= 4 ? 1 : 2;
      let best: { tok: string; dist: number; weight: number } | null = null;
      for (const [tok, weight] of entries) {
        const dist = editDistance(w, tok, max);
        if (dist > max) continue;
        if (!best || dist < best.dist || (dist === best.dist && weight > best.weight)) best = { tok, dist, weight };
      }
      return best?.tok ?? w;
    })
    .join(' ');
}

// IGDB game types: 0 main game, 4 standalone expansion, 8 remake, 9 remaster, 10 expanded game.
// Everything else (DLC, mods, bundles, episodes, packs, updates…) ranks lower.
const MAIN_TYPES = new Set([0, 4, 8, 9, 10]);
// 11 = port: keep in results (e.g. a PC port) but rank like a main game
const KEEP_TYPES = new Set([0, 4, 8, 9, 10, 11]);
/** Search shows whole games only. DLC, expansions, bundles, mods, episodes and packs live on the game's own page. */
export const isMainGame = (g: any) => {
  const type = g?.game_type?.id ?? g?.game_type ?? g?.category;
  return type === undefined || type === null || KEEP_TYPES.has(Number(type));
};
const norm = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Popular games first: rating count (how many people rated it) plus hype, with a nudge for exact / prefix name matches. */
export function rankSearch(rows: any[], term: string): any[] {
  const q = norm(term);
  const score = (g: any) => {
    const name = norm(String(g.name ?? ''));
    const popularity = Math.log10(1 + Number(g.total_rating_count ?? 0) + Number(g.hypes ?? 0)); // 0 … ~4
    const type = g.game_type?.id ?? g.game_type ?? g.category ?? 0;
    let s = popularity * 10;
    if (name === q) s += 15;
    else if (name.startsWith(q + ' ') || name.startsWith(q)) s += 6;
    if (!MAIN_TYPES.has(Number(type)) && Number(type) !== 11) s -= 12;
    return s;
  };
  return rows.map((g, i) => ({ g, s: score(g), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.g);
}

export interface IgdbGame extends SearchResult {
  summary: string;
  genres: string[];
  developers: string[];
  websites: { url: string; type: number | null }[];
}

/** One game's details by IGDB id. */
export async function igdbGame(db: Db, id: number): Promise<IgdbGame> {
  if (!igdbConfigured()) throw new Error('Game search is not set up yet (IGDB keys missing).');
  return cached(db, `igdbgame:${id}`, 24 * HOUR, async () => {
    const [g] = await igdb(
      db,
      'games',
      `fields ${GAME_FIELDS},summary,genres.name,involved_companies.developer,involved_companies.company.name,websites.url,websites.type,websites.category; where id = ${id};`,
    );
    if (!g) throw new Error('Game not found.');
    return {
      ...toResult(g),
      summary: String(g.summary ?? ''),
      genres: ((g.genres ?? []) as any[]).map((x) => String(x.name)),
      developers: ((g.involved_companies ?? []) as any[]).filter((c) => c.developer).map((c) => String(c.company?.name ?? '')).filter(Boolean),
      websites: ((g.websites ?? []) as any[]).map((w) => ({ url: String(w.url), type: Number(w.type ?? w.category ?? 0) || null })),
    };
  });
}

// ---------------------------------------------------------------- Steam charts

export interface ChartEntry {
  rank: number;
  appid: number;
  name: string;
  peak: number;
  /** in the game right now (Popular only; null if Steam didn't say) */
  current?: number | null;
  lastWeekRank: number | null; // null = new on the chart this week
  change: number | null; // positive = climbed
  /** software, a mod or a tool (Wallpaper Engine) */
  software?: boolean;
  /** cover art URL (Steam's hashed path), when known */
  cover?: string;
}

async function appNames(db: Db, appids: number[]): Promise<Record<number, string>> {
  const out: Record<number, string> = {};
  // Store browse API: names for many apps in one call
  for (let i = 0; i < appids.length; i += 50) {
    const chunk = appids.slice(i, i + 50);
    try {
      const input = {
        ids: chunk.map((appid) => ({ appid })),
        context: { language: 'english', country_code: 'US' },
        data_request: { include_basic_info: false },
      };
      const { status, body } = await getJson(api('IStoreBrowseService/GetItems/v1/', { input_json: JSON.stringify(input) }, true));
      if (status === 200) for (const it of body?.response?.store_items ?? []) if (it?.appid && it?.name) out[Number(it.appid)] = String(it.name);
    } catch {
      /* fall through to per-app lookup */
    }
  }
  // anything still missing: cached appdetails (slow path, rarely needed)
  const missing = appids.filter((a) => !out[a]);
  await mapLimit(missing, 4, async (appid) => {
    const d = await cached(db, `appname:${appid}`, 7 * 24 * HOUR, async () => {
      const { body } = await getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&filters=basic`);
      return { name: String(body?.[appid]?.data?.name ?? '') };
    }).catch(() => ({ name: '' }));
    if (d.name) out[appid] = d.name;
  });
  return out;
}

/** Steam's weekly most-played chart (top 100), with names. Cached 1 h. */
export async function steamChart(db: Db): Promise<ChartEntry[]> {
  return cached(db, 'chart:mostplayed4', HOUR, async () => {
    const { status, body } = await getJson(api('ISteamChartsService/GetMostPlayedGames/v1/', {}, true));
    if (status !== 200) throw new Error(`charts ${status}`);
    const ranks = ((body?.response?.ranks ?? []) as any[]).map((r) => {
      const rank = Number(r.rank);
      const lw = Number(r.last_week_rank ?? -1);
      return {
        rank,
        appid: Number(r.appid),
        peak: Number(r.peak_in_game ?? 0),
        lastWeekRank: lw > 0 ? lw : null,
        change: lw > 0 ? lw - rank : null,
      };
    });
    // the chart counts software too (Wallpaper Engine): marked, and hidden on the site unless asked for
    const sw = await nonGames(ranks.map((r) => r.appid));
    // with each game's cover at Steam's hashed path, so 100 posters don't each ask for it
    const [names, art] = await Promise.all([appNames(db, ranks.map((r) => r.appid)), steamArts(db, ranks.map((r) => r.appid)).catch(() => ({} as Record<number, { cover: string | null }>))]);
    return ranks.map((r) => ({ ...r, name: names[r.appid] ?? '', ...(art[r.appid]?.cover && { cover: art[r.appid].cover! }), ...(sw.has(r.appid) && { software: true }) }));
  });
}

/** Popular = the chart as-is (most played this week), with how many are playing each right now (one cached blob, 15 min). */
export async function popular(db: Db): Promise<ChartEntry[]> {
  const chart = (await steamChart(db)).sort((a, b) => a.rank - b.rank);
  const now = await cached(db, 'chart:current', 15 * MIN, async () =>
    Object.fromEntries(await mapLimit(chart, 8, async (e) => [e.appid, await currentPlayers(e.appid).catch(() => null)] as const))).catch(() => ({} as Record<number, number | null>));
  return chart.map((e) => ({ ...e, current: (now as Record<number, number | null>)[e.appid] ?? null }));
}

/** Trending = new on the chart, or climbed since last week; biggest movers first. */
export function trendingFrom(chart: ChartEntry[]): ChartEntry[] {
  const score = (e: ChartEntry) => (e.change === null ? 101 - e.rank : e.change);
  return chart.filter((e) => e.change === null || e.change > 0).sort((a, b) => score(b) - score(a) || a.rank - b.rank);
}
export async function trending(db: Db): Promise<ChartEntry[]> {
  return trendingFrom(await steamChart(db));
}

export interface UpcomingGame { igdbId: number; appid: number | null; name: string; cover: string; releaseAt: number; platforms: string[]; hypes: number }

/** The most anticipated games coming out in the next six months (by IGDB "hypes"), cached 12 h. */
export async function upcoming(db: Db): Promise<UpcomingGame[]> {
  return cached(db, 'igdb:upcoming', 12 * HOUR, async () => {
    const now = Math.floor(Date.now() / 1000);
    const rows = await igdbQuery(db, 'games',
      `fields name,cover.image_id,first_release_date,platforms.abbreviation,hypes,external_games.uid,external_games.category,external_games.external_game_source,game_type,category;` +
      ` where first_release_date > ${now} & first_release_date < ${now + 183 * 86400} & hypes > 3 & cover != null;` +
      ` sort hypes desc; limit 40;`);
    return rows
      .filter((g) => isMainGame(g))
      .slice(0, 16)
      .map((g) => ({
        igdbId: Number(g.id), appid: steamAppidOf(g), name: String(g.name ?? ''), cover: igdbCover(g.cover?.image_id),
        releaseAt: Number(g.first_release_date) * 1000, platforms: ((g.platforms ?? []) as any[]).map((p) => String(p.abbreviation ?? '')).filter(Boolean),
        hypes: Number(g.hypes ?? 0),
      }))
      .sort((a, b) => a.releaseAt - b.releaseAt);
  });
}
