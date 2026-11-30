/**
 * Game landing pages: everything about a game (not your progress): description, reviews, scores,
 * screenshots, trailers, DLC, similar games, players right now. Steam games use Steam + IGDB;
 * other games use IGDB only.
 */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { game as steamGame, getJson, HOUR, HttpError } from './logic.ts';
import { igdbConfigured, igdbCover, igdbQuery } from './catalog.ts';

type Db = ReturnType<typeof adminClient>;

export interface Media {
  screenshots: { thumb: string; full: string }[];
  trailers: ({ kind: 'youtube'; id: string; name: string } | { kind: 'video'; url: string; poster: string; name: string })[];
}
export interface MiniGame {
  igdbId: number;
  appid: number | null;
  name: string;
  cover: string;
}
export interface SteamReview {
  text: string;
  positive: boolean;
  helpful: number;
  hoursPlayed: number;
  date: number;
}
export interface Landing {
  name: string;
  cover: string;
  background: string;
  summary: string;
  aboutHtml: string;
  developers: string[];
  publishers: string[];
  release: string;
  genres: string[];
  platforms: string[];
  website: string;
  steam: null | {
    appid: number;
    players: number | null;
    reviews: { desc: string; percent: number; total: number } | null;
    topReviews: SteamReview[];
    metacritic: { score: number; url: string } | null;
    isFree: boolean;
  };
  igdb: null | {
    id: number;
    criticScore: number | null;
    criticCount: number;
    userScore: number | null;
    userCount: number;
  };
  media: Media;
  dlcs: MiniGame[];
  similar: MiniGame[];
}

const IGDB_FIELDS =
  'name,summary,storyline,first_release_date,cover.image_id,platforms.abbreviation,genres.name,' +
  'involved_companies.developer,involved_companies.publisher,involved_companies.company.name,' +
  'aggregated_rating,aggregated_rating_count,rating,rating_count,videos.video_id,videos.name,screenshots.image_id,artworks.image_id,' +
  'dlcs.name,dlcs.cover.image_id,expansions.name,expansions.cover.image_id,' +
  'similar_games.name,similar_games.cover.image_id,similar_games.external_games.uid,similar_games.external_games.external_game_source,similar_games.external_games.category';

const STEAM_SOURCE = 1;
function steamUid(g: any): number | null {
  for (const e of g?.external_games ?? []) {
    const src = typeof e.external_game_source === 'object' ? e.external_game_source?.id : e.external_game_source;
    if ((src ?? e.category) === STEAM_SOURCE && /^\d+$/.test(String(e.uid ?? ''))) return Number(e.uid);
  }
  return null;
}
const mini = (g: any): MiniGame => ({ igdbId: Number(g.id), appid: steamUid(g), name: String(g.name ?? ''), cover: igdbCover(g.cover?.image_id) });

/** IGDB record for a game, by IGDB id or by Steam appid. */
async function igdbFull(db: Db, by: { id?: number; appid?: number }): Promise<any | null> {
  if (!igdbConfigured()) return null;
  const key = by.id ? `igdbfull:${by.id}` : `igdbfull:steam:${by.appid}`;
  return cached(db, key, 24 * HOUR, async () => {
    let id = by.id;
    if (!id && by.appid) {
      let ext = await igdbQuery(db, 'external_games', `fields game; where uid = "${by.appid}" & external_game_source = ${STEAM_SOURCE}; limit 1;`).catch(() => []);
      if (!ext.length) ext = await igdbQuery(db, 'external_games', `fields game; where uid = "${by.appid}" & category = ${STEAM_SOURCE}; limit 1;`).catch(() => []);
      id = ext[0]?.game ? Number(ext[0].game) : undefined;
    }
    if (!id) return { none: true };
    const [g] = await igdbQuery(db, 'games', `fields ${IGDB_FIELDS}; where id = ${id};`);
    return g ?? { none: true };
  }).then((g) => (g?.none ? null : g));
}

