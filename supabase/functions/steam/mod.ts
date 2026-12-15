/**
 * Moderation. Mods and the owner can tidy up anyone's public page (reset the custom link, edit or clear the bio,
 * clear favorites/showcase/wishlist, remove badges, hide the page). Mods can't act on the owner or other mods;
 * only the owner makes or removes mods. Every action is written to mod_log.
 */
import type { adminClient } from '../_shared/clients.ts';
import { HttpError } from './logic.ts';
import { cleanBio, CLIENT_BADGES } from './profileEdit.ts';

type Db = ReturnType<typeof adminClient>;
export type Role = 'user' | 'mod' | 'owner';

/** The site owner (samoilov.org/u/yum). Always the owner, whatever the row says. */
export const OWNER_STEAMID = '76561199467818742';

export async function roleOf(db: Db, userId: string | null): Promise<Role> {
  if (!userId) return 'user';
  const { data } = await db.from('profiles').select('role, steamid').eq('id', userId).maybeSingle();
  if (data?.steamid === OWNER_STEAMID) return 'owner';
  return (data?.role as Role) ?? 'user';
}

const RANK: Record<Role, number> = { user: 0, mod: 1, owner: 2 };
/** Can `actor` moderate `target`? Mods only act on regular users; the owner on everyone but themselves. Exported for tests. */
export function canModerate(actor: Role, target: Role, self: boolean): boolean {
  if (self || actor === 'user') return false;
  return RANK[actor] > RANK[target];
}

async function targetOf(db: Db, key: string) {
  const bySteamid = /^7656119\d{10}$/.test(key);
  const handle = key.trim().toLowerCase();
  if (!bySteamid && !/^[a-z0-9_-]{3,20}$/.test(handle)) throw new HttpError(400, 'bad id');
  const { data } = await db.from('profiles').select('id, role').eq(bySteamid ? 'steamid' : 'handle', bySteamid ? key : handle).maybeSingle();
  if (!data) throw new HttpError(404, 'No such user.');
  return { id: String(data.id), role: (data.role as Role) ?? 'user' };
}

const log = (db: Db, actor: string, target: string, action: string, detail: Record<string, unknown> = {}) =>
  db.from('mod_log').insert({ actor, target, action, detail });

export const MOD_ACTIONS = ['reset-handle', 'set-bio', 'clear-favorites', 'clear-showcase', 'clear-wishlist', 'remove-badges', 'clear-emojis', 'hide', 'unhide'] as const;
export type ModAction = typeof MOD_ACTIONS[number];

export async function modEdit(db: Db, actorId: string, key: string, action: string, body: any) {
  const actor = await roleOf(db, actorId);
  if (actor === 'user') throw new HttpError(403, 'Moderators only.');
  if (!(MOD_ACTIONS as readonly string[]).includes(action)) throw new HttpError(400, 'unknown action');
  const t = await targetOf(db, key);
  if (!canModerate(actor, t.role, t.id === actorId)) throw new HttpError(403, 'You can’t moderate this account.');

  const upd = (patch: Record<string, unknown>) => db.from('profiles').update(patch).eq('id', t.id);
  let detail: Record<string, unknown> = {};
  switch (action as ModAction) {
    case 'reset-handle':
      await upd({ handle: null });
      break;
    case 'set-bio': {
      const bio = cleanBio(String(body?.bio ?? ''));
      await upd({ bio });
      detail = { bio };
      break;
    }
    case 'clear-favorites':
      await upd({ favorite_games: [] });
      break;
    case 'clear-showcase':
      await upd({ showcase: [], showcase_mode: 'rarest' });
      break;
    case 'clear-emojis':
      await upd({ emojis: null });
      break;
    case 'clear-wishlist':
      await db.from('game_shelf').delete().eq('user_id', t.id).in('list', ['quest', 'played']);
      break;
    case 'remove-badges': {
      const ids = (Array.isArray(body?.badges) ? body.badges : []).map(String).filter((b: string) => CLIENT_BADGES.has(b));
      if (ids.length) await db.from('user_badges').delete().eq('user_id', t.id).in('badge', ids);
      detail = { badges: ids };
      break;
    }
    case 'hide':
    case 'unhide':
      await upd({ mod_hidden: action === 'hide' });
      break;
  }
  await log(db, actorId, t.id, action, detail);
  return { ok: true };
}

/** Owner only: make someone a mod, or back to a regular user. */
export async function setRole(db: Db, actorId: string, key: string, role: string) {
  if ((await roleOf(db, actorId)) !== 'owner') throw new HttpError(403, 'Only the owner can change roles.');
  if (role !== 'mod' && role !== 'user') throw new HttpError(400, 'bad role');
  const t = await targetOf(db, key);
  if (t.id === actorId || t.role === 'owner') throw new HttpError(400, 'Can’t change the owner’s role.');
  await db.from('profiles').update({ role }).eq('id', t.id);
  await log(db, actorId, t.id, 'set-role', { role });
  return { ok: true };
}
