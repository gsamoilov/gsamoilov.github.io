// Run: deno test tests/deno/ — game landing data (Steam + IGDB) against canned responses
import { assertEquals } from 'jsr:@std/assert@1';
import { igdbLanding, steamLanding } from '../../supabase/functions/steam/landing.ts';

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
  return { from } as any;
}
const IGDB_GAME = {
  id: 1877, name: 'Cyberpunk 2077', summary: 'Night City', aggregated_rating: 86.4, aggregated_rating_count: 50, rating: 83.2, rating_count: 3000,
  videos: [{ video_id: 'yt123', name: 'Launch trailer' }],
  expansions: [{ id: 200, name: 'Phantom Liberty', cover: { image_id: 'pl' } }],
  dlcs: [{ id: 201, name: 'Hoodie DLC' }],
  similar_games: [{ id: 300, name: 'Deus Ex', cover: { image_id: 'dx' }, external_games: [{ uid: '238010', external_game_source: 1 }] }],
};
function stub(withIgdb: boolean) {
  if (withIgdb) { Deno.env.set('IGDB_CLIENT_ID', 'c'); Deno.env.set('IGDB_CLIENT_SECRET', 's'); }
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    const url = String(input), body = String(init?.body ?? '');
    const ok = (b: unknown) => new Response(JSON.stringify(b), { status: 200 });
    if (url.includes('twitch')) return ok({ access_token: 't', expires_in: 9e6 });
    if (url.includes('/v4/external_games')) return ok(body.includes('uid = "1091500"') ? [{ game: 1877 }] : []);
    if (url.includes('/v4/games')) return ok(body.includes('where id = 1877') ? [IGDB_GAME] : []);
    if (url.includes('appdetails')) return ok({ 1091500: { success: true, data: {
      name: 'Cyberpunk 2077', short_description: 'Open world RPG', about_the_game: '<p>About</p>', background_raw: 'bg.jpg', developers: ['CD PROJEKT RED'], publishers: ['CD PROJEKT'],
      release_date: { date: '9 Dec, 2020' }, genres: [{ description: 'RPG' }], platforms: { windows: true, mac: false }, metacritic: { score: 86, url: 'mc' },
      screenshots: [{ path_thumbnail: 't1', path_full: 'f1' }], movies: [{ name: 'Steam trailer', thumbnail: 'th', mp4: { max: 'http://v.mp4' } }, { name: 'HLS only', hls_h264: 'x.m3u8' }],
    } } });
    if (url.includes('appreviews') && url.includes('num_per_page=0')) return ok({ query_summary: { review_score_desc: 'Very Positive', total_positive: 850, total_reviews: 1000 } });
    if (url.includes('appreviews')) return ok({ reviews: [{ review: 'Great now', voted_up: true, votes_up: 999, author: { playtime_at_review: 6000 }, timestamp_created: 1 }] });
    if (url.includes('GetNumberOfCurrentPlayers')) return ok({ response: { player_count: 40000, result: 1 } });
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}

Deno.test('steamLanding: Steam details + reviews + players, IGDB scores, trailers, DLC and similar', async () => {
  stub(true);
  const l = await steamLanding(fakeDb(), 1091500);
  assertEquals([l.name, l.summary, l.release, l.platforms], ['Cyberpunk 2077', 'Open world RPG', '9 Dec, 2020', ['PC']]);
  assertEquals(l.steam?.players, 40000);
  assertEquals(l.steam?.reviews, { desc: 'Very Positive', percent: 85, total: 1000 });
  assertEquals(l.steam?.topReviews[0].hoursPlayed, 100);
  assertEquals(l.steam?.metacritic?.score, 86);
  assertEquals(l.igdb?.criticScore, 86);
  // YouTube first, then Steam's mp4 (https); HLS-only videos skipped
  assertEquals(l.media.trailers.map((t) => t.kind === 'youtube' ? t.id : t.url), ['yt123', 'https://v.mp4']);
  assertEquals(l.dlcs.map((d) => d.name), ['Phantom Liberty', 'Hoodie DLC']);
  assertEquals(l.similar[0], { igdbId: 300, appid: 238010, name: 'Deus Ex', cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/dx.jpg' });
  Deno.env.delete('IGDB_CLIENT_ID'); Deno.env.delete('IGDB_CLIENT_SECRET');
});

Deno.test('steamLanding works without IGDB keys', async () => {
  stub(false);
  const l = await steamLanding(fakeDb(), 1091500);
  assertEquals([l.igdb, l.dlcs.length, l.media.trailers.length], [null, 0, 1]);
});

Deno.test('igdbLanding: non-Steam game', async () => {
  stub(true);
  const l = await igdbLanding(fakeDb(), 1877);
  assertEquals([l.name, l.steam, l.igdb?.userScore, l.media.trailers.length], ['Cyberpunk 2077', null, 83, 1]);
  Deno.env.delete('IGDB_CLIENT_ID'); Deno.env.delete('IGDB_CLIENT_SECRET');
});
