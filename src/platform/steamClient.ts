import { supabase } from '../lib/supabase';
import { createMemo, lastSeen, MIN } from '../lib/memo';
import type { IndexRow } from '../lib/quickSearch';

/** Calls the `steam` Edge Function. All Steam traffic goes through it (key + caching live there). */
/**
 * One server action. Actions asked for within the same few milliseconds (everything a page needs as it opens) go
 * to the server as one "batch" call: one function run instead of ten. Each still resolves or fails on its own.
 */
export function callSteam<T>(action: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!supabase) return Promise.reject(new Error('Backend not configured.'));
  return new Promise<T>((resolve, reject) => {
    queue.push({ body: { action, ...args }, resolve: resolve as (v: unknown) => void, reject });
    if (queue.length >= MAX_BATCH) flush();
    else if (queue.length === 1) timer = setTimeout(flush, BATCH_MS);
  });
}
const BATCH_MS = 12;
const MAX_BATCH = 25; // the server's limit too
let queue: { body: Record<string, unknown>; resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
function flush() {
  clearTimeout(timer);
  const calls = queue;
  queue = [];
  if (!calls.length) return;
  if (calls.length === 1) return void invoke(calls[0].body).then(calls[0].resolve, calls[0].reject);
  invoke<{ status: number; body: any }[]>({ action: 'batch', calls: calls.map((c) => c.body) }).then(
    (out) => calls.forEach((c, i) => {
      const r = out?.[i];
      if (r && r.status < 400) c.resolve(r.body);
      else c.reject(new Error(r?.body?.error ?? 'Something went wrong talking to Steam.'));
    }),
    (e) => calls.forEach((c) => c.reject(e)),
  );
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke('steam', { body });
  if (error) {
    let msg = 'Something went wrong talking to Steam.';
    try {
      msg = (await error.context.json()).error ?? msg;
    } catch {
      /* keep generic */
    }
    throw new Error(msg);
  }
  return data as T;
}

export interface SteamGame {
  appid: number;
  name: string;
  type: string;
  shortDescription: string;
  headerImage: string;
  background: string;
  developers: string[];
  releaseDate: string;
  achievementsTotal: number;
  isFree: boolean;
  players: number | null;
}

export interface SteamNewsItem {
  id: string;
  title: string;
  url: string;
  date: number;
  author?: string;
  contents: string;
  feed: string;
  tags: string[];
}

export interface MyAchievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  hidden: boolean;
  achieved: boolean;
  unlockedAt?: number;
  globalPercent?: number;
}

export interface MyGameStats {
  profileVisible: boolean;
  owned: boolean;
  /** played through Steam Families (not in your own library) */
  familyOrBorrowed: boolean;
  playtimeMinutes: number;
  playtimeKnown: boolean;
  /** owned = your library, recent = Steam's 2-week list, remembered = last number we saved */
  playtimeSource?: 'owned' | 'recent' | 'remembered' | 'none';
  playtimeSeenAt?: string;
  achievementsState: 'ok' | 'private' | 'nostats' | 'unavailable';
  diagnostics?: Record<string, unknown>;
  achievementsTotal: number;
  achievementsEarned: number;
  achievements: MyAchievement[];
}

/** A search result from any platform. `appid` is set when the game is on Steam. */
export interface SearchHit {
  igdbId: number | null;
  appid: number | null;
  name: string;
  cover: string;
  year: number | null;
  platforms: string[];
}
export interface IgdbGame extends SearchHit {
  summary: string;
  genres: string[];
  developers: string[];
  websites: { url: string; type: number | null }[];
}
export interface ChartEntry {
  rank: number;
  appid: number;
  name: string;
  peak: number;
  lastWeekRank: number | null;
  change: number | null;
  software?: boolean;
  cover?: string;
}

