/** USD exchange rates (European Central Bank data via frankfurter.dev, free, no key), cached 12 hours. */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { getJson, HOUR } from './logic.ts';

export interface Rates { base: 'USD'; date: string; rates: Record<string, number> }

export function rates(db: ReturnType<typeof adminClient>): Promise<Rates> {
  return cached(db, 'fx:usd', 12 * HOUR, async () => {
    const r = await getJson('https://api.frankfurter.dev/v1/latest?base=USD');
    if (r.status !== 200 || !r.body?.rates) throw new Error(`frankfurter ${r.status}`);
    return { base: 'USD', date: String(r.body.date ?? ''), rates: { USD: 1, ...r.body.rates } } as Rates;
  });
}
