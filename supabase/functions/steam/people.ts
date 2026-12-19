/** Public profile pages (samoilov.org/u/<steamid>) and finding people by Steam name. */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { api, getJson, HttpError, MIN, recent } from './logic.ts';
import { combinedStats, mapLimit, profileStats, slimStats, steamAchCount, type ProfileStats, type SteamGameStat } from './profile.ts';
import type { GamingStats } from '../_shared/gamingStats.ts';
import { normName } from '../_shared/names.ts';
import { badgesFor } from './profileEdit.ts';
import { secretInfo, type SecretBadge } from './secretBadges.ts';
import { psnLibrary } from './psn.ts';
import { xboxLibrary } from './xbox.ts';
import { selfLogged, selfRatio, type SelfStats } from './shelf.ts';
import type { ConsoleLibrary } from './psn.ts';

type Db = ReturnType<typeof adminClient>;

export interface Person { steamid: string; name: string; avatar: string }
export interface PublicProfile extends Person {
  handle: string | null;
  role: 'user' | 'mod' | 'owner';
  /** only sent to moderators: the page isn't visible to the public (private, or hidden by a mod) */
  hidden: boolean;
  modHidden: boolean;
  bio: string;
  /** the heading over the bio (null: "About me") */
  bioTitle: string | null;
  /** custom bio emojis, used as :name: in the bio */
  emojis: { n: string; d: string }[];
  favorites: { platform: 'steam' | 'igdb'; id: string; name: string; cover: string; stats: FavStats }[];
  /** Steam + PlayStation + Xbox together */
  combined: GamingStats;
  showcaseMode: 'rarest' | 'showcase';
  showcase: { appid: number; game: string; apiname: string; name: string; icon: string; percent: number | null }[];
  /** the showcases on the page, in order (null: the default layout) */
  layout: string[] | null;
  badges: string[];
  /** names + descriptions of the secret badges in `badges` (the site's code doesn't contain them) */
  secretBadges: SecretBadge[];
  theme: string;
  profileUrl: string;
  stats: ProfileStats | null;
  /** lastPlayed: ISO time, '' when Steam doesn't say (a Family Library game) */
  recent: { appid: number; name: string; minutes2Weeks: number; lastPlayed: string }[];
  consoles: { platform: 'psn' | 'xbox'; handle: string; verified: boolean }[];
  /** PlayStation / Xbox games played in the last 2 weeks (from their linked accounts, if public) */
  consoleRecent: { platform: 'psn' | 'xbox'; name: string; image: string; device: string; lastPlayed: string; minutes: number | null }[];
}

const TWO_WEEKS = 14 * 86400e3;

/** Badges that come from Steam stats. Exported for tests. */
export function statBadges(stats: ProfileStats | null): string[] {
  if (!stats || stats.state !== 'ok') return [];
  const out: string[] = [];
  if (stats.perfectGames > 0) out.push('perfectionist');
  if (stats.totalMinutes >= 1000 * 60) out.push('veteran');
  return out;
}
/** Console games last played within two weeks, newest first. Exported for tests. */
export function recentFromLibrary(platform: 'psn' | 'xbox', lib: ConsoleLibrary, now = Date.now()) {
  if (lib.state !== 'ok') return [];
  return lib.games
    .filter((g) => g.lastPlayed && now - new Date(g.lastPlayed).getTime() < TWO_WEEKS)
    .map((g) => ({ platform, name: g.name, image: g.image, device: g.platform, lastPlayed: g.lastPlayed!, minutes: g.minutes }));
}

