// Run: deno test tests/deno/ — IGDB search and Steam charts against canned responses
import { assertEquals } from 'jsr:@std/assert@1';
import { buildVocab, correctTerm, editDistance, isMainGame, popular, rankSearch, searchGames, trending, trendingFrom, upcoming } from '../../supabase/functions/steam/catalog.ts';

Deno.env.set('STEAM_API_KEY', 'TESTKEY');

function fakeDb() {
  const cache = new Map<string, any>();
  const from = (_t: string) => {
    let key = '';
    const q: any = {
      select: () => q,
      eq: (_c: string, v: string) => ((key = v), q),
      maybeSingle: async () => ({ data: cache.get(key) ?? null }),
      delete: () => ({ eq: async (_c: string, v: string) => (cache.delete(v), { error: null }) }),
      upsert: async (row: any) => (cache.set(row.key, row), { error: null }),
    };
    return q;
  };
  return { from, cache } as any;
}
let calls: { url: string; body?: string }[] = [];
function stubFetch(routes: [RegExp, number, unknown][]) {
  calls = [];
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? String(init.body) : undefined });
    const r = routes.find(([re]) => re.test(url));
    if (!r) return new Response('not found', { status: 404 });
    return new Response(JSON.stringify(r[2]), { status: r[1] });
  }) as typeof fetch;
}

const CHART = { response: { ranks: [
  { rank: 1, appid: 730, last_week_rank: 1, peak_in_game: 1500000 },
  { rank: 2, appid: 570, last_week_rank: 3, peak_in_game: 700000 },
  { rank: 3, appid: 999, last_week_rank: -1, peak_in_game: 300000 },
  { rank: 4, appid: 105600, last_week_rank: 20, peak_in_game: 90000 },
  { rank: 5, appid: 413150, last_week_rank: 2, peak_in_game: 80000 },
] } };
const NAMES = { response: { store_items: [{ appid: 730, name: 'Counter-Strike 2' }, { appid: 570, name: 'Dota 2' }, { appid: 105600, name: 'Terraria' }, { appid: 413150, name: 'Stardew Valley' }] } };

Deno.test('popular: chart order with names; missing names filled from appdetails', async () => {
  stubFetch([
    [/GetMostPlayedGames/, 200, CHART],
    [/IStoreBrowseService\/GetItems/, 200, NAMES],
    [/appdetails\?appids=999/, 200, { 999: { success: true, data: { name: 'Brand New Game' } } }],
  ]);
  const p = await popular(fakeDb());
  assertEquals(p.map((e) => [e.rank, e.name, e.change]), [[1, 'Counter-Strike 2', 0], [2, 'Dota 2', 1], [3, 'Brand New Game', null], [4, 'Terraria', 16], [5, 'Stardew Valley', -3]]);
});

Deno.test('trending: climbers and new entries only, biggest movers first', async () => {
  stubFetch([[/GetMostPlayedGames/, 200, CHART], [/IStoreBrowseService\/GetItems/, 200, NAMES], [/appdetails/, 200, {}]]);
  const t = await trending(fakeDb());
  // new entry at rank 3 scores 98, Terraria climbed 16, Dota climbed 1; CS2 (no change) and Stardew (fell) excluded
  assertEquals(t.map((e) => e.appid), [999, 105600, 570]);
});

Deno.test('trendingFrom ties broken by rank', () => {
  const e = (rank: number, change: number | null) => ({ rank, appid: rank, name: '', peak: 0, lastWeekRank: null, change });
  assertEquals(trendingFrom([e(10, 5), e(4, 5), e(50, -2)]).map((x) => x.rank), [4, 10]);
});

