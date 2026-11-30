// Run: deno test tests/deno/ — moderation permissions
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { canModerate, modEdit, setRole } from '../../supabase/functions/steam/mod.ts';
import { HttpError } from '../../supabase/functions/steam/logic.ts';

Deno.test('who can moderate whom', () => {
  assertEquals(canModerate('owner', 'user', false), true);
  assertEquals(canModerate('owner', 'mod', false), true);
  assertEquals(canModerate('mod', 'user', false), true);
  assertEquals(canModerate('mod', 'mod', false), false);
  assertEquals(canModerate('mod', 'owner', false), false);
  assertEquals(canModerate('user', 'user', false), false);
  assertEquals(canModerate('owner', 'owner', true), false); // not yourself
});

/** profiles + a log, enough for the mod functions */
function fakeDb(profiles: any[]) {
  const logged: any[] = [];
  const from = (t: string) => {
    const f: [string, unknown][] = [];
    const match = (r: any) => f.every(([c, v]) => r[c] === v);
    const q: any = {
      select: () => q,
      eq: (c: string, v: unknown) => (f.push([c, v]), q),
      in: () => q,
      maybeSingle: async () => ({ data: profiles.find(match) ?? null }),
      update: (patch: any) => ({ eq: async (c: string, v: unknown) => (profiles.filter((r) => r[c] === v).forEach((r) => Object.assign(r, patch)), { error: null }) }),
      insert: async (row: any) => (t === 'mod_log' && logged.push(row), { error: null }),
      delete: () => q,
      then: (res: any) => res({ error: null }),
    };
    return q;
  };
  return { db: { from } as any, logged, profiles };
}

Deno.test('mods tidy up users, are logged, and can’t touch the owner', async () => {
  const { db, logged, profiles } = fakeDb([
    { id: 'own', steamid: '76561190000000001', handle: 'yum', role: 'owner' },
    { id: 'm', steamid: '76561190000000002', handle: 'mod1', role: 'mod' },
    { id: 'u', steamid: '76561190000000003', handle: 'rude-name', role: 'user', bio: 'x' },
  ]);
  await modEdit(db, 'm', 'rude-name', 'reset-handle', {});
  assertEquals(profiles[2].handle, null);
  await modEdit(db, 'own', '76561190000000003', 'set-bio', { bio: '  cleaned  ' });
  assertEquals(profiles[2].bio, 'cleaned');
  assertEquals(logged.map((l) => [l.actor, l.target, l.action]), [['m', 'u', 'reset-handle'], ['own', 'u', 'set-bio']]);
  await assertRejects(() => modEdit(db, 'm', 'yum', 'hide', {}), HttpError, 'can’t moderate');
  await assertRejects(() => modEdit(db, 'u', 'mod1', 'hide', {}), HttpError, 'Moderators only');
  await assertRejects(() => modEdit(db, 'own', 'mod1', 'nuke', {}), HttpError, 'unknown action');
});

Deno.test('only the owner changes roles, and never their own', async () => {
  const { db, profiles } = fakeDb([
    { id: 'own', steamid: '76561190000000001', handle: 'yum', role: 'owner' },
    { id: 'm', steamid: '76561190000000002', handle: 'mod1', role: 'mod' },
    { id: 'u', steamid: '76561190000000003', handle: 'newbie', role: 'user' },
  ]);
  await setRole(db, 'own', 'newbie', 'mod');
  assertEquals(profiles[2].role, 'mod');
  await assertRejects(() => setRole(db, 'm', 'newbie', 'user'), HttpError, 'Only the owner');
  await assertRejects(() => setRole(db, 'own', 'yum', 'user'), HttpError, 'owner’s role');
  await assertRejects(() => setRole(db, 'own', 'newbie', 'owner'), HttpError, 'bad role');
});
