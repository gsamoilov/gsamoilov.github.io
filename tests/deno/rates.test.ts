// Run: deno test tests/deno/ — exchange rates (main source + backup)
import { assertEquals } from 'jsr:@std/assert@1';
import { cleanRates, rates } from '../../supabase/functions/steam/rates.ts';

function fakeDb() {
  const cache = new Map<string, any>();
  const q = (key = ''): any => ({ select: () => q(key), eq: (_c: string, v: string) => q(v), maybeSingle: async () => ({ data: cache.get(key) ?? null }), upsert: async (r: any) => (cache.set(r.key, r), { error: null }) });
  return { from: () => q() } as any;
}

Deno.test('cleanRates drops junk', () => {
  assertEquals(cleanRates({ AED: 3.67, RUB: 82.4, bad: 1, XXX: -1, YYY: 'x' as any }), { USD: 1, AED: 3.67, RUB: 82.4 });
});

Deno.test('rates: ExchangeRate-API first, frankfurter if it fails', async () => {
  const real = globalThis.fetch;
  let erUp = true;
  globalThis.fetch = (async (u: string) => {
    if (String(u).includes('open.er-api.com')) return erUp ? new Response(JSON.stringify({ result: 'success', time_last_update_utc: 'today', rates: { USD: 1, AED: 3.6725, RUB: 82.36 } })) : new Response('down', { status: 503 });
    return new Response(JSON.stringify({ date: '2026-12-01', rates: { EUR: 0.91 } }));
  }) as any;
  try {
    const a = await rates(fakeDb());
    assertEquals([a.source, a.rates.AED, a.rates.RUB], ['exchangerate-api', 3.6725, 82.36]);
    erUp = false;
    const b = await rates(fakeDb());
    assertEquals([b.source, b.rates.EUR, b.rates.USD], ['frankfurter', 0.91, 1]);
  } finally {
    globalThis.fetch = real;
  }
});
