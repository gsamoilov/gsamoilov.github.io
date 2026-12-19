/**
 * Profile editor (custom link, bio, favorite games, showcased achievements) and site badges.
 * Everything a user can type is checked here, server-side; the columns can't be written from the browser.
 * Avatar and name are never editable: they come from Steam.
 */
import type { adminClient } from '../_shared/clients.ts';
import { game as steamGame, HttpError, me } from './logic.ts';
import { SECRET_IDS, secretInfo } from './secretBadges.ts';

type Db = ReturnType<typeof adminClient>;

// ---------- moderation ----------

/** Paths a handle must never shadow, plus names that would look official. */
export const RESERVED = new Set([
  'admin', 'administrator', 'mod', 'moderator', 'staff', 'support', 'help', 'official', 'samoilov', 'samoilovorg', 'root', 'system',
  'api', 'auth', 'login', 'logout', 'signin', 'signup', 'settings', 'profile', 'profiles', 'u', 'user', 'users', 'me', 'you',
  'game', 'games', 'g', 'search', 'trending', 'popular', 'playing', 'about', 'credits', 'privacy', 'terms', 'null', 'undefined',
  'steam', 'valve', 'playstation', 'psn', 'xbox', 'microsoft', 'sony', 'nintendo', 'anonymous', 'everyone', 'here',
]);

/** Matched anywhere inside a handle/bio (after undoing leetspeak): slurs and the worst words. */
const STRONG = [
  'nigger', 'nigga', 'faggot', 'fagot', 'retard', 'tranny', 'kike', 'chink', 'spic', 'wetback', 'coon', 'gook', 'raghead',
  'nazi', 'hitler', 'heilhitler', 'siegheil', 'kkk', 'rape', 'rapist', 'pedo', 'paedo', 'pedophile', 'childporn', 'cp4', 'incest',
  'cunt', 'whore', 'slut', 'porn', 'hentai', 'cum', 'jizz', 'dildo', 'blowjob', 'handjob', 'pussy', 'cock', 'penis', 'vagina',
  'killyourself', 'kys',
];
/** Matched only as whole words (they hide inside normal words: "class", "scunthorpe", "assassin"). */
const MILD = ['ass', 'arse', 'fuck', 'fucker', 'shit', 'bitch', 'dick', 'fag', 'tits', 'sex', 'nude', 'nudes', 'damn', 'bastard', 'wank', 'twat', 'prick', 'nsfw', 'onlyfans'];

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '!': 'i', '|': 'i', '3': 'e', '4': 'a', '@': 'a', '5': 's', '$': 's', '7': 't', '8': 'b', '9': 'g' };
/** Lowercase, undo leetspeak, squash repeated letters ("fuuuck" → "fuck"). Exported for tests. */
export function normalizeForFilter(s: string, squashRepeats = true): string {
  const base = s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[0-9!|@$]/g, (c) => LEET[c] ?? c);
  return squashRepeats ? base.replace(/(.)\1+/g, '$1') : base;
}

/** True if the text contains something we don't allow. Exported for tests. */
export function isOffensive(text: string): boolean {
  const n = normalizeForFilter(text);
  const joined = n.replace(/[^a-z]/g, '');
  const raw = normalizeForFilter(text, false).replace(/[^a-z]/g, '');
  const squash = (w: string) => w.replace(/(.)\1+/g, '$1');
  // words that are only letter repeats ("kkk") are matched as written, the rest also with repeats squashed
  if (STRONG.some((w) => raw.includes(w) || (squash(w).length >= 3 && joined.includes(squash(w))))) return true;
  const words = n.split(/[^a-z]+/).filter(Boolean);
  return words.some((w) => MILD.some((m) => w === squash(m) || w === squash(m) + 's'));
}

