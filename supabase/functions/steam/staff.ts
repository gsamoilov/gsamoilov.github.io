/**
 * Feedback (anyone can send) and the staff panel at samoilov.org/staff (owner + moderators).
 * The owner is always the account with OWNER_STEAMID; the owner makes other people moderators, which gives them
 * the panel. Changing roles and the site announcement are owner-only; everything else is open to all staff.
 */
import type { adminClient } from '../_shared/clients.ts';
import { HttpError } from './logic.ts';
import { roleOf, type Role } from './mod.ts';
import { psnDaysLeft } from './psn.ts';
import { SECRET_IDS, secretInfo } from './secretBadges.ts';

type Db = ReturnType<typeof adminClient>;
const DAY = 86400e3;

export const isStaff = (r: Role) => r === 'mod' || r === 'owner';

async function requireStaff(db: Db, uid: string): Promise<Role> {
  const role = await roleOf(db, uid);
  if (!isStaff(role)) throw new HttpError(403, 'Staff only.');
  return role;
}

// ---------- feedback ----------

export const FEEDBACK_KINDS = ['bug', 'idea', 'other'] as const;
/**
 * Flood guard (the free Supabase plan caps the database and Edge Function calls): at most FEEDBACK_LIMIT messages
 * per FEEDBACK_WINDOW_MIN minutes, counted per account AND per IP address, so signing out, opening a private window
 * or a new browser doesn't reset it.
 */
export const FEEDBACK_LIMIT = 15;
export const FEEDBACK_WINDOW_MIN = 30;
/** A person needs a moment to type; forms sent faster than this were filled by a script. */
export const MIN_FILL_MS = 2500;
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n);

/** Validates a feedback form. Exported for tests. */
export function cleanFeedback(body: any) {
  const message = clip(body?.message, 2000);
  if (message.length < 3) throw new HttpError(400, 'Write a few words first.');
  const kind = (FEEDBACK_KINDS as readonly string[]).includes(body?.kind) ? body.kind : 'other';
  let page = clip(body?.page, 300);
  if (!page.startsWith('/')) page = '';
  return { kind, message, page, contact: clip(body?.contact, 200), device: clip(body?.device, 200) };
}

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const clientIp = (req: Request) =>
  (req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0] ?? req.headers.get('x-real-ip') ?? '').trim();

export async function sendFeedback(db: Db, req: Request, uid: string | null, body: any) {
  const fb = cleanFeedback(body);
  // Bot checks. The form has a hidden "website" field that people never see: if it's filled, a script sent this.
  // Say "thanks" anyway so the script doesn't learn it was caught, and drop it.
  if (clip(body?.website, 200)) return { ok: true };
  const elapsed = Number(body?.elapsed);
  if (!Number.isFinite(elapsed)) throw new HttpError(400, 'Refresh the page and try again.');
  if (elapsed < MIN_FILL_MS) throw new HttpError(400, 'That was quick! Give it a second and send again.');

  const ip = clientIp(req).slice(0, 64);
  // signed-in users are tracked per account; everyone else per (hashed) address
  const sender_hash = await sha256(uid ? `user:${uid}` : `ip:${ip || 'unknown'}`);
  const since = new Date(Date.now() - FEEDBACK_WINDOW_MIN * 60e3).toISOString();
  const recent = () => db.from('feedback').select('id', { count: 'exact', head: true }).gte('created_at', since);
  const [mine, fromIp, same] = await Promise.all([
    count(recent().eq('sender_hash', sender_hash)),
    ip ? count(recent().eq('ip', ip)) : 0,
    count(recent().eq('sender_hash', sender_hash).eq('message', fb.message)),
  ]);
  if (same > 0) return { ok: true }; // the same message again (double tap, retry): keep just one
  if (Math.max(mine, fromIp) >= FEEDBACK_LIMIT) {
    throw new HttpError(429, `That’s a lot of feedback! You can send ${FEEDBACK_LIMIT} messages every ${FEEDBACK_WINDOW_MIN} minutes, so try again a bit later.`);
  }
  const { error } = await db.from('feedback').insert({ ...fb, user_id: uid, sender_hash, ip });
  if (error) throw new HttpError(500, 'Couldn’t save your feedback. Try again.');
  return { ok: true };
}

// ---------- activity ----------

/** Remember when a signed-in user last opened the site (at most one write every 10 minutes). */
export async function markSeen(db: Db, uid: string) {
  const now = Date.now();
  const cutoff = new Date(now - 10 * 60e3).toISOString();
  await db.from('profiles').update({ last_seen_at: new Date(now).toISOString() }).eq('id', uid).or(`last_seen_at.is.null,last_seen_at.lt.${cutoff}`);
  return { ok: true };
}

// ---------- overview ----------