async function steamDetails(db: Db, appid: number) {
  return cached(db, `appdetails-full:${appid}`, 24 * HOUR, async () => {
    const { status, body } = await getJson(`https://store.steampowered.com/api/appdetails?appids=${appid}&l=english&cc=us`);
    if (status !== 200) throw new Error(`appdetails ${status}`);
    const d = body?.[appid]?.success ? body[appid].data : null;
    if (!d) return null;
    const trailers = ((d.movies ?? []) as any[])
      .map((m) => {
        const url = m.mp4?.max || m.mp4?.['480'] || m.webm?.max || m.webm?.['480'] || '';
        return url ? { kind: 'video' as const, url: String(url).replace(/^http:/, 'https:'), poster: String(m.thumbnail ?? ''), name: String(m.name ?? 'Trailer') } : null;
      })
      .filter((m): m is { kind: 'video'; url: string; poster: string; name: string } => m !== null)
      .slice(0, 4);
    return {
      name: String(d.name ?? ''),
      short: String(d.short_description ?? ''),
      about: String(d.about_the_game ?? ''),
      header: String(d.header_image ?? ''),
      background: String(d.background_raw || d.background || ''),
      developers: (d.developers ?? []) as string[],
      publishers: (d.publishers ?? []) as string[],
      release: String(d.release_date?.date ?? ''),
      genres: ((d.genres ?? []) as any[]).map((g) => String(g.description)),
      platforms: Object.entries(d.platforms ?? {}).filter(([, v]) => v).map(([k]) => (k === 'windows' ? 'PC' : k === 'mac' ? 'Mac' : 'Linux')),
      website: String(d.website ?? ''),
      metacritic: d.metacritic?.score ? { score: Number(d.metacritic.score), url: String(d.metacritic.url ?? '') } : null,
      isFree: !!d.is_free,
      screenshots: ((d.screenshots ?? []) as any[]).slice(0, 12).map((s) => ({ thumb: String(s.path_thumbnail), full: String(s.path_full) })),
      trailers,
    };
  });
}

async function steamReviews(db: Db, appid: number) {
  return cached(db, `reviews:${appid}`, 6 * HOUR, async () => {
    const u = `https://store.steampowered.com/appreviews/${appid}?json=1&language=english&filter=all&purchase_type=all&num_per_page=5&review_type=all`;
    const all = `https://store.steampowered.com/appreviews/${appid}?json=1&language=all&purchase_type=all&num_per_page=0`;
    const [{ body: top }, { body: sum }] = await Promise.all([getJson(u), getJson(all)]);
    const q = sum?.query_summary;
    const reviews = ((top?.reviews ?? []) as any[]).map((r) => ({
      text: String(r.review ?? '').slice(0, 1200),
      positive: !!r.voted_up,
      helpful: Number(r.votes_up ?? 0),
      hoursPlayed: Math.round(Number(r.author?.playtime_at_review ?? r.author?.playtime_forever ?? 0) / 60),
      date: Number(r.timestamp_created ?? 0),
    }));
    return {
      summary: q?.total_reviews ? { desc: String(q.review_score_desc ?? ''), percent: Math.round((Number(q.total_positive) / Number(q.total_reviews)) * 100), total: Number(q.total_reviews) } : null,
      top: reviews,
    };
  }).catch(() => ({ summary: null, top: [] as SteamReview[] }));
}