/** Everything on someone's public page. Only for people who left their page public. */
export async function publicProfile(db: Db, key: string, viewerRole: 'user' | 'mod' | 'owner' = 'user', viewer: string | null = null): Promise<PublicProfile> {
  // the page address is either a SteamID or the custom link name
  const bySteamid = /^7656119\d{10}$/.test(key);
  const handle = key.trim().toLowerCase();
  if (!bySteamid && !/^[a-z0-9_-]{3,20}$/.test(handle)) throw new HttpError(400, 'bad steamid');
  const { data: p } = await db.from('profiles')
    .select('id, steamid, persona_name, avatar_url, profile_url, public_page, page_theme, handle, bio, bio_title, emojis, favorite_games, showcase_mode, showcase, layout, role, mod_hidden')
    .eq(bySteamid ? 'steamid' : 'handle', bySteamid ? key : handle).maybeSingle();
  // moderators can still open private/hidden pages (to review or undo); everyone else gets "not public"
  const visible = !!p && p.public_page && !p.mod_hidden;
  if (!p || (!visible && viewerRole === 'user')) throw new HttpError(404, 'This profile isn’t public.');
  const steamid = String(p.steamid);
  const quiet = (p: Promise<ConsoleLibrary>) => p.catch(() => ({ state: 'unlinked' }) as ConsoleLibrary);
  // how a secret badge is earned is only shown to viewers who have it too (and staff, and the owner)
  const knowsAll = viewerRole !== 'user' || viewer === p.id;
  const [stats, rec, links, badges, psn, xbox, self, viewerBadges] = await Promise.all([
    profileStats(db, steamid).catch(() => null),
    recent(db, steamid).catch(() => []),
    db.from('linked_accounts').select('platform, handle, verified').eq('user_id', p.id),
    badgesFor(db, p.id).catch(() => [] as string[]),
    quiet(psnLibrary(db, p.id)),
    quiet(xboxLibrary(db, p.id)),
    selfLogged(db, p.id).catch(() => []),
    knowsAll || !viewer ? Promise.resolve([] as string[]) : badgesFor(db, viewer).catch(() => [] as string[]),
  ]);
  const favs = (p.favorite_games ?? []) as PublicProfile['favorites'];
  const favStats = await favoriteStats(db, steamid, favs, stats, psn, xbox, self).catch(() => favs.map(() => ({ minutes: {}, ach: {} }) as FavStats));
  const rec6 = (rec as any[]).slice(0, 6);
  const dates = await lastPlayed(db, steamid, rec6.map((g) => g.appid)).catch(() => ({} as Record<number, string>));
  return {
    steamid, name: p.persona_name, avatar: p.avatar_url, profileUrl: p.profile_url, theme: p.page_theme,
    handle: p.handle ?? null, bio: p.bio ?? '', bioTitle: p.bio_title ?? null, emojis: Array.isArray(p.emojis) ? p.emojis : [], favorites: favs.map((f, i) => ({ ...f, stats: favStats[i] })), showcaseMode: p.showcase_mode ?? 'rarest', showcase: p.showcase ?? [],
    layout: Array.isArray(p.layout) ? p.layout : null,
    badges: [...(p.role === 'owner' ? ['owner'] : p.role === 'mod' ? ['mod'] : []), ...badges, ...statBadges(stats)],
    secretBadges: secretInfo(knowsAll ? badges : badges.filter((b) => viewerBadges.includes(b))),
    role: (p.role ?? 'user') as 'user' | 'mod' | 'owner',
    hidden: !visible,
    modHidden: !!p.mod_hidden,
    stats: slimStats(stats),
    combined: combinedStats(stats, psn, xbox, self),
    recent: rec6.map((g) => ({ appid: g.appid, name: g.name, minutes2Weeks: g.minutes2Weeks, lastPlayed: dates[g.appid] ?? '' })),
    consoles: ((links.data ?? []) as any[]).map((l) => ({ platform: l.platform, handle: l.handle, verified: l.verified !== false })),
    consoleRecent: [...recentFromLibrary('psn', psn), ...recentFromLibrary('xbox', xbox)]
      .sort((a, b) => b.lastPlayed.localeCompare(a.lastPlayed)).slice(0, 6),
  };
}

type PlatKey = 'steam' | 'psn' | 'xbox';
/** A favourite's playtime and achievements on each platform it's been played on. */
export interface FavStats {
  minutes: Partial<Record<PlatKey, number>>;
  ach: Partial<Record<PlatKey, { earned: number; total: number }>>;
  /** typed in by the player (a game added by hand): shown with an "added by you" mark */
  self?: { minutes: number | null; pct: number | null; got: number | null; total: number | null };
}

