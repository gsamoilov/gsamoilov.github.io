// Run: deno test tests/deno/ — public profile pages and people search
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { likeEscape, publicProfile, searchPeople } from '../../supabase/functions/steam/people.ts';
import { HttpError } from '../../supabase/functions/steam/logic.ts';

function fakeDb(rows: any[]) {
  const from = (_t: string) => {
    const f: ((r: any) => boolean)[] = [];
    const q: any = {
      select: () => q,
      eq: (c: string, v: unknown) => (f.push((r) => r[c] === v), q),
      ilike: (c: string, pat: string) => {
        const needle = pat.slice(1, -1).replace(/\\(.)/g, '$1').toLowerCase();
        f.push((r) => String(r[c]).toLowerCase().includes(needle));
        return q;
      },
      limit: async (n: number) => ({ data: rows.filter((r) => f.every((x) => x(r))).slice(0, n) }),
      maybeSingle: async () => ({ data: rows.find((r) => f.every((x) => x(r))) ?? null }),
    };
    return q;
  };
  return { from } as any;
}

Deno.test('likeEscape keeps % and _ literal', () => {
  assertEquals(likeEscape('100%_x\\'), '100\\%\\_x\\\\');
});

Deno.test('searchPeople: only public pages, needs 2+ characters', async () => {
  const db = fakeDb([
    { steamid: '76561190000000001', persona_name: 'GregS', avatar_url: 'a', public_page: true, mod_hidden: false },
    { steamid: '76561190000000002', persona_name: 'Greggo', avatar_url: 'b', public_page: false, mod_hidden: false },
  ]);
  assertEquals(await searchPeople(db, 'g'), []);
  assertEquals((await searchPeople(db, 'greg')).map((p) => p.name), ['GregS']);
});

Deno.test('publicProfile: hidden or unknown pages are 404, bad ids 400', async () => {
  const db = fakeDb([{ id: 'u', steamid: '76561190000000002', persona_name: 'X', public_page: false }]);
  await assertRejects(() => publicProfile(db, '76561190000000002'), HttpError, 'isn’t public');
  await assertRejects(() => publicProfile(db, '76561190000000009'), HttpError, 'isn’t public');
  await assertRejects(() => publicProfile(db, 'no!'), HttpError, 'bad steamid');
  await assertRejects(() => publicProfile(db, 'nobody-here'), HttpError, 'isn’t public');
});

import { recentFromLibrary } from '../../supabase/functions/steam/people.ts';
Deno.test('console games from the last 2 weeks only', () => {
  const now = Date.parse('2026-11-30T00:00:00Z');
  const g = (name: string, lastPlayed: string | null) => ({ name, image: '', platform: 'PS5', minutes: 60, lastPlayed, trophies: null, trophyRef: null });
  const lib = { state: 'ok', handle: 'x', totalMinutes: 0, games: [g('Fresh', '2026-11-25T00:00:00Z'), g('Old', '2026-10-01T00:00:00Z'), g('Never', null)] } as any;
  assertEquals(recentFromLibrary('psn', lib, now).map((x) => x.name), ['Fresh']);
  assertEquals(recentFromLibrary('xbox', { state: 'private', handle: 'x' } as any, now), []);
});
