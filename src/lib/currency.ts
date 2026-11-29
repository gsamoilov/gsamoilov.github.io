/**
 * Which currency prices are shown in. Deals come in US dollars (CheapShark); other currencies are converted
 * with daily ECB rates and marked "≈". Saved to your account when signed in, else on this device.
 */
import { useEffect, useState } from 'preact/hooks';
import { updateMySettings, useAuth } from './auth';
import { callSteam } from '../platform/steamClient';

/** Currencies the ECB publishes rates for. */
export const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'JPY', 'CNY', 'KRW', 'INR', 'BRL', 'MXN', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'HUF', 'RON', 'TRY', 'ILS', 'ZAR', 'SGD', 'HKD', 'IDR', 'MYR', 'PHP', 'THB', 'ISK'] as const;

const KEY = 'samoilov:currency';
let code = (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || 'USD';
const listeners = new Set<(c: string) => void>();
const emit = () => listeners.forEach((l) => l(code));

export function setCurrency(c: string, saveToAccount = true) {
  if (!/^[A-Z]{3}$/.test(c) || c === code) return;
  code = c;
  localStorage.setItem(KEY, c);
  emit();
  if (saveToAccount) void updateMySettings({ currency: c });
}

let ratesP: Promise<Record<string, number>> | null = null;
function loadRates(): Promise<Record<string, number>> {
  if (!ratesP) {
    ratesP = callSteam<{ rates: Record<string, number> }>('rates')
      .then((r) => r?.rates ?? { USD: 1 })
      .catch(() => {
        ratesP = null;
        return { USD: 1 };
      });
  }
  return ratesP;
}

const NO_DECIMALS = ['JPY', 'KRW', 'HUF', 'ISK', 'IDR'];

/** Formats a USD amount in someone's currency. Exported for tests. */
export function formatMoney(usd: number, currency: string, rate: number | undefined, locale?: string): string {
  if (usd === 0) return 'Free';
  if (currency === 'USD' || !rate) return `$${usd.toFixed(2)}`;
  const v = usd * rate;
  const digits = v >= 1000 || NO_DECIMALS.includes(currency) ? 0 : 2;
  return '≈ ' + new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
}

/** The chosen currency, kept in step with the signed-in account. */
export function useCurrency(): string {
  const [c, set] = useState(code);
  const { profile } = useAuth();
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  // the account's choice wins when you sign in on a new device
  useEffect(() => {
    if (profile?.currency && profile.currency !== code) setCurrency(profile.currency, false);
  }, [profile?.currency]);
  return c;
}

/** A function that formats USD amounts in the chosen currency ("$9.99" or "≈ €9.12"). */
export function useMoney(): (usd: number) => string {
  const c = useCurrency();
  const [rates, setRates] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    if (c !== 'USD') void loadRates().then(setRates);
  }, [c]);
  return (usd) => formatMoney(usd, c, rates?.[c]);
}