/** Matches each favourite to the player's Steam / PlayStation / Xbox games (by Steam app id, else by name). */
async function favoriteStats(db: Db, steamid: string, favs: PublicProfile['favorites'], stats: ProfileStats | null, psn: ConsoleLibrary, xbox: ConsoleLibrary, self: (SelfStats & { platform: string; id: string })[] = []): Promise<FavStats[]> {
  const mine = new Map(self.map((s) => [`${s.platform}:${s.id}`, s]));
  const steam: SteamGameStat[] = stats?.state === 'ok' ? stats.games ?? [] : [];
  const byApp = new Map(steam.map((g) => [g.appid, g]));
  const byName = new Map(steam.map((g) => [normName(g.name), g]));
  const lib = (l: ConsoleLibrary) => new Map(l.state === 'ok' ? l.games.map((g) => [normName(g.name), g]) : []);
  const P = lib(psn), X = lib(xbox);
  return mapLimit(favs, 3, async (f) => {
    const k = normName(f.name);
    const sg = (f.platform === 'steam' ? byApp.get(Number(f.id)) : undefined) ?? byName.get(k);
    const r: FavStats = { minutes: {}, ach: {} };
    if (sg) {
      r.minutes.steam = sg.minutes;
      // the stats only sample the most played games: look the rest up
      const a = sg.total ? sg : sg.hasStats ? await steamAchCount(db, steamid, sg.appid).catch(() => null) : null;
      if (a?.total) r.ach.steam = { earned: a.earned, total: a.total };
    }
    for (const [key, m] of [['psn', P], ['xbox', X]] as const) {
      const g = m.get(k);
      if (!g) continue;
      if (g.minutes) r.minutes[key] = g.minutes;
      if (g.trophies?.total) r.ach[key] = { earned: g.trophies.earned, total: g.trophies.total };
    }
    // nothing from a linked library: what they typed in, if anything
    const own = mine.get(`${f.platform}:${f.id}`);
    if (own && !Object.keys(r.minutes).length && !Object.keys(r.ach).length && (own.minutes || selfRatio(own) !== null)) {
      r.self = { minutes: own.minutes, pct: own.pct, got: own.got, total: own.total };
    }
    return r;
  });
}

/** When each of these games was last played (Steam's recent list has no dates; the owned list does). */
async function lastPlayed(db: Db, steamid: string, appids: number[]): Promise<Record<number, string>> {
  if (!appids.length) return {};
  return cached(db, `lastplayed:${steamid}:${appids.join(',')}`, 10 * MIN, async () => {
    const params: Record<string, string | number> = { steamid, include_played_free_games: 1, include_free_sub: 1 };
    appids.forEach((a, i) => (params[`appids_filter[${i}]`] = a));
    const { status, body } = await getJson(api('IPlayerService/GetOwnedGames/v1/', params, true));
    if (status !== 200) return {};
    const out: Record<number, string> = {};
    for (const g of (body?.response?.games ?? []) as any[]) if (g.rtime_last_played) out[Number(g.appid)] = new Date(g.rtime_last_played * 1000).toISOString();
    return out;
  });
}

/** The user behind a public page address (SteamID or custom link), only if their page is public. */
export async function resolvePublic(db: Db, key: string): Promise<{ id: string; steamid: string }> {
  const bySteamid = /^7656119\d{10}$/.test(key);
  const handle = key.trim().toLowerCase();
  if (!bySteamid && !/^[a-z0-9_-]{3,20}$/.test(handle)) throw new HttpError(400, 'bad steamid');
  const { data } = await db.from('profiles').select('id, steamid, public_page, mod_hidden').eq(bySteamid ? 'steamid' : 'handle', bySteamid ? key : handle).maybeSingle();
  if (!data || !data.public_page || data.mod_hidden) throw new HttpError(404, 'This profile isn’t public.');
  return { id: String(data.id), steamid: String(data.steamid) };
}

/** Escape LIKE wildcards so a search for "100%" means the text "100%". Exported for tests. */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** People with public pages whose Steam name contains the term. */
export async function searchPeople(db: Db, term: string): Promise<Person[]> {
  const t = term.trim().slice(0, 40);
  if (t.length < 2) return [];
  const { data } = await db.from('profiles').select('steamid, persona_name, avatar_url').eq('public_page', true).eq('mod_hidden', false).ilike('persona_name', `%${likeEscape(t)}%`).limit(6);
  return ((data ?? []) as any[]).map((r) => ({ steamid: r.steamid, name: r.persona_name, avatar: r.avatar_url }));
}
