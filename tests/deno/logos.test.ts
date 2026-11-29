// Run: deno test tests/deno/ — SteamGridDB logo picking and the logo action against canned responses
import { assertEquals } from 'jsr:@std/assert@1';
import { logo, pickGame, pickLogo } from '../../supabase/functions/steam/logos.ts';

function fakeDb() {
  const cache = new Map<string, any>();
  const from = (_t: string) => {
    let key = '';
    const q: any = {
      select: () => q,
      eq: (_c: string, v: string) => ((key = v), q),
      maybeSingle: async () => ({ data: cache.get(key) ?? null }),
      upsert: async (row: any) => (cache.set(row.key, row), { error: null }),
    };
    return q;
  };
  return { from, cache } as any;
}

Deno.test('pickLogo prefers official, English, PNG, high score; skips nsfw/humor', () => {
  const url = pickLogo([
    { url: 'custom.png', style: 'custom', mime: 'image/png', language: 'en', score: 99 },
    { url: 'official-de.png', style: 'official', mime: 'image/png', language: 'de', score: 50 },
    { url: 'official-en.png', style: 'official', mime: 'image/png', language: 'en', score: 1 },
    { url: 'funny.png', style: 'official', mime: 'image/png', language: 'en', score: 100, humor: true },
  ]);
  assertEquals(url, 'official-en.png');
  assertEquals(pickLogo([]), null);
});

Deno.test('pickGame matches the name, not just the first hit', () => {
  const hits = [{ id: 1, name: 'Hades II' }, { id: 2, name: 'Hades' }];
  assertEquals(pickGame(hits, 'Hades')?.id, 2);
  assertEquals(pickGame([{ id: 3, name: 'Totally Different' }], 'Hades'), null);
});

Deno.test('logo: no key → null without calling out; with key → search then logos, cached', async () => {
  Deno.env.delete('STEAMGRIDDB_API_KEY');
  assertEquals(await logo(fakeDb(), { name: 'Hades' }), { url: null });

  Deno.env.set('STEAMGRIDDB_API_KEY', 'K');
  const calls: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (u: string, init: any) => {
    calls.push(u);
    assertEquals(init.headers.Authorization, 'Bearer K');
    if (u.includes('/search/autocomplete/')) return new Response(JSON.stringify({ success: true, data: [{ id: 7, name: 'Hades' }] }));
    if (u.includes('/logos/game/7')) return new Response(JSON.stringify({ success: true, data: [{ url: 'h.png', style: 'official', mime: 'image/png', language: 'en', score: 3 }] }));
    return new Response('{}', { status: 404 });
  }) as any;
  try {
    const db = fakeDb();
    assertEquals(await logo(db, { name: 'Hades' }), { url: 'h.png' });
    assertEquals(await logo(db, { name: 'hades' }), { url: 'h.png' });
    assertEquals(calls.length, 2); // second call served from cache
    assertEquals(await logo(db, { appid: 99 }), { url: null }); // 404 → no logo
  } finally {
    globalThis.fetch = real;
  }
});