/** Count per day for the last `days` days (oldest first), by UTC date. Exported for tests. */
export function dayBuckets(dates: string[], now: number, days: number): { day: string; n: number }[] {
  const out: { day: string; n: number }[] = [];
  const idx = new Map<string, number>();
  for (let i = days - 1; i >= 0; i--) {
    const day = new Date(now - i * DAY).toISOString().slice(0, 10);
    idx.set(day, out.length);
    out.push({ day, n: 0 });
  }
  for (const d of dates) {
    const i = idx.get(String(d).slice(0, 10));
    if (i !== undefined) out[i].n++;
  }
  return out;
}

/** Most-marked games across everyone's Playing list. Exported for tests. */
export function topGames(rows: { platform: string; game_id: string; game_name: string }[], n: number) {
  const m = new Map<string, { platform: string; id: string; name: string; players: number }>();
  for (const r of rows) {
    const k = `${r.platform}:${r.game_id}`;
    const e = m.get(k) ?? { platform: r.platform, id: r.game_id, name: r.game_name || r.game_id, players: 0 };
    e.players++;
    if (!e.name && r.game_name) e.name = r.game_name;
    m.set(k, e);
  }
  return [...m.values()].sort((a, b) => b.players - a.players || a.name.localeCompare(b.name)).slice(0, n);
}

const count = async (q: any) => ((await q).count ?? 0) as number;

export async function staffOverview(db: Db, uid: string) {
  const role = await requireStaff(db, uid);
  const now = Date.now();
  const iso = (ms: number) => new Date(now - ms).toISOString();
  const P = () => db.from('profiles').select('id', { count: 'exact', head: true });
  const [total, new7, active1, active7, publicPages, hidden, psn, xbox, fbNew, fbAll, signups, playing, staff, settings] = await Promise.all([
    count(P()),
    count(P().gte('created_at', iso(7 * DAY))),
    count(P().gte('last_seen_at', iso(DAY))),
    count(P().gte('last_seen_at', iso(7 * DAY))),
    count(P().eq('public_page', true).eq('mod_hidden', false)),
    count(P().eq('mod_hidden', true)),
    count(db.from('linked_accounts').select('user_id', { count: 'exact', head: true }).eq('platform', 'psn')),
    count(db.from('linked_accounts').select('user_id', { count: 'exact', head: true }).eq('platform', 'xbox')),
    count(db.from('feedback').select('id', { count: 'exact', head: true }).eq('status', 'new')),
    count(db.from('feedback').select('id', { count: 'exact', head: true })),
    db.from('profiles').select('created_at').gte('created_at', iso(30 * DAY)).limit(10000),
    db.from('playing').select('platform, game_id, game_name').limit(10000),
    db.from('profiles').select('steamid, persona_name, avatar_url, handle, role, last_seen_at').in('role', ['mod', 'owner']).order('role', { ascending: false }),
    db.from('site_settings').select('announcement, announcement_level, announcement_link, updated_at').eq('id', 1).maybeSingle(),
  ]);
  return {
    myRole: role,
    counts: { total, new7, active1, active7, publicPages, hidden, psn, xbox, feedbackNew: fbNew, feedbackAll: fbAll },
    signups: dayBuckets((signups.data ?? []).map((r: any) => r.created_at), now, 30),
    topPlaying: topGames((playing.data ?? []) as any[], 8),
    staff: (staff.data ?? []).map(person),
    announcement: settings.data ?? { announcement: '', announcement_level: 'info', announcement_link: '', updated_at: null },
  };
}

/** Which integrations are set up (names only, never values) and how long the PlayStation token has left. */
export async function staffHealth(db: Db, uid: string) {
  await requireStaff(db, uid);
  const has = (k: string) => !!Deno.env.get(k);
  const { count: cacheRows } = await db.from('steam_cache').select('key', { count: 'exact', head: true });
  return {
    integrations: [
      { name: 'Steam Web API', ok: has('STEAM_API_KEY') },
      { name: 'IGDB (search, all platforms)', ok: has('IGDB_CLIENT_ID') && has('IGDB_CLIENT_SECRET') },
      { name: 'PlayStation (PSN token)', ok: has('PSN_NPSSO') },
      { name: 'Xbox (OpenXBL)', ok: has('OPENXBL_API_KEY') },
      { name: 'SteamGridDB logos', ok: has('STEAMGRIDDB_API_KEY') },
      { name: 'Daily playtime job (CRON_SECRET)', ok: has('CRON_SECRET') },
    ],
    psnDaysLeft: has('PSN_NPSSO') ? await psnDaysLeft(db) : null,
    cacheRows: cacheRows ?? null,
  };
}

// ---------- users ----------

const person = (r: any) => ({
  steamid: String(r.steamid ?? ''),
  name: String(r.persona_name ?? '') || 'Steam user',
  avatar: String(r.avatar_url ?? ''),
  handle: r.handle ?? null,
  role: (r.role ?? 'user') as Role,
  lastSeen: r.last_seen_at ?? null,
});