// in-memory cache so switching pages doesn't refetch; entries expire so a long session sees fresh data
const memo = createMemo();
/** how long each kind of data is reused: your own progress changes while you play, game facts barely do */
const LIVE = 2 * MIN;
const DAILY = 15 * MIN;
const STATIC = 6 * 60 * MIN;
const once = <T>(key: string, ttl: number, f: () => Promise<T>) => memo.once(key, ttl, f);

export interface FavoriteGame { platform: 'steam' | 'igdb'; id: string; name: string; cover: string }
type PlatKey = 'steam' | 'psn' | 'xbox';
/** A favourite's playtime and achievements on each platform it's been played on (public pages). */
export interface FavStats {
  minutes: Partial<Record<PlatKey, number>>;
  ach: Partial<Record<PlatKey, { earned: number; total: number }>>;
  /** typed in by the player: shown with an "added by hand" mark */
  self?: { minutes: number | null; pct: number | null; got: number | null; total: number | null };
}
export type { GamingStats } from '../../supabase/functions/_shared/gamingStats';
import type { GamingStats } from '../../supabase/functions/_shared/gamingStats';
export interface ShowcaseAch { appid: number; game: string; apiname: string; name: string; icon: string; percent: number | null }
export interface PublicProfile extends Person {
  handle: string | null;
  role: 'user' | 'mod' | 'owner';
  /** only ever true for moderators looking at a page the public can't see */
  hidden: boolean;
  modHidden: boolean;
  bio: string;
  bioTitle?: string | null;
  emojis?: { n: string; d: string }[];
  favorites: (FavoriteGame & { stats?: FavStats })[];
  /** Steam + PlayStation + Xbox together (missing from older servers) */
  combined?: GamingStats;
  showcaseMode: 'rarest' | 'showcase';
  showcase: ShowcaseAch[];
  /** the page's showcases in order (null: the default layout) */
  layout: string[] | null;
  badges: string[];
  /** names + descriptions of the secret badges among `badges` (only sent for earned ones) */
  secretBadges?: { id: string; name: string; how: string; icon: string }[];
  consoleRecent: { platform: 'psn' | 'xbox'; name: string; image: string; device: string; lastPlayed: string; minutes: number | null }[];
  theme: string;
  profileUrl: string;
  stats: ProfileStats | null;
  /** lastPlayed: ISO time, '' when unknown (and from older servers) */
  recent: { appid: number; name: string; minutes2Weeks: number; lastPlayed?: string }[];
  consoles: { platform: 'psn' | 'xbox'; handle: string; verified: boolean }[];
}
export const getPublicProfile = (id: string) => callSteam<PublicProfile>('public-profile', { id });
export interface UpcomingGame { igdbId: number; appid: number | null; name: string; cover: string; releaseAt: number; platforms: string[]; hypes: number }
export const getUpcoming = () => once('upcoming', DAILY, () => callSteam<UpcomingGame[]>('upcoming'));
/** Stats typed in by hand for a game added to "Games played" (unverified). Achievements: a fraction or a %, not both. */
export interface SelfStats { minutes: number | null; got: number | null; total: number | null; pct: number | null; device: string | null; beaten: boolean }
export interface ShelfGame { platform: 'steam' | 'igdb' | 'psn' | 'xbox'; id: string; name: string; cover: string; minutes: number | null; source: 'auto' | 'manual'; releaseAt?: number | null; self?: SelfStats; hashedArt?: boolean; software?: boolean }
export interface Shelf { played: ShelfGame[]; quest: ShelfGame[]; hiddenCount: number }
export const getShelf = (id?: string) => callSteam<Shelf>('shelf', id ? { id } : {});
export const modEdit = (id: string, op: string, extra: Record<string, unknown> = {}) => callSteam<{ ok: boolean }>('mod-edit', { id, op, ...extra });
export const modRole = (id: string, role: 'mod' | 'user') => callSteam<{ ok: boolean }>('mod-role', { id, role });
export const checkHandle = (handle: string) => callSteam<{ ok: boolean; reason?: string }>('handle-check', { handle });
export interface ProfilePatch { handle?: string | null; bio?: string; bio_title?: string | null; emojis?: { n: string; d: string }[]; favorites?: FavoriteGame[]; showcase_mode?: 'rarest' | 'showcase'; showcase?: { appid: number; apiname: string }[]; layout?: string[] | null }
export const saveProfile = (patch: ProfilePatch) => callSteam<{ saved: boolean }>('save-profile', { ...patch });

