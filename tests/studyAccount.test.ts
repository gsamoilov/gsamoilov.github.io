import { expect, it } from 'vitest';
import { isSteamEmail, steamUser } from '../supabase/functions/_shared/steamUser';
import { backup, get, restore, set } from '../src/study/store';

/** Just enough of Supabase's admin client: accounts by address, and which ones have a profile. */
function fake(users: Record<string, { id: string; app_metadata: object }>, profiles: string[] = [], profileError?: string) {
  const deleted: string[] = [];
  let n = 0;
  return {
    users, deleted,
    from: () => ({ select: () => ({ eq: (_: string, id: string) => ({ maybeSingle: async () => (profileError ? { data: null, error: { message: profileError } } : { data: profiles.includes(id) ? { id } : null, error: null }) }) }) }),
    auth: { admin: {
      createUser: async ({ email, app_metadata }: any) => (users[email] ? { error: { message: 'already been registered' } } : ((users[email] = { id: `new${++n}`, app_metadata }), { error: null })),
      generateLink: async ({ email }: any) => ({ data: { user: users[email], properties: { hashed_token: `t-${users[email].id}` } }, error: null }),
      deleteUser: async (id: string) => (deleted.push(id), Object.keys(users).forEach((e) => users[e].id === id && delete users[e]), { error: null }),
    } },
  };
}
const at = '1@steam.samoilov.org';
it('steam sign-in never hands over an account someone else registered', async () => {
  expect(await steamUser(fake({}), '1')).toEqual({ id: 'new1', token: 't-new1' });
  const mine = fake({ [at]: { id: 'mine', app_metadata: { steamid: '1' } } });
  expect([await steamUser(mine, '1'), mine.deleted]).toEqual([{ id: 'mine', token: 't-mine' }, []]);
  const old = fake({ [at]: { id: 'old', app_metadata: {} } }, ['old']); // has a profile: kept
  expect([(await steamUser(old, '1')).id, old.deleted]).toEqual(['old', []]);
  const squat = fake({ [at]: { id: 'squat', app_metadata: { provider: 'email' } } });
  expect([(await steamUser(squat, '1')).id, squat.deleted]).toEqual(['new1', ['squat']]);
  const unsure = fake({ [at]: { id: 'x', app_metadata: {} } }, [], 'timeout');
  await expect(steamUser(unsure, '1')).rejects.toThrow('timeout');
  expect(unsure.deleted).toEqual([]);
});
it('tells Steam accounts from others', () => {
  expect([at, 'a@gmail.com', 'a@steam.samoilov.org.evil.com', null].map(isSteamEmail)).toEqual([true, false, false, false]);
});
it('a backup brings everything back, and other files change nothing', () => {
  set('decks', [{ id: 'd' }]);
  set('essay', 'first');
  const file = backup();
  set('decks', []);
  set('later', 1);
  expect(restore(file)).toBe(true);
  expect([get('decks', null), get('essay', ''), get('later', 0)]).toEqual([[{ id: 'd' }], 'first', 1]);
  for (const bad of ['', 'null', '{}', '[]', '{"app":"/study.","kv":[]}', '{"app":"/study.","kv":{"decks":"oops"}}']) expect(restore(bad)).toBe(false);
  expect(get('decks', null)).toEqual([{ id: 'd' }]);
});