/** Turns a search box into a safe PostgREST `or` filter value. Exported for tests. */
export function userSearchFilter(q: string): string | null {
  const s = q.trim().slice(0, 40);
  if (!s) return null;
  if (/^7656119\d{10}$/.test(s)) return `steamid.eq.${s}`;
  const safe = s.replace(/[^\p{L}\p{N} _-]/gu, '').trim();
  if (!safe) return null;
  return `persona_name.ilike.*${safe}*,handle.ilike.*${safe.toLowerCase()}*`;
}

export const USERS_PAGE = 40;

export async function staffUsers(db: Db, uid: string, body: any) {
  await requireStaff(db, uid);
  const page = Math.max(0, Math.min(500, Number(body?.page) || 0));
  const sort = ['new', 'active', 'name'].includes(body?.sort) ? body.sort : 'new';
  let q = db.from('profiles').select('id, steamid, persona_name, avatar_url, handle, role, public_page, mod_hidden, public_profile, created_at, last_seen_at', { count: 'exact' });
  const f = userSearchFilter(String(body?.q ?? ''));
  if (f) q = q.or(f);
  if (body?.filter === 'staff') q = q.in('role', ['mod', 'owner']);
  if (body?.filter === 'hidden') q = q.eq('mod_hidden', true);
  q = sort === 'name'
    ? q.order('persona_name', { ascending: true })
    : sort === 'active'
    ? q.order('last_seen_at', { ascending: false, nullsFirst: false })
    : q.order('created_at', { ascending: false });
  const { data, count: total, error } = await q.range(page * USERS_PAGE, page * USERS_PAGE + USERS_PAGE - 1);
  if (error) throw new HttpError(500, 'Couldn’t load users.');
  const rows = data ?? [];
  const ids = rows.map((r: any) => r.id);
  const [linked, playing] = ids.length
    ? await Promise.all([
      db.from('linked_accounts').select('user_id, platform, handle').in('user_id', ids),
      db.from('playing').select('user_id').in('user_id', ids),
    ])
    : [{ data: [] }, { data: [] }];
  const consoles = new Map<string, { platform: string; handle: string }[]>();
  for (const l of (linked.data ?? []) as any[]) consoles.set(l.user_id, [...(consoles.get(l.user_id) ?? []), { platform: l.platform, handle: l.handle }]);
  const playingCount = new Map<string, number>();
  for (const p of (playing.data ?? []) as any[]) playingCount.set(p.user_id, (playingCount.get(p.user_id) ?? 0) + 1);
  return {
    total: total ?? rows.length,
    page,
    pageSize: USERS_PAGE,
    users: rows.map((r: any) => ({
      ...person(r),
      joined: r.created_at,
      publicPage: !!r.public_page,
      modHidden: !!r.mod_hidden,
      steamPublic: !!r.public_profile,
      consoles: consoles.get(r.id) ?? [],
      playing: playingCount.get(r.id) ?? 0,
    })),
  };
}

// ---------- feedback inbox ----------

// ---------- sender nicknames ----------

const ADJECTIVES = [
  'blue', 'orange', 'green', 'purple', 'golden', 'silver', 'crimson', 'pink', 'teal', 'scarlet', 'amber', 'violet',
  'excited', 'sleepy', 'grumpy', 'curious', 'brave', 'shy', 'sneaky', 'jolly', 'fuzzy', 'speedy', 'mighty', 'tiny',
  'cosmic', 'dizzy', 'fancy', 'gentle', 'happy', 'lucky', 'noisy', 'polite', 'quiet', 'rowdy', 'sassy', 'silly',
  'spicy', 'sunny', 'swift', 'wild', 'witty', 'zany', 'bouncy', 'cheerful', 'clever', 'cozy', 'daring', 'eager',
];
const ANIMALS = [
  'pigeon', 'walrus', 'leopard', 'otter', 'badger', 'penguin', 'koala', 'llama', 'falcon', 'hedgehog', 'raccoon', 'panda',
  'fox', 'owl', 'moose', 'beaver', 'squirrel', 'dolphin', 'octopus', 'axolotl', 'capybara', 'flamingo', 'gecko', 'hamster',
  'jaguar', 'kangaroo', 'lemur', 'lynx', 'meerkat', 'narwhal', 'ostrich', 'pelican', 'quokka', 'rabbit', 'salamander', 'sloth',
  'toucan', 'turtle', 'vulture', 'wombat', 'yak', 'zebra', 'alpaca', 'bison', 'crab', 'ferret', 'goose', 'heron',
];

/**
 * A stable made-up name for whoever sent a message ("excited leopard"): the same account, or the same address
 * when signed out, always gets the same name. Made from the sender hash, so it can't be turned back into an IP.
 */