/** Steam pictures at the newer hashed paths, for games whose plain cover/hero URL 404s. */
export interface SteamArtUrls { cover: string | null; hero: string | null; header: string | null; capsule: string | null }
/**
 * Art at Steam's hashed paths. Posters ask one by one as their plain picture fails; the asks of the same moment go
 * to the server together (one "arts" call for a whole row or grid, not one per poster).
 */
export const getSteamArt = (appid: number) => once(`art:${appid}`, STATIC, () => new Promise<SteamArtUrls | null>((resolve, reject) => {
  artQueue.set(appid, [...(artQueue.get(appid) ?? []), { resolve, reject }]);
  clearTimeout(artTimer);
  artTimer = setTimeout(flushArt, 8); // under callSteam's 12 ms: art asked with page data joins its call
}));
const artQueue = new Map<number, { resolve: (a: SteamArtUrls | null) => void; reject: (e: unknown) => void }[]>();
let artTimer: ReturnType<typeof setTimeout> | undefined;
function flushArt() {
  const all = [...artQueue];
  artQueue.clear();
  for (let i = 0; i < all.length; i += 100) { // the server takes up to 120 a call
    const batch = new Map(all.slice(i, i + 100));
    callSteam<Record<number, SteamArtUrls>>('arts', { appids: [...batch.keys()] }).then(
      (r) => batch.forEach((ws, a) => ws.forEach((w) => w.resolve(r?.[a] ?? null))),
      (e) => batch.forEach((ws) => ws.forEach((w) => w.reject(e))),
    );
  }
}

/** A transparent game logo from SteamGridDB (by Steam appid, or by name for non-Steam games). */
export const getLogo = (q: { appid?: number; name?: string }) =>
  once(`logo:${q.appid ?? q.name}`, STATIC, () => callSteam<{ url: string | null }>('logo', q.appid ? { appid: q.appid } : { name: q.name }).then((r) => r?.url ?? null));
export const getGame = (appid: number) => {
  getSteamArt(appid).catch(() => {}); // the companion's cover, in the same call
  return once(`game:${appid}`, STATIC, () => callSteam<SteamGame>('game', { appid }));
};
export const getNews = (appid: number) => once(`news:${appid}`, DAILY, () => callSteam<SteamNewsItem[]>('news', { appid }));
export const getMyStats = (appid: number, userId: string) =>
  once(`me:${userId}:${appid}`, LIVE, () => callSteam<MyGameStats>('me', { appid }));
export interface Person { steamid: string; name: string; avatar: string }
export interface SearchResponse {
  results: SearchHit[];
  /** samoilov users with public pages whose Steam name matches */
  people?: Person[];
  /** set when the server fixed a typo, e.g. "witchr" -> "witcher" */
  correctedTo?: string;
}
/** The popular-games list for instant matches (the server rebuilds it weekly by itself). */
export const getSearchIndex = () => once('search-index', 24 * 60 * MIN, () => callSteam<IndexRow[]>('search-index'));
/** A game's Fandom wiki, for games with no independent one (server picks it from Fandom's search; cached a month). */
export const getFandomWiki = (name: string) =>
  once(`fandom:${name.toLowerCase()}`, STATIC, () => callSteam<{ wiki: { id: string; name: string; host: string; base: string; api: string; article: string; main: string; exact: boolean } | null }>('fandom', { name }));
export const searchGames = (term: string) => once(`search:${term.toLowerCase()}`, STATIC, () => callSteam<SearchResponse>('search', { term }));

