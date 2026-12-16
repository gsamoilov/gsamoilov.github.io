import { useEffect, useRef, useState } from 'preact/hooks';
import { CURRENCIES, currencyName, POPULAR, setCurrency, useCurrency } from '../lib/currency';

/** Currency picker with a search box; your choice is saved to your account (or this device when signed out). */
export function CurrencyPicker() {
  const c = useCurrency();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const box = useRef<HTMLSpanElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) return;
    // straight into the search with a mouse; on touch screens the keyboard would cover the list, so wait for a tap
    if (matchMedia('(pointer: fine)').matches) field.current?.focus();
    const off = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    addEventListener('pointerdown', off);
    return () => removeEventListener('pointerdown', off);
  }, [open]);
  const needle = q.trim().toLowerCase();
  // empty search: the popular ones first, then the rest; otherwise anything whose code or name matches
  const list = needle
    ? CURRENCIES.filter((x) => x.toLowerCase().includes(needle) || currencyName(x).toLowerCase().includes(needle))
    : [...POPULAR, ...CURRENCIES.filter((x) => !(POPULAR as readonly string[]).includes(x))];
  const pick = (x: string) => {
    setCurrency(x);
    setOpen(false);
    setQ('');
  };
  return (
    <span class="currency-pick" ref={box}>
      <button type="button" class="currency-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`Show prices in: ${currencyName(c)}`} onClick={() => setOpen(!open)}>
        {c}
      </button>
      {open && (
        <div class="currency-pop">
          <input
            type="search"
            placeholder="Search, e.g. euro or EUR"
            aria-label="Search currencies"
            value={q}
            ref={field}
            onInput={(e) => setQ((e.target as HTMLInputElement).value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false);
              if (e.key === 'Enter' && list[0]) pick(list[0]);
            }}
          />
          <ul role="listbox" aria-label="Currencies">
            {list.map((x) => (
              <li role="option" aria-selected={x === c}>
                <button type="button" class={x === c ? 'on' : ''} onClick={() => pick(x)}>
                  <b>{x}</b> {currencyName(x)}
                </button>
              </li>
            ))}
            {!list.length && <li class="muted small">No match</li>}
          </ul>
        </div>
      )}
    </span>
  );
}