function fromIgdb(g: any): Pick<Landing, 'igdb' | 'dlcs' | 'similar'> & { media: Media; companies: { dev: string[]; pub: string[] } } {
  const ytTrailers = ((g?.videos ?? []) as any[]).slice(0, 4).map((v) => ({ kind: 'youtube' as const, id: String(v.video_id), name: String(v.name ?? 'Trailer') }));
  const shots = ((g?.screenshots ?? []) as any[]).slice(0, 12).map((s) => ({ thumb: igdbCover(s.image_id, 't_screenshot_med'), full: igdbCover(s.image_id, 't_1080p') }));
  const companies = (g?.involved_companies ?? []) as any[];
  return {
    igdb: g
      ? {
          id: Number(g.id),
          criticScore: g.aggregated_rating ? Math.round(g.aggregated_rating) : null,
          criticCount: Number(g.aggregated_rating_count ?? 0),
          userScore: g.rating ? Math.round(g.rating) : null,
          userCount: Number(g.rating_count ?? 0),
        }
      : null,
    media: { screenshots: shots, trailers: ytTrailers },
    dlcs: [...((g?.expansions ?? []) as any[]), ...((g?.dlcs ?? []) as any[])].map(mini).slice(0, 24),
    similar: ((g?.similar_games ?? []) as any[]).map(mini).slice(0, 10),
    companies: {
      dev: companies.filter((c) => c.developer).map((c) => String(c.company?.name ?? '')).filter(Boolean),
      pub: companies.filter((c) => c.publisher).map((c) => String(c.company?.name ?? '')).filter(Boolean),
    },
  };
}

/** Landing page data for a Steam game. */
export async function steamLanding(db: Db, appid: number): Promise<Landing> {
  const [d, base, reviews, g] = await Promise.all([
    steamDetails(db, appid),
    steamGame(db, appid).catch(() => null),
    steamReviews(db, appid),
    igdbFull(db, { appid }).catch(() => null),
  ]);
  if (!d) throw new HttpError(404, 'Not a Steam game (or not available in the store).');
  const ig = fromIgdb(g);
  return {
    name: d.name,
    cover: '',
    background: d.background,
    summary: d.short || String(g?.summary ?? ''),
    aboutHtml: d.about,
    developers: d.developers,
    publishers: d.publishers,
    release: d.release,
    genres: d.genres,
    // Steam only knows PC/Mac/Linux; IGDB adds the consoles
    platforms: [...new Set([...d.platforms, ...((g?.platforms ?? []) as any[]).map((p) => String(p.abbreviation ?? '')).filter(Boolean)])],
    website: d.website,
    steam: {
      appid,
      players: base?.players ?? null,
      reviews: reviews.summary,
      topReviews: reviews.top,
      metacritic: d.metacritic,
      isFree: d.isFree,
    },
    igdb: ig.igdb,
    // Steam's own screenshots are the best quality; trailers: YouTube (plays everywhere) first, then Steam's videos
    media: { screenshots: d.screenshots.length ? d.screenshots : ig.media.screenshots, trailers: [...ig.media.trailers, ...d.trailers].slice(0, 6) },
    dlcs: ig.dlcs,
    similar: ig.similar,
  };
}

/** Landing page data for a non-Steam game (IGDB only). */
export async function igdbLanding(db: Db, id: number): Promise<Landing> {
  const g = await igdbFull(db, { id });
  if (!g) throw new HttpError(404, 'Game not found.');
  const ig = fromIgdb(g);
  const art = g.artworks?.[0]?.image_id ?? g.screenshots?.[0]?.image_id;
  return {
    name: String(g.name ?? ''),
    cover: igdbCover(g.cover?.image_id),
    background: art ? igdbCover(art, 't_1080p') : '',
    summary: String(g.summary ?? ''),
    aboutHtml: '',
    developers: ig.companies.dev,
    publishers: ig.companies.pub,
    release: g.first_release_date ? new Date(g.first_release_date * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
    genres: ((g.genres ?? []) as any[]).map((x) => String(x.name)),
    platforms: ((g.platforms ?? []) as any[]).map((p) => String(p.abbreviation ?? '')).filter(Boolean),
    website: '',
    steam: null,
    igdb: ig.igdb,
    media: ig.media,
    dlcs: ig.dlcs,
    similar: ig.similar,
  };
}