/** Why a handle can't be used, or null if it's fine (format, reserved, offensive). Exported for tests. */
export function handleProblem(raw: string): string | null {
  const h = raw.trim().toLowerCase();
  if (h.length < 3 || h.length > 20) return 'Use 3–20 characters.';
  if (!/^[a-z0-9_-]+$/.test(h)) return 'Only letters, numbers, - and _.';
  if (!/[a-z]/.test(h)) return 'Include at least one letter.';
  if (/^[-_]|[-_]$/.test(h) || /[-_]{2}/.test(h)) return 'No - or _ at the start, end, or twice in a row.';
  if (/^7656119\d{10}$/.test(h) || /^\d+$/.test(h)) return 'That looks like an ID; pick a name.';
  if (RESERVED.has(h) || RESERVED.has(h.replace(/[-_]/g, ''))) return 'That name is reserved.';
  if (isOffensive(h)) return 'That name isn’t allowed.';
  return null;
}

/** Bio: plain text, trimmed, max 600 characters, no control characters, at most 2 blank lines in a row. */
/** Custom bio emojis: up to 10, names a-z 0-9 _, each a small PNG or WebP (checked by its first bytes). */
export const EMOJI_MAX = 10;
const EMOJI_BYTES = 12_000;
export function cleanEmojis(raw: unknown): { n: string; d: string }[] {
  if (!Array.isArray(raw) || raw.length > EMOJI_MAX) throw new HttpError(400, `Up to ${EMOJI_MAX} emojis.`);
  const seen = new Set<string>();
  return raw.map((e: any) => {
    const n = String(e?.n ?? '').toLowerCase();
    if (!/^[a-z0-9_]{2,20}$/.test(n) || seen.has(n)) throw new HttpError(400, 'Emoji names: 2–20 letters, numbers or _, each different.');
    if (isOffensive(n)) throw new HttpError(400, 'That emoji name isn’t allowed here.');
    seen.add(n);
    const m = /^data:image\/(png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(e?.d ?? ''));
    if (!m) throw new HttpError(400, 'Emojis must be PNG or WebP images.');
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)); } catch { throw new HttpError(400, 'Broken emoji image.'); }
    if (bytes.length > EMOJI_BYTES) throw new HttpError(400, 'An emoji image is too big.');
    const png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const webp = String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    if (m[1] === 'png' ? !png : !webp) throw new HttpError(400, 'Emojis must be PNG or WebP images.');
    return { n, d: m[0] };
  });
}

export function cleanBio(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 600);
}

export const HANDLE_COOLDOWN_DAYS = 7;

// ---------- actions ----------

export async function handleCheck(db: Db, userId: string, raw: string) {
  const h = raw.trim().toLowerCase();
  const problem = handleProblem(h);
  if (problem) return { ok: false, reason: problem };
  const { data } = await db.from('profiles').select('id').eq('handle', h).maybeSingle();
  if (data && data.id !== userId) return { ok: false, reason: 'Someone already has that one.' };
  return { ok: true };
}

const IMG_HOSTS = /^https:\/\/(images\.igdb\.com|shared\.(akamai|fastly|cloudflare)\.steamstatic\.com|cdn\.(akamai|cloudflare)\.steamstatic\.com|steamcdn-a\.akamaihd\.net)\//;

/** The showcases a public page can have (see src/lib/profileLayout.ts for their names). */
export const SHOWCASE_IDS = ['bio', 'badges', 'favorites', 'recent', 'played', 'wishlist', 'stats', 'achievements', 'top'] as const;

