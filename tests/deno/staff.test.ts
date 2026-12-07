// Run: deno test tests/deno/ — feedback + staff panel
import { assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1';
import { cleanFeedback, dayBuckets, sendFeedback, setAnnouncement, staffOverview, topGames, userSearchFilter } from '../../supabase/functions/steam/staff.ts';
import { OWNER_STEAMID, roleOf } from '../../supabase/functions/steam/mod.ts';
import { HttpError } from '../../supabase/functions/steam/logic.ts';

Deno.test('feedback is cleaned and validated', () => {
  const f = cleanFeedback({ kind: 'bug', message: '  the page\u0007 broke  ', page: '/game/570', contact: 'me@x', device: 'iPhone' });
  assertEquals(f, { kind: 'bug', message: 'the page broke', page: '/game/570', contact: 'me@x', device: 'iPhone' });
  assertEquals(cleanFeedback({ kind: 'hack', message: 'hello', page: 'https://evil' }).kind, 'other');
  assertEquals(cleanFeedback({ message: 'hello', page: 'https://evil' }).page, '');
  assertEquals(cleanFeedback({ message: 'x'.repeat(5000) }).message.length, 2000);
  assertThrows(() => cleanFeedback({ message: ' a ' }), HttpError, 'few words');
});

Deno.test('signups are bucketed per day, oldest first', () => {
  const now = Date.parse('2026-12-07T12:00:00Z');
  const b = dayBuckets(['2026-12-07T01:00:00Z', '2026-12-07T23:00:00Z', '2026-12-05T10:00:00Z', '2026-10-01T00:00:00Z'], now, 3);
  assertEquals(b, [{ day: '2026-12-05', n: 1 }, { day: '2026-12-06', n: 0 }, { day: '2026-12-07', n: 2 }]);
});

Deno.test('most-played counts players per game', () => {
  const t = topGames([
    { platform: 'steam', game_id: '570', game_name: 'Dota 2' },
    { platform: 'steam', game_id: '570', game_name: 'Dota 2' },
    { platform: 'igdb', game_id: '1', game_name: 'Zeta' },
    { platform: 'steam', game_id: '10', game_name: 'Alpha' },
  ], 2);
  assertEquals(t.map((g) => [g.name, g.players]), [['Dota 2', 2], ['Alpha', 1]]);
});

Deno.test('user search never passes filter syntax through', () => {
  assertEquals(userSearchFilter('76561199467818742'), 'steamid.eq.76561199467818742');
  assertEquals(userSearchFilter('Yum'), 'persona_name.ilike.*Yum*,handle.ilike.*yum*');
  assertEquals(userSearchFilter('a),role.eq.owner'), 'persona_name.ilike.*aroleeqowner*,handle.ilike.*aroleeqowner*');
  assertEquals(userSearchFilter('(),.*'), null);
  assertEquals(userSearchFilter('  '), null);
});

/** profiles + feedback + settings, enough for the permission checks */
function fakeDb(profiles: any[], feedbackCount = 0) {
  const inserted: any[] = [];
  const from = (t: string) => {
    const f: [string, unknown][] = [];
    const q: any = {
      select: () => q,
      eq: (c: string, v: unknown) => (f.push([c, v]), q),
      gte: () => q,
      in: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: t === 'profiles' ? profiles.find((r) => f.every(([c, v]) => r[c] === v)) ?? null : null }),
      insert: async (row: any) => (inserted.push([t, row]), { error: null }),
      upsert: async (row: any) => (inserted.push([t, row]), { error: null }),
      then: (res: any) => res({ data: [], count: t === 'feedback' ? feedbackCount : 0, error: null }),
    };
    return q;
  };
  return { db: { from } as any, inserted };
}

Deno.test('the owner account is always the owner', async () => {
  const { db } = fakeDb([{ id: 'me', steamid: OWNER_STEAMID, role: 'user' }, { id: 'x', steamid: '76561190000000009', role: 'user' }]);
  assertEquals(await roleOf(db, 'me'), 'owner');
  assertEquals(await roleOf(db, 'x'), 'user');
});

Deno.test('only staff see the panel; only the owner announces', async () => {
  const { db, inserted } = fakeDb([
    { id: 'own', steamid: OWNER_STEAMID, role: 'owner' },
    { id: 'm', steamid: '76561190000000002', role: 'mod' },
    { id: 'u', steamid: '76561190000000003', role: 'user' },
  ]);
  await assertRejects(() => staffOverview(db, 'u'), HttpError, 'Staff only');
  assertEquals((await staffOverview(db, 'm')).myRole, 'mod');
  await assertRejects(() => setAnnouncement(db, 'm', { text: 'hi' }), HttpError, 'Only the owner');
  await assertRejects(() => setAnnouncement(db, 'own', { text: 'hi', link: 'javascript:alert(1)' }), HttpError, 'Links must');
  await setAnnouncement(db, 'own', { text: 'Maintenance tonight', level: 'warn', link: '/about' });
  assertEquals(inserted[0][1].announcement, 'Maintenance tonight');
  assertEquals(inserted[0][1].announcement_level, 'warn');
});

Deno.test('feedback keeps the IP and only stops floods', async () => {
  const req = new Request('https://x', { headers: { 'x-forwarded-for': '1.2.3.4' } });
  const ok = fakeDb([], 0);
  assertEquals(await sendFeedback(ok.db, req, null, { message: 'love it' }), { ok: true });
  assertEquals(ok.inserted[0][1].user_id, null);
  assertEquals(ok.inserted[0][1].sender_hash.length, 64);
  assertEquals(ok.inserted[0][1].ip, '1.2.3.4');
  assertEquals(await sendFeedback(fakeDb([], 9).db, req, 'u', { message: 'still fine' }), { ok: true });
  const busy = fakeDb([], 10);
  await assertRejects(() => sendFeedback(busy.db, req, 'u', { message: 'again' }), HttpError, 'a lot of feedback');
});
