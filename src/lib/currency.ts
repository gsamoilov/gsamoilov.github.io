/**
 * Which currency prices are shown in. Deals come in US dollars (CheapShark); other currencies are converted
 * with daily rates (Exchange Rate API, 160+ currencies) and marked "≈". Saved to your account when signed in, else on this device.
 */
import { useEffect, useState } from 'preact/hooks';
import { updateMySettings, useAuth } from './auth';
import { callSteam } from '../platform/steamClient';

/** Shown first in the picker. */
export const POPULAR = ['USD', 'EUR', 'GBP', 'AED', 'RUB', 'CAD', 'AUD', 'JPY', 'CNY', 'INR', 'BRL', 'MXN', 'KRW', 'TRY', 'UAH', 'KZT', 'PLN', 'SAR'] as const;
/** Every currency our rate source covers (ISO 4217; legacy and non-standard codes left out). */
export const CURRENCIES = [
  'AED', 'AFN', 'ALL', 'AMD', 'AOA', 'ARS', 'AUD', 'AWG', 'AZN', 'BAM', 'BBD', 'BDT', 'BGN', 'BHD', 'BIF', 'BMD', 'BND', 'BOB', 'BRL', 'BSD',
  'BTN', 'BWP', 'BYN', 'BZD', 'CAD', 'CDF', 'CHF', 'CLP', 'CNY', 'COP', 'CRC', 'CUP', 'CVE', 'CZK', 'DJF', 'DKK', 'DOP', 'DZD', 'EGP', 'ERN',
  'ETB', 'EUR', 'FJD', 'FKP', 'GBP', 'GEL', 'GHS', 'GIP', 'GMD', 'GNF', 'GTQ', 'GYD', 'HKD', 'HNL', 'HTG', 'HUF', 'IDR', 'ILS', 'INR', 'IQD',
  'IRR', 'ISK', 'JMD', 'JOD', 'JPY', 'KES', 'KGS', 'KHR', 'KMF', 'KRW', 'KWD', 'KYD', 'KZT', 'LAK', 'LBP', 'LKR', 'LRD', 'LSL', 'LYD', 'MAD',
  'MDL', 'MGA', 'MKD', 'MMK', 'MNT', 'MOP', 'MRU', 'MUR', 'MVR', 'MWK', 'MXN', 'MYR', 'MZN', 'NAD', 'NGN', 'NIO', 'NOK', 'NPR', 'NZD', 'OMR',
  'PAB', 'PEN', 'PGK', 'PHP', 'PKR', 'PLN', 'PYG', 'QAR', 'RON', 'RSD', 'RUB', 'RWF', 'SAR', 'SBD', 'SCR', 'SDG', 'SEK', 'SGD', 'SHP', 'SLE',
  'SOS', 'SRD', 'SSP', 'STN', 'SYP', 'SZL', 'THB', 'TJS', 'TMT', 'TND', 'TOP', 'TRY', 'TTD', 'TWD', 'TZS', 'UAH', 'UGX', 'USD', 'UYU', 'UZS',
  'VES', 'VND', 'VUV', 'WST', 'XAF', 'XCD', 'XOF', 'XPF', 'YER', 'ZAR', 'ZMW',
] as const;

/** "UAE Dirham" for "AED" (in the browser's language), or the code itself if unknown. */
export function currencyName(code: string, locale?: string): string {
  try {
    return new Intl.DisplayNames(locale ? [locale] : undefined, { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
}

const KEY = 'samoilov:currency';
let code = (typeof localStorage !== 'undefined' && localStorage.getItem(KEY)) || 'USD';
const listeners = new Set<(c: string) => void>();
const emit = () => listeners.forEach((l) => l(code));

// nothing chosen yet: start from the currency where the device is (and keep it, so this runs once)
if (typeof localStorage !== 'undefined' && !localStorage.getItem(KEY))
  void import('./currencyGuess').then(({ guessCurrency }) => {
    if (localStorage.getItem(KEY)) return;
    const g = guessCurrency() ?? 'USD';
    localStorage.setItem(KEY, code);
    setCurrency(g, false);
  });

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

/** Formats a USD amount in someone's currency. Exported for tests. */
export function formatMoney(usd: number, currency: string, rate: number | undefined, locale?: string): string {
  if (usd === 0) return 'Free';
  if (currency === 'USD' || !rate) return `$${usd.toFixed(2)}`;
  const v = usd * rate;
  // the currency's own decimals (JPY 0, KWD 3…), but no cents on big numbers
  let own = 2;
  try {
    own = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    /* unknown code: keep 2 */
  }
  const digits = v >= 1000 ? 0 : Math.min(2, own);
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