Deno.test('search: IGDB results with Steam appid when the game is on Steam', async () => {
  Deno.env.set('IGDB_CLIENT_ID', 'cid');
  Deno.env.set('IGDB_CLIENT_SECRET', 'secret');
  stubFetch([
    [/id\.twitch\.tv\/oauth2\/token/, 200, { access_token: 'tok', expires_in: 5000000 }],
    [/api\.igdb\.com\/v4\/games/, 200, [
      { id: 1, name: 'Bloodborne', first_release_date: 1427155200, cover: { image_id: 'abc' }, platforms: [{ abbreviation: 'PS4' }] },
      { id: 2, name: 'Hollow Knight', first_release_date: 1488499200, cover: { image_id: 'hk' }, platforms: [{ abbreviation: 'PC' }, { abbreviation: 'Switch' }],
        external_games: [{ uid: '367520', external_game_source: 1 }, { uid: 'xyz', external_game_source: 5 }] },
    ]],
  ]);
  const db = fakeDb();
  const r = (await searchGames(db, 'souls "quote')).results;
  assertEquals(r.map((x) => [x.igdbId, x.appid, x.name, x.year, x.platforms]), [[1, null, 'Bloodborne', 2015, ['PS4']], [2, 367520, 'Hollow Knight', 2017, ['PC', 'Switch']]]);
  assertEquals(r[0].cover, 'https://images.igdb.com/igdb/image/upload/t_cover_big/abc.jpg');
  const igdbCall = calls.find((c) => c.url.includes('api.igdb.com'))!;
  assertEquals(igdbCall.body?.startsWith('search "souls  quote";'), true);
  assertEquals(calls.some((c) => c.body?.includes('where name ~ *"souls  quote"*')), true); // contains-search too // quotes can't break out of the query
  // second search reuses the cached Twitch token
  await searchGames(db, 'another');
  assertEquals(calls.filter((c) => c.url.includes('twitch')).length, 1);
  Deno.env.delete('IGDB_CLIENT_ID');
  Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('search: falls back to Steam store search without IGDB keys', async () => {
  stubFetch([[/storesearch/, 200, { items: [{ id: 413150, name: 'Stardew Valley', type: 'app' }] }]]);
  const r = (await searchGames(fakeDb(), 'stardew')).results;
  assertEquals(r, [{ igdbId: null, appid: 413150, name: 'Stardew Valley', cover: '', year: null, platforms: ['PC'] }]);
});

Deno.test('rankSearch: popular main games beat obscure name matches and DLC', () => {
  const rows = [
    { id: 1, name: 'Cyberpunk Sex for Cyberpunk Men', total_rating_count: 0, game_type: 0 },
    { id: 2, name: 'Cyberpunk', total_rating_count: 3, game_type: 0 },
    { id: 3, name: 'Cyberpunk 2077: Phantom Liberty', total_rating_count: 400, game_type: 2 },
    { id: 4, name: 'Cyberpunk 2077', total_rating_count: 2500, hypes: 100, game_type: 0 },
    { id: 5, name: 'Cyberpunk Red Tabletop Companion', total_rating_count: 1, category: 5 },
  ];
  assertEquals(rankSearch(rows, 'cyberpunk').map((g) => g.id), [4, 2, 3, 1, 5]); // 2077 first; the obscure name match last-but-one; mods last
  // an exact name still wins against a slightly more popular different game
  const exact = [{ id: 1, name: 'Portal 2', total_rating_count: 3000 }, { id: 2, name: 'Portal', total_rating_count: 2000 }];
  assertEquals(rankSearch(exact, 'portal').map((g) => g.id), [2, 1]);
});

Deno.test('search query excludes adult-only games and asks for a wide net', async () => {
  Deno.env.set('IGDB_CLIENT_ID', 'cid');
  Deno.env.set('IGDB_CLIENT_SECRET', 'secret');
  stubFetch([
    [/id\.twitch\.tv/, 200, { access_token: 'tok', expires_in: 5000000 }],
    [/api\.igdb\.com/, 200, []],
  ]);
  await searchGames(fakeDb(), 'cyberpunk');
  const body = calls.find((c) => c.url.includes('api.igdb.com'))!.body!;
  assertEquals(body.includes('themes != (42)'), true);
  assertEquals(body.includes('limit 50'), true);
  Deno.env.delete('IGDB_CLIENT_ID');
  Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('editDistance handles typos and swaps', () => {
  assertEquals(editDistance('witchr', 'witcher', 2), 1);
  assertEquals(editDistance('zledа'.slice(0, 4), 'zelda', 2) <= 2, true);
  assertEquals(editDistance('hlao', 'halo', 1), 1); // adjacent swap
  assertEquals(editDistance('minecraft', 'terraria', 2), 3); // stops early past max
});

Deno.test('correctTerm fixes misspelled words using popular game names', () => {
  const vocab = buildVocab([
    { name: 'The Witcher 3: Wild Hunt', count: 5000 },
    { name: 'Elden Ring', count: 4000 },
    { name: 'Witchery Academy', count: 3 },
    { name: 'Halo Infinite', count: 1500 },
  ]);
  assertEquals(correctTerm('witchr', vocab), 'witcher');
  assertEquals(correctTerm('eldn rnig', vocab), 'elden ring');
  assertEquals(correctTerm('hlao', vocab), 'halo');
  assertEquals(correctTerm('elden ring', vocab), 'elden ring'); // correct words stay
  assertEquals(correctTerm('qqqqzz', vocab), 'qqqqzz'); // nothing close: unchanged
});

Deno.test('search: a typo with no real matches is corrected and re-searched', async () => {
  Deno.env.set('IGDB_CLIENT_ID', 'cid');
  Deno.env.set('IGDB_CLIENT_SECRET', 'secret');
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes('twitch')) return ok({ access_token: 'tok', expires_in: 5000000 });
    if (body.includes('offset 0;')) return ok([{ name: 'The Witcher 3: Wild Hunt', total_rating_count: 5000 }, { name: 'The Witcher 2', total_rating_count: 1200 }]);
    if (body.includes('offset')) return ok([]);
    if (body.includes('witcher')) return ok([{ id: 9, name: 'The Witcher 3: Wild Hunt', total_rating_count: 5000, game_type: 0 }, { id: 8, name: 'The Witcher 2', total_rating_count: 1200, game_type: 0 }]);
    return ok([{ id: 1, name: 'Witch It', total_rating_count: 40, game_type: 0 }]); // what IGDB says for "witchr"
  }) as typeof fetch;
  const r = await searchGames(fakeDb(), 'witchr');
  assertEquals(r.correctedTo, 'witcher');
  assertEquals(r.results.map((x) => x.name), ['The Witcher 3: Wild Hunt', 'The Witcher 2']);
  Deno.env.delete('IGDB_CLIENT_ID');
  Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('search: "souls" also finds games that contain souls, popular first', async () => {
  Deno.env.set('IGDB_CLIENT_ID', 'cid');
  Deno.env.set('IGDB_CLIENT_SECRET', 'secret');
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input);
    const body = String(init?.body ?? '');
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes('twitch')) return ok({ access_token: 'tok', expires_in: 5000000 });
    if (body.startsWith('search')) return ok([{ id: 1, name: 'Souls of Chronos', total_rating_count: 4 }, { id: 2, name: 'Soulstice', total_rating_count: 60 }]);
    if (body.includes('name ~ *"souls"*')) return ok([{ id: 3, name: 'Dark Souls III', total_rating_count: 3000 }, { id: 4, name: "Demon's Souls", total_rating_count: 1500 }, { id: 1, name: 'Souls of Chronos', total_rating_count: 4 }]);
    return ok([]);
  }) as typeof fetch;
  const r = await searchGames(fakeDb(), 'souls');
  assertEquals(r.correctedTo, undefined);
  assertEquals(r.results.map((x) => x.name).slice(0, 2), ['Dark Souls III', "Demon's Souls"]);
  assertEquals(r.results.length, 4); // merged without duplicates
  Deno.env.delete('IGDB_CLIENT_ID');
  Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('search hides DLC, expansions, bundles, mods and packs', () => {
  const rows = [
    { name: 'Cyberpunk 2077', game_type: 0 },
    { name: 'Cyberpunk 2077: Phantom Liberty', game_type: 2 },
    { name: 'Cyberpunk 2077: Bundle', game_type: 3 },
    { name: 'Cyberpunk 2077 Ultimate Edition', game_type: 10 },
    { name: 'Old record without a type' },
    { name: 'Some DLC (old field)', category: 1 },
  ];
  assertEquals(rows.filter(isMainGame).map((r) => r.name), ['Cyberpunk 2077', 'Cyberpunk 2077 Ultimate Edition', 'Old record without a type']);
});

Deno.test('upcoming: anticipated games, soonest first, Steam appid when known, DLC dropped', async () => {
  Deno.env.set('IGDB_CLIENT_ID', 'cid');
  Deno.env.set('IGDB_CLIENT_SECRET', 'secret');
  const soon = Math.floor(Date.now() / 1000) + 10 * 86400, later = soon + 30 * 86400;
  stubFetch([
    [/id\.twitch\.tv\/oauth2\/token/, 200, { access_token: 'tok', expires_in: 5000000 }],
    [/api\.igdb\.com\/v4\/games/, 200, [
      { id: 7, name: 'Big Sequel', first_release_date: later, cover: { image_id: 'b' }, hypes: 900, platforms: [{ abbreviation: 'PS5' }] },
      { id: 8, name: 'Indie Darling', first_release_date: soon, cover: { image_id: 'i' }, hypes: 40, external_games: [{ uid: '4242', external_game_source: 1 }] },
      { id: 9, name: 'Big Sequel: Pre-order Bonus', first_release_date: soon, cover: { image_id: 'd' }, hypes: 50, game_type: 1 },
    ]],
  ]);
  const r = await upcoming(fakeDb());
  assertEquals(r.map((g) => [g.igdbId, g.appid, g.name]), [[8, 4242, 'Indie Darling'], [7, null, 'Big Sequel']]);
  const q = calls.find((c) => c.url.includes('api.igdb.com'))!.body!;
  assertEquals(q.includes('sort hypes desc'), true);
  Deno.env.delete('IGDB_CLIENT_ID');
  Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('achievementsPreview: four real ones from most to least common, never hidden', async () => {
  const { achievementsPreview } = await import('../../supabase/functions/steam/logic.ts');
  const ach = (name: string, hidden = 0) => ({ name, displayName: name.toUpperCase(), description: '', icon: '', hidden });
  stubFetch([
    [/GetSchemaForGame/, 200, { game: { availableGameStats: { achievements: [ach('a'), ach('b'), ach('c'), ach('d'), ach('e'), ach('secret', 1)] } } }],
    [/GetGlobalAchievementPercentages/, 200, { achievementpercentages: { achievements: [
      { name: 'a', percent: 90 }, { name: 'b', percent: 50 }, { name: 'c', percent: 20 }, { name: 'd', percent: 5 }, { name: 'e', percent: 1 }, { name: 'secret', percent: 0.1 },
    ] } }],
  ]);
  const p = await achievementsPreview(fakeDb(), 1);
  assertEquals(p.total, 6);
  assertEquals(p.sample.map((a) => a.id), ['a', 'b', 'd', 'e']);
});