/** A page layout: known showcases only, each once, in the order given. */
export function cleanLayout(list: unknown): string[] {
  if (!Array.isArray(list)) throw new HttpError(400, 'bad layout');
  const out: string[] = [];
  for (const id of list.slice(0, 30)) {
    if (typeof id === 'string' && (SHOWCASE_IDS as readonly string[]).includes(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

interface FavIn { platform?: unknown; id?: unknown; name?: unknown; cover?: unknown }
export function cleanFavorites(list: unknown): { platform: 'steam' | 'igdb'; id: string; name: string; cover: string }[] {
  if (!Array.isArray(list)) throw new HttpError(400, 'bad favorites');
  const out = [];
  const seen = new Set<string>();
  for (const f of list.slice(0, 30) as FavIn[]) {
    if (out.length >= 6) break;
    const platform = f?.platform === 'igdb' ? 'igdb' : f?.platform === 'steam' ? 'steam' : null;
    const id = String(f?.id ?? '');
    if (!platform || !/^\d{1,10}$/.test(id) || seen.has(platform + id)) continue;
    seen.add(platform + id);
    const cover = typeof f.cover === 'string' && IMG_HOSTS.test(f.cover) ? f.cover : '';
    out.push({ platform, id, name: String(f?.name ?? '').slice(0, 100), cover } as const);
  }
  return out;
}

export async function saveProfile(db: Db, userId: string, body: any) {
  const patch: Record<string, unknown> = {};
  // one read for everything: the steamid, the handle rules, and the stored showcase (so unchanged picks skip Steam)
  const { data: cur } = await db.from('profiles').select('handle, handle_changed_at, steamid, showcase').eq('id', userId).maybeSingle();
  const steamid = String(cur?.steamid ?? '');
  if (!steamid) throw new HttpError(401, 'No Steam account linked.');

  if (body.handle !== undefined) {
    const h = body.handle === null || body.handle === '' ? null : String(body.handle).trim().toLowerCase();
    if (h !== (cur?.handle ?? null)) {
      if (h) {
        const check = await handleCheck(db, userId, h);
        if (!check.ok) throw new HttpError(400, check.reason!);
      }
      // a short cooldown stops people grabbing and dropping names (the first one is free)
      if (cur?.handle && cur.handle_changed_at && Date.now() - new Date(cur.handle_changed_at).getTime() < HANDLE_COOLDOWN_DAYS * 86400e3) {
        throw new HttpError(429, `You can change your link once every ${HANDLE_COOLDOWN_DAYS} days.`);
      }
      patch.handle = h;
      patch.handle_changed_at = new Date().toISOString();
    }
  }
  if (body.bio !== undefined) {
    const bio = cleanBio(body.bio);
    if (isOffensive(bio)) throw new HttpError(400, 'Your bio has words that aren’t allowed here.');
    patch.bio = bio;
  }
  if (body.bio_title !== undefined) {
    // one short line over the bio; empty means the default ("About me")
    const t = cleanBio(String(body.bio_title ?? '')).replace(/\s+/g, ' ').slice(0, 28).trim();
    if (isOffensive(t)) throw new HttpError(400, 'Your heading has words that aren’t allowed here.');
    patch.bio_title = t || null;
  }
  if (body.emojis !== undefined) patch.emojis = cleanEmojis(body.emojis);
  if (body.favorites !== undefined) patch.favorite_games = cleanFavorites(body.favorites);
  if (body.layout !== undefined) patch.layout = body.layout === null ? null : cleanLayout(body.layout);
  if (body.showcase_mode !== undefined) {
    if (body.showcase_mode !== 'rarest' && body.showcase_mode !== 'showcase') throw new HttpError(400, 'bad mode');
    patch.showcase_mode = body.showcase_mode;
  }
  if (body.showcase !== undefined) {
    if (!Array.isArray(body.showcase)) throw new HttpError(400, 'bad showcase');
    const picks = (body.showcase as any[]).slice(0, 6).map((p) => ({ appid: Number(p?.appid), apiname: String(p?.apiname ?? '').slice(0, 120) }))
      .filter((p) => Number.isInteger(p.appid) && p.appid > 0 && p.apiname);
    // only achievements you've actually earned; we save their name/icon so the public page is fast
    // picks already saved were checked then; only new ones go to Steam, all games at once
    const key = (x: { appid: number; apiname: string }) => `${x.appid}:${x.apiname}`;
    const stored = new Map<string, any>(((cur?.showcase ?? []) as any[]).map((x) => [key(x), x]));
    const byGame = new Map<number, string[]>();
    for (const p of picks) if (!stored.has(key(p))) byGame.set(p.appid, [...(byGame.get(p.appid) ?? []), p.apiname]);
    const fresh = new Map<string, unknown>();
    await Promise.all([...byGame].map(async ([appid, names]) => {
      const [stats, info] = await Promise.all([me(db, steamid, appid) as Promise<any>, steamGame(db, appid).catch(() => null) as Promise<any>]);
      const game = String(info?.name ?? '');
      for (const n of names) {
        const a = (stats?.achievements ?? []).find((x: any) => x.id === n && x.achieved);
        if (a) fresh.set(`${appid}:${n}`, { appid, game, apiname: n, name: String(a.name), icon: String(a.icon ?? ''), percent: a.globalPercent ?? null });
      }
    }));
    patch.showcase = picks.map((p) => stored.get(key(p)) ?? fresh.get(key(p))).filter(Boolean);
  }
  if (!Object.keys(patch).length) return { saved: true };
  const { error } = await db.from('profiles').update(patch).eq('id', userId);
  if (error) {
    if (String(error.message).includes('profiles_handle_key') || error.code === '23505') throw new HttpError(409, 'Someone already has that one.');
    throw new HttpError(500, 'Couldn’t save your profile.');
  }
  return { saved: true };
}

// ---------- badges ----------

/** Badges the browser may award (fun, unverifiable events); the rest are worked out on the server. */
export const CLIENT_BADGES = new Set(['glitched', 'snack', 'nat20', 'theme-hopper', 'wiki-reader', 'explorer', 'night-owl', 'konami', 'sharpshooter', 'golden-berry', 'astral', 'realm', ...SECRET_IDS]);

export async function awardBadge(db: Db, userId: string, badge: string) {
  if (!CLIENT_BADGES.has(badge)) throw new HttpError(400, 'unknown badge');
  await db.from('user_badges').upsert({ user_id: userId, badge }, { onConflict: 'user_id,badge', ignoreDuplicates: true });
  // a secret badge's name and description are only revealed once it's earned
  const [secret] = secretInfo([badge]);
  return secret ? { ok: true, secret } : { ok: true };
}

/** Details of the secret badges this user has earned (for their own badge collection and toasts). */
export const mySecretBadges = async (db: Db, userId: string) => secretInfo(await badgesFor(db, userId));

/** Earned badges: stored ones plus ones we can check (linked both consoles, has a Playing game). */
export async function badgesFor(db: Db, userId: string): Promise<string[]> {
  const count = (table: string, extra?: [string, string]) => {
    let q = db.from(table).select('user_id', { count: 'exact', head: true }).eq('user_id', userId);
    if (extra) q = q.eq(extra[0], extra[1]);
    return q.then((r: any) => Number(r.count ?? 0), () => 0);
  };
  const [stored, links, playing, notes, watched, quests, prof] = await Promise.all([
    db.from('user_badges').select('badge').eq('user_id', userId),
    db.from('linked_accounts').select('platform').eq('user_id', userId),
    count('playing'),
    count('notes'),
    count('watchlist'),
    count('game_shelf', ['list', 'quest']),
    db.from('profiles').select('handle, bio, favorite_games').eq('id', userId).maybeSingle(),
  ]);
  const out = new Set(((stored.data ?? []) as any[]).map((b) => String(b.badge)));
  const plats = new Set(((links.data ?? []) as any[]).map((l) => l.platform));
  if (plats.has('psn') && plats.has('xbox')) out.add('all-platforms');
  if (playing) out.add('save-made');
  if (notes) out.add('note-taker');
  if (watched) out.add('deal-hunter');
  if (quests >= 5) out.add('quester');
  const p = prof.data as any;
  if (p?.handle && p?.bio) out.add('personalized');
  if ((p?.favorite_games ?? []).length >= 3) out.add('curator');
  return [...out];
}

/** Deletes the account and everything tied to it. The profile, notes, Playing list, shelves, badges, price watch
 *  and linked consoles go with the sign-in (on delete cascade); playtime snapshots and cached Steam answers for
 *  this SteamID are removed here. Feedback stays, with no name on it. */
export async function deleteAccount(db: Db, userId: string) {
  const { data: prof } = await db.from('profiles').select('steamid, role').eq('id', userId).maybeSingle();
  if (prof?.role === 'owner') throw new HttpError(400, 'The owner account can’t be deleted from here.');
  const sid = String(prof?.steamid ?? '');
  if (/^7656119\d{10}$/.test(sid)) {
    await db.from('known_playtime').delete().eq('steamid', sid);
    await db.from('steam_cache').delete().like('key', `%${sid}%`);
  }
  const { error } = await db.auth.admin.deleteUser(userId);
  if (error) throw new HttpError(500, 'Could not delete your account. Try again.');
  return { ok: true };
}
