/** Public profile pages (samoilov.org/u/<steamid>) and finding people by Steam name. */
import type { adminClient } from '../_shared/clients.ts';
import { HttpError, recent } from './logic.ts';
import { profileStats, type ProfileStats } from './profile.ts';

type Db = ReturnType<typeof adminClient>;

export interface Person { steamid: string; name: string; avatar: string }
export interface PublicProfile extends Person {
  theme: string;
  profileUrl: string;
  stats: ProfileStats | null;
  recent: { appid: number; name: string; minutes2Weeks: number }[];
  consoles: { platform: 'psn' | 'xbox'; handle: string; verified: boolean }[];
}

/** Everything on someone's public page. Only for people who left their page public. */
export async function publicProfile(db: Db, steamid: string): Promise<PublicProfile> {
  if (!/^7656119\d{10}$/.test(steamid)) throw new HttpError(400, 'bad steamid');
  const { data: p } = await db.from('profiles').select('id, steamid, persona_name, avatar_url, profile_url, public_page, page_theme').eq('steamid', steamid).maybeSingle();
  if (!p || !p.public_page) throw new HttpError(404, 'This profile isn’t public.');
  const [stats, rec, links] = await Promise.all([
    profileStats(db, steamid).catch(() => null),
    recent(db, steamid).catch(() => []),
    db.from('linked_accounts').select('platform, handle, verified').eq('user_id', p.id),
  ]);
  return {
    steamid, name: p.persona_name, avatar: p.avatar_url, profileUrl: p.profile_url, theme: p.page_theme,
    stats,
    recent: (rec as any[]).slice(0, 6).map((g) => ({ appid: g.appid, name: g.name, minutes2Weeks: g.minutes2Weeks })),
    consoles: ((links.data ?? []) as any[]).map((l) => ({ platform: l.platform, handle: l.handle, verified: l.verified !== false })),
  };
}

/** Escape LIKE wildcards so a search for "100%" means the text "100%". Exported for tests. */
export const likeEscape = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** People with public pages whose Steam name contains the term. */
export async function searchPeople(db: Db, term: string): Promise<Person[]> {
  const t = term.trim().slice(0, 40);
  if (t.length < 2) return [];
  const { data } = await db.from('profiles').select('steamid, persona_name, avatar_url').eq('public_page', true).ilike('persona_name', `%${likeEscape(t)}%`).limit(6);
  return ((data ?? []) as any[]).map((r) => ({ steamid: r.steamid, name: r.persona_name, avatar: r.avatar_url }));
}