export interface RecentGame {
  appid: number;
  name: string;
  minutes: number;
  minutes2Weeks: number;
}
export const getRecent = (userId: string) => once(`recent:${userId}`, LIVE, () => callSteam<RecentGame[]>('recent'));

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
      avgCompletion: number | null;
      achievementsEarned: number;
      perfectGames: number;
      rarest: RareAchievement[];
      topGames: { appid: number; name: string; minutes: number }[];
      /** every played game; earned/total only for the sampled ones */
      games?: { appid: number; name: string; minutes: number; earned: number; total: number }[];
    };
export interface FriendInGame {
  steamid: string;
  name: string;
  avatar: string;
  profileUrl: string;
  appid: number;
  game: string;
}
export type FriendsNow = { state: 'private' } | { state: 'ok'; total: number; privateCount: number; online: number; inGame: FriendInGame[] };
export interface PriceInfo {
  appid: number;
  title: string;
  best: { store: string; price: number; retail: number; savings: number; url: string } | null;
  steam: { price: number; retail: number; savings: number } | null;
  lowestEver: { price: number; date: number } | null;
}

/** After self-logged stats change: the next stats read asks the server again (no Steam refresh needed). */
export const forgetProfileStats = (userId: string) => memo.drop(`profile:${userId}`);
export const getProfileStats = (userId: string, refresh = false) => {
  if (refresh) memo.drop(`profile:${userId}`);
  return once(`profile:${userId}`, DAILY, () => callSteam<ProfileStats & { combined?: GamingStats }>('profile', refresh ? { refresh: true } : {}));
};
export const getFriendsNow = (userId: string, appid?: number) =>
  once(`friends:${userId}:${appid ?? 'all'}`, LIVE, () => callSteam<FriendsNow>('friends', appid ? { appid } : {}));
export const getPrices = (appids: number[]) =>
  once(`prices:${[...appids].sort().join(',')}`, DAILY, () => callSteam<PriceInfo[]>('prices', { appids }));

export const getIgdbGame = (id: number) => once(`igdb:${id}`, STATIC, () => callSteam<IgdbGame>('igdb', { id }));
/** Signed out: four of a game's real achievements (most to least common) and how many it has. */
export const getAchievementsPreview = (appid: number) =>
  once(`achprev:${appid}`, STATIC, () => callSteam<{ total: number; sample: MyAchievement[] }>('achievements-preview', { appid }));
/** Weekly charts: last visit's copy shows at once (they change slowly), a fresh one is saved for next time. */
export const getCharts = (kind: 'popular' | 'trending') =>
  once(`charts:${kind}`, DAILY, () => {
    const fresh = callSteam<ChartEntry[]>('charts', { kind }).then((d) => (lastSeen.set(`charts:${kind}`, d), d));
    const last = lastSeen.get<ChartEntry[]>(`charts:${kind}`);
    return last?.length ? (fresh.catch(() => {}), Promise.resolve(last)) : fresh;
  });
/** Where a search hit's page lives: the full Steam page when it's on Steam, else the all-platforms page. */
/** A game we only know by name (PlayStation/Xbox): its page when search finds it exactly, else the search. */
export const nameHref = (name: string) => `/search?q=${encodeURIComponent(name)}&open`;
export const hitHref = (h: { appid: number | null; igdbId: number | null }) => (h.appid ? `/game/${h.appid}` : `/g/${h.igdbId}`);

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
    topReviews: { text: string; positive: boolean; helpful: number; hoursPlayed: number; date: number }[];
    metacritic: { score: number; url: string } | null;
    isFree: boolean;
  };
  igdb: null | { id: number; criticScore: number | null; criticCount: number; userScore: number | null; userCount: number };
  media: {
    screenshots: { thumb: string; full: string }[];
    trailers: ({ kind: 'youtube'; id: string; name: string } | { kind: 'video'; url: string; poster: string; name: string })[];
  };
  dlcs: { igdbId: number; appid: number | null; name: string; cover: string }[];
  similar: { igdbId: number; appid: number | null; name: string; cover: string }[];
}
export const getLanding = (by: { appid: number } | { igdbId: number }) => {
  // what the page asks for next (its price, its art), asked now so it rides in the same call
  if ('appid' in by) {
    getPrices([by.appid]).catch(() => {});
    getSteamArt(by.appid).catch(() => {});
  }
  return once(`landing:${'appid' in by ? by.appid : 'g' + by.igdbId}`, STATIC, () => callSteam<Landing>('landing', by));
};

