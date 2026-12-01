/**
 * USD exchange rates for showing prices in your currency, cached 12 hours.
 * Main source: ExchangeRate-API's open access endpoint (166 currencies incl. AED, RUB; free, no key, credit
 * required: see About). Backup: frankfurter.dev (European Central Bank, ~30 currencies).
 */
import type { adminClient } from '../_shared/clients.ts';
import { cached } from '../_shared/steamApi.ts';
import { getJson, HOUR } from './logic.ts';

export interface Rates { base: 'USD'; date: string; source: string; rates: Record<string, number> }

/** Keep only sane positive rates under 3-letter codes. Exported for tests. */
export function cleanRates(raw: Record<string, unknown>): Record<string, number> {
  const out: Record<string, number> = { USD: 1 };
  for (const [k, v] of Object.entries(raw ?? {})) if (/^[A-Z]{3}$/.test(k) && typeof v === 'number' && v > 0 && Number.isFinite(v)) out[k] = v;
  return out;
}

export function rates(db: ReturnType<typeof adminClient>): Promise<Rates> {
  return cached(db, 'fx:usd:v2', 12 * HOUR, async () => {
    const a = await getJson('https://open.er-api.com/v6/latest/USD').catch(() => null);
    if (a?.status === 200 && a.body?.result === 'success' && a.body.rates) {
      return { base: 'USD', date: String(a.body.time_last_update_utc ?? ''), source: 'exchangerate-api', rates: cleanRates(a.body.rates) } as Rates;
    }
    const b = await getJson('https://api.frankfurter.dev/v1/latest?base=USD');
    if (b.status !== 200 || !b.body?.rates) throw new Error(`rates ${a?.status ?? '-'} / ${b.status}`);
    return { base: 'USD', date: String(b.body.date ?? ''), source: 'frankfurter', rates: cleanRates(b.body.rates) } as Rates;
  });
}
