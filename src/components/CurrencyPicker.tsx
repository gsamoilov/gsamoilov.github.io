import { CURRENCIES, setCurrency, useCurrency } from '../lib/currency';

/** Small currency select; your choice is saved to your account (or this device when signed out). */
export function CurrencyPicker() {
  const c = useCurrency();
  return (
    <label class="currency-pick" title="Show prices in">
      <span class="sr-only">Show prices in</span>
      <select value={c} onChange={(e) => setCurrency((e.target as HTMLSelectElement).value)}>
        {CURRENCIES.map((x) => <option value={x}>{x}</option>)}
      </select>
    </label>
  );
}
