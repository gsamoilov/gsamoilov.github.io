// Run: deno test tests/deno/ — feedback + staff panel
import { assertEquals, assertRejects, assertThrows } from 'jsr:@std/assert@1';
import { cleanFeedback, dayBuckets, sendFeedback, senderAlias, staffSecretBadges, setAnnouncement, staffOverview, topGames, userSearchFilter } from '../../supabase/functions/steam/staff.ts';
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
function fakeDb(profiles: any[], feedbackCount: number | ((filters: Record<string, unknown>) => number) = 0) {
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
      then: (res: any) => {
        const by = Object.fromEntries(f);
        const n = typeof feedbackCount === 'function' ? feedbackCount(by) : 'message' in by ? 0 : feedbackCount;
        return res({ data: [], count: t === 'feedback' ? n : 0, error: null });
      },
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

Deno.test('feedback keeps the IP and stops floods per account and per IP', async () => {
  const req = new Request('https://x', { headers: { 'x-forwarded-for': '1.2.3.4' } });
  const human = { elapsed: 8000 };
  const ok = fakeDb([], 0);
  assertEquals(await sendFeedback(ok.db, req, null, { message: 'love it', ...human }), { ok: true });
  assertEquals(ok.inserted[0][1].user_id, null);
  assertEquals(ok.inserted[0][1].sender_hash.length, 64);
  assertEquals(ok.inserted[0][1].ip, '1.2.3.4');
  assertEquals(await sendFeedback(fakeDb([], 14).db, req, 'u', { message: 'still fine', ...human }), { ok: true });
  await assertRejects(() => sendFeedback(fakeDb([], 15).db, req, 'u', { message: 'again', ...human }), HttpError, 'every 30 minutes');
  // a fresh account (or a private window) on the same IP is still counted by IP
  const sameIp = fakeDb([], (by) => ('ip' in by ? 15 : 0));
  await assertRejects(() => sendFeedback(sameIp.db, req, 'new-account', { message: 'again', ...human }), HttpError, 'every 30 minutes');
});

Deno.test('feedback bot checks', async () => {
  const req = new Request('https://x', { headers: { 'x-forwarded-for': '1.2.3.4' } });
  // the hidden field is filled: looks like it worked, nothing saved
  const trap = fakeDb([], 0);
  assertEquals(await sendFeedback(trap.db, req, null, { message: 'buy pills', website: 'spam.example', elapsed: 9000 }), { ok: true });
  assertEquals(trap.inserted.length, 0);
  // too fast, or no timing at all (a script calling the API)
  await assertRejects(() => sendFeedback(fakeDb([], 0).db, req, null, { message: 'hello there', elapsed: 400 }), HttpError, 'quick');
  await assertRejects(() => sendFeedback(fakeDb([], 0).db, req, null, { message: 'hello there' }), HttpError, 'Refresh');
  // the same message twice is kept once
  const dup = fakeDb([], (by) => ('message' in by ? 1 : 0));
  assertEquals(await sendFeedback(dup.db, req, null, { message: 'hello there', elapsed: 5000 }), { ok: true });
  assertEquals(dup.inserted.length, 0);
});

Deno.test('senderAlias: same sender, same nickname; different senders, different nicknames', () => {
  const a = 'a3f19c07' + '5be2d4419f'.padEnd(56, '0'), b = '0c77e2d1' + '44aa98e1b0'.padEnd(56, '7');
  assertEquals(senderAlias(a), senderAlias(a));
  assertEquals(senderAlias(a).split(' ').length, 2);
  assertEquals(senderAlias(a) === senderAlias(b), false);
  // never throws on junk
  assertEquals(typeof senderAlias(''), 'string');
});

Deno.test('staffSecretBadges: staff get every secret badge, everyone else is refused', async () => {
  const { db } = fakeDb([{ id: 'mod', steamid: '76561190000000001', role: 'mod' }, { id: 'pleb', steamid: '76561190000000002', role: 'user' }]);
  const all = await staffSecretBadges(db, 'mod');
  assertEquals(all.length > 3 && all.every((b) => b.name && b.how), true);
  await assertRejects(() => staffSecretBadges(db, 'pleb'), HttpError);
});
