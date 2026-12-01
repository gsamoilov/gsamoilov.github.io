import { CURRENCIES, currencyName, POPULAR, setCurrency, useCurrency } from '../lib/currency';

/** Small currency select; your choice is saved to your account (or this device when signed out). */
export function CurrencyPicker() {
  const c = useCurrency();
  return (
    <label class="currency-pick" title="Show prices in">
      <span class="sr-only">Show prices in</span>
      <select value={c} onChange={(e) => setCurrency((e.target as HTMLSelectElement).value)}>
        <optgroup label="Popular">
          {POPULAR.map((x) => <option value={x}>{x} · {currencyName(x)}</option>)}
        </optgroup>
        <optgroup label="All currencies">
          {CURRENCIES.map((x) => <option value={x}>{x} · {currencyName(x)}</option>)}
        </optgroup>
      </select>
    </label>
  );
}
