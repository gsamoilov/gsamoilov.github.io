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
    { steamid: '76561190000000001', persona_name: 'GregS', avatar_url: 'a', public_page: true },
    { steamid: '76561190000000002', persona_name: 'Greggo', avatar_url: 'b', public_page: false },
  ]);
  assertEquals(await searchPeople(db, 'g'), []);
  assertEquals((await searchPeople(db, 'greg')).map((p) => p.name), ['GregS']);
});

Deno.test('publicProfile: hidden or unknown pages are 404, bad ids 400', async () => {
  const db = fakeDb([{ id: 'u', steamid: '76561190000000002', persona_name: 'X', public_page: false }]);
  await assertRejects(() => publicProfile(db, '76561190000000002'), HttpError, 'isn’t public');
  await assertRejects(() => publicProfile(db, '76561190000000009'), HttpError, 'isn’t public');
  await assertRejects(() => publicProfile(db, 'nope'), HttpError, 'bad steamid');
});