export function senderAlias(hash: string): string {
  const h = String(hash || '');
  const a = parseInt(h.slice(0, 8), 16) || 0, b = parseInt(h.slice(8, 16), 16) || 0;
  return `${ADJECTIVES[a % ADJECTIVES.length]} ${ANIMALS[b % ANIMALS.length]}`;
}

export async function staffFeedback(db: Db, uid: string, body: any) {
  const role = await requireStaff(db, uid);
  const status = ['new', 'seen', 'done'].includes(body?.status) ? body.status : null;
  let q = db.from('feedback').select('id, user_id, sender_hash, kind, message, page, contact, device, ip, status, staff_note, created_at').order('created_at', { ascending: false }).limit(100);
  if (status) q = q.eq('status', status);
  const { data, error } = await q;
  if (error) throw new HttpError(500, 'Couldn’t load feedback.');
  const ids = [...new Set((data ?? []).map((f: any) => f.user_id).filter(Boolean))];
  const people = new Map<string, ReturnType<typeof person>>();
  if (ids.length) {
    const { data: ps } = await db.from('profiles').select('id, steamid, persona_name, avatar_url, handle, role, last_seen_at').in('id', ids);
    for (const p of (ps ?? []) as any[]) people.set(p.id, person(p));
  }
  return await Promise.all((data ?? []).map(async (f: any) => ({
    id: f.id,
    kind: f.kind,
    message: f.message,
    page: f.page,
    contact: f.contact,
    device: f.device,
    status: f.status,
    note: f.staff_note,
    at: f.created_at,
    from: f.user_id ? people.get(f.user_id) ?? null : null,
    // same recipe as sendFeedback, for any row saved without a hash
    alias: senderAlias(f.sender_hash || await sha256(f.user_id ? `user:${f.user_id}` : `ip:${f.ip || 'unknown'}`)),
    // the sender's IP address: owner only
    ...(role === 'owner' ? { ip: f.ip || null } : {}),
  })));
}

export async function staffFeedbackSet(db: Db, uid: string, body: any) {
  const role = await requireStaff(db, uid);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'bad id');
  if (body?.delete === true) {
    if (role !== 'owner') throw new HttpError(403, 'Only the owner can delete feedback.');
    await db.from('feedback').delete().eq('id', id);
    await db.from('mod_log').insert({ actor: uid, target: null, action: 'feedback-delete', detail: { id } });
    return { ok: true };
  }
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (['new', 'seen', 'done'].includes(body?.status)) patch.status = body.status;
  if (typeof body?.note === 'string') patch.staff_note = clip(body.note, 1000);
  await db.from('feedback').update(patch).eq('id', id);
  return { ok: true };
}

// ---------- log ----------

export async function staffLog(db: Db, uid: string) {
  await requireStaff(db, uid);
  const { data } = await db.from('mod_log').select('id, actor, target, action, detail, at').order('at', { ascending: false }).limit(80);
  const rows = (data ?? []) as any[];
  const ids = [...new Set(rows.flatMap((r) => [r.actor, r.target]).filter(Boolean))];
  const people = new Map<string, ReturnType<typeof person>>();
  if (ids.length) {
    const { data: ps } = await db.from('profiles').select('id, steamid, persona_name, avatar_url, handle, role, last_seen_at').in('id', ids);
    for (const p of (ps ?? []) as any[]) people.set(p.id, person(p));
  }
  return rows.map((r) => ({ id: r.id, action: r.action, detail: r.detail, at: r.at, actor: people.get(r.actor) ?? null, target: people.get(r.target) ?? null }));
}

// ---------- announcement ----------

/** Owner only: a short message shown at the top of every page (empty = none). */
export async function setAnnouncement(db: Db, uid: string, body: any) {
  if ((await roleOf(db, uid)) !== 'owner') throw new HttpError(403, 'Only the owner can post announcements.');
  const announcement = clip(body?.text, 280);
  const announcement_level = body?.level === 'warn' ? 'warn' : 'info';
  let announcement_link = clip(body?.link, 300);
  if (announcement_link && !/^(\/[^/]|https:\/\/)/.test(announcement_link)) throw new HttpError(400, 'Links must start with / or https://');
  if (!announcement) announcement_link = '';
  await db.from('site_settings').upsert({ id: 1, announcement, announcement_level, announcement_link, updated_at: new Date().toISOString() });
  await db.from('mod_log').insert({ actor: uid, target: null, action: 'announcement', detail: { text: announcement } });
  return { ok: true };
}

/** Staff only: what every secret badge is, so mods can peek at the ones they haven't found (never cached on the device). */
export async function staffSecretBadges(db: Db, uid: string) {
  await requireStaff(db, uid);
  return secretInfo(SECRET_IDS);
}
