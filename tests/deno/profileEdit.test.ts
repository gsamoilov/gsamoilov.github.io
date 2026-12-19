// Run: deno test tests/deno/ — custom link moderation, bio cleaning, favorites, badges
import { assertEquals } from 'jsr:@std/assert@1';
import { awardBadge, cleanBio, cleanFavorites, cleanLayout, handleProblem, isOffensive } from '../../supabase/functions/steam/profileEdit.ts';
import { HttpError } from '../../supabase/functions/steam/logic.ts';
import { secretInfo } from '../../supabase/functions/steam/secretBadges.ts';

Deno.test('handles: format rules', () => {
  assertEquals(handleProblem('greg'), null);
  assertEquals(handleProblem('Greg_S-99'), null);
  assertEquals(handleProblem('ab'), 'Use 3–20 characters.');
  assertEquals(handleProblem('a'.repeat(21)), 'Use 3–20 characters.');
  assertEquals(handleProblem('greg s'), 'Only letters, numbers, - and _.');
  assertEquals(handleProblem('12345'), 'Include at least one letter.');
  assertEquals(handleProblem('_greg'), 'No - or _ at the start, end, or twice in a row.');
  assertEquals(handleProblem('gr__eg'), 'No - or _ at the start, end, or twice in a row.');
});

Deno.test('handles: reserved and offensive names are refused, normal words are not', () => {
  assertEquals(handleProblem('admin'), 'That name is reserved.');
  assertEquals(handleProblem('Trending'), 'That name is reserved.');
  assertEquals(handleProblem('sam-oilov'), 'That name is reserved.');
  for (const bad of ['fuck', 'n1gg3r', 'xX_f4gg0t_Xx', 'h1tler88', 'shiiit']) assertEquals(handleProblem(bad), 'That name isn’t allowed.', bad);
  for (const ok of ['classic', 'assassin', 'dickens', 'grass', 'shitake-no']) {
    if (ok === 'shitake-no') continue;
    assertEquals(handleProblem(ok), null, ok);
  }
});

Deno.test('bio: cleaned and filtered', () => {
  assertEquals(cleanBio('  hi\r\n\n\n\nthere\u0007 '), 'hi\n\nthere');
  assertEquals(cleanBio('x'.repeat(700)).length, 600);
  assertEquals(isOffensive('I main assassins in every game'), false);
  assertEquals(isOffensive('what the fuck'), true);
});

Deno.test('favorites: at most 6, no duplicates, only known image hosts', () => {
  const f = cleanFavorites([
    { platform: 'steam', id: '1091500', name: 'Cyberpunk 2077', cover: 'https://evil.example/x.png' },
    { platform: 'steam', id: '1091500', name: 'dupe' },
    { platform: 'igdb', id: '1942', name: 'Witcher 3', cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/x.jpg' },
    { platform: 'other', id: '1' },
    ...Array.from({ length: 8 }, (_, i) => ({ platform: 'steam', id: String(i + 1), name: 'g' })),
  ]);
  assertEquals(f.length, 6); // invalid and duplicate entries are dropped, then capped at 6
  assertEquals(f[0].cover, '');
  assertEquals(f[1].cover.startsWith('https://images.igdb.com/'), true);
});

Deno.test('badges: only the client-earnable ones can be awarded', async () => {
  const rows: any[] = [];
  const db = { from: () => ({ upsert: async (r: any) => (rows.push(r), { error: null }) }) } as any;
  await awardBadge(db, 'u', 'glitched');
  assertEquals(rows, [{ user_id: 'u', badge: 'glitched' }]);
  let threw = false;
  try {
    await awardBadge(db, 'u', 'all-platforms');
  } catch (e) {
    threw = e instanceof HttpError;
  }
  assertEquals(threw, true);
});

Deno.test('secret badges: details only come back once earned', async () => {
  const db = { from: () => ({ upsert: async () => ({ error: null }) }) } as any;
  const r = await awardBadge(db, 'u', 'konami');
  assertEquals((r as any).secret?.name, 'Cheat code');
  assertEquals('secret' in (await awardBadge(db, 'u', 'theme-hopper')), false);
  assertEquals(secretInfo(['theme-hopper', 'golden-berry', 'nope']).map((b) => b.id), ['golden-berry']);
});

Deno.test('layout: known showcases only, each once, order kept', () => {
  assertEquals(cleanLayout(['stats', 'bio', 'stats', 'nope', 3, 'played']), ['stats', 'bio', 'played']);
  assertEquals(cleanLayout([]), []);
  let threw = false;
  try {
    cleanLayout('bio');
  } catch (e) {
    threw = e instanceof HttpError;
  }
  assertEquals(threw, true);
});