export interface SiteFriend {
  steamid: string;
  publicPage?: boolean;
  name: string;
  avatar: string;
  profileUrl: string;
  inGame: { appid: number; game: string } | null;
}
export const getSiteFriends = (userId: string) =>
  once(`sitefriends:${userId}`, LIVE, () => callSteam<{ state: 'private' } | { state: 'ok'; friends: SiteFriend[] }>('site-friends'));

// ---------- feedback + staff panel ----------
export type FeedbackKind = 'bug' | 'idea' | 'other';
export const sendFeedback = (f: { kind: FeedbackKind; message: string; page: string; contact?: string; device?: string; website?: string; elapsed?: number }) =>
  callSteam<{ ok: boolean }>('feedback', f);
export const markSeen = () => callSteam<{ ok: boolean }>('seen');

export type Role = 'user' | 'mod' | 'owner';
export interface StaffPerson { steamid: string; name: string; avatar: string; handle: string | null; role: Role; lastSeen: string | null }
export interface StaffOverview {
  myRole: 'mod' | 'owner';
  counts: { total: number; new7: number; active1: number; active7: number; publicPages: number; hidden: number; psn: number; xbox: number; feedbackNew: number; feedbackAll: number };
  signups: { day: string; n: number }[];
  topPlaying: { platform: string; id: string; name: string; players: number }[];
  staff: StaffPerson[];
  announcement: { announcement: string; announcement_level: 'info' | 'warn'; announcement_link: string; updated_at: string | null };
}
export interface StaffHealth { integrations: { name: string; ok: boolean }[]; psnDaysLeft: number | null; cacheRows: number | null }
export interface StaffUser extends StaffPerson {
  joined: string;
  publicPage: boolean;
  modHidden: boolean;
  steamPublic: boolean;
  consoles: { platform: string; handle: string }[];
  playing: number;
}
export interface StaffUsers { total: number; page: number; pageSize: number; users: StaffUser[] }
export interface FeedbackItem {
  id: number; kind: FeedbackKind; message: string; page: string; contact: string; device: string;
  status: 'new' | 'seen' | 'done'; note: string; at: string; from: StaffPerson | null;
  /** a stable made-up name for the sender, e.g. "excited leopard" (same account or address → same name) */
  alias?: string;
  /** sender's IP address, only sent to the owner */
  ip?: string | null;
}
export interface LogItem { id: number; action: string; detail: Record<string, unknown>; at: string; actor: StaffPerson | null; target: StaffPerson | null }

export const staffOverview = () => callSteam<StaffOverview>('staff-overview');
export const staffHealth = () => callSteam<StaffHealth>('staff-health');
export const staffUsers = (o: { q?: string; sort?: 'new' | 'active' | 'name'; filter?: 'all' | 'staff' | 'hidden'; page?: number }) => callSteam<StaffUsers>('staff-users', o);
export const staffFeedback = (status?: 'new' | 'seen' | 'done') => callSteam<FeedbackItem[]>('staff-feedback', status ? { status } : {});
export const staffFeedbackSet = (id: number, patch: { status?: 'new' | 'seen' | 'done'; note?: string; delete?: boolean }) => callSteam<{ ok: boolean }>('staff-feedback-set', { id, ...patch });
export const staffLog = () => callSteam<LogItem[]>('staff-log');
export const announce = (a: { text: string; level: 'info' | 'warn'; link: string }) => callSteam<{ ok: boolean }>('announce', a);
