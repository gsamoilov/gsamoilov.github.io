// Small shared pieces for /study: the logo, icons, tabs, toasts, copying.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" class="logo">
      <path d="M18 5 9 27" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" fill="none" />
      <circle cx="23" cy="25" r="3" fill="currentColor" />
    </svg>
  );
}
export const Wordmark = () => <span class="word"><span class="acc">/</span>study<span class="acc">.</span></span>;

/** The browser tab icon: the logo in the current theme's colours. */
export function paintFavicon() {
  const cs = getComputedStyle(document.documentElement);
  const bg = cs.getPropertyValue('--bg').trim(), acc = cs.getPropertyValue('--acc').trim();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="${bg}"/><path d="M18 5 9 27" stroke="${acc}" stroke-width="3.4" stroke-linecap="round" fill="none"/><circle cx="23" cy="25" r="3" fill="${acc}"/></svg>`;
  let link = document.querySelector<HTMLLinkElement>('link[rel=icon]');
  if (!link) document.head.appendChild((link = Object.assign(document.createElement('link'), { rel: 'icon' })));
  link.href = `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
export const ICONS: Record<string, ComponentChildren> = {
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z" />,
  cite: <path d="M7 7h4v4c0 3-1.5 5-4 6M15 7h4v4c0 3-1.5 5-4 6" />,
  words: <path d="M4 6h16M4 11h16M4 16h10" />,
  check: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4M8.5 11l2 2 3.5-3.5" /></>,
  cards: <><rect x="3" y="7" width="14" height="12" rx="2" /><path d="M7 4h12a2 2 0 0 1 2 2v9" /></>,
  plan: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  grades: <><path d="M3 9.5 12 5l9 4.5-9 4.5Z" /><path d="M7 11.5V16c3 2 7 2 10 0v-4.5" /></>,
  calc: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8.5 7h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" /></>,
  focus: <><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 2M10 3h4" /></>,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  trash: <path d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  link: <path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1" />,
  play: <path d="M8 5v14l11-7Z" />,
  pause: <path d="M8 5v14M16 5v14" />,
};
export const Icon = ({ name, size = 17 }: { name: string; size?: number }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" {...P}>{ICONS[name]}</svg>;

export function Tabs<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="tabs" role="tablist" aria-label={label}>
      {options.map(([id, text]) => <button type="button" role="tab" aria-selected={value === id} class={value === id ? 'on' : ''} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

export const Field = ({ label, children, class: cls = '' }: { label: string; children: ComponentChildren; class?: string }) => <label class={`field ${cls}`}><span>{label}</span>{children}</label>;

// ---------- toasts ----------
export const toast = (text: string) => dispatchEvent(new CustomEvent('study:toast', { detail: text }));
export function Toasts() {
  const [list, setList] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    const on = (e: Event) => {
      const id = Math.random();
      setList((l) => [...l, { id, text: String((e as CustomEvent).detail) }]);
      setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 2600);
    };
    addEventListener('study:toast', on);
    return () => removeEventListener('study:toast', on);
  }, []);
  return <div class="toasts" aria-live="polite">{list.map((t) => <div class="toast">{t.text}</div>)}</div>;
}

export async function copy(text: string, html?: string) {
  try {
    if (html && 'ClipboardItem' in window) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
    } else await navigator.clipboard.writeText(text);
    toast('Copied');
  } catch {
    toast("Couldn't copy. Select the text and copy it yourself.");
  }
}

/** "today", "in 3 days", "2 days ago" */
export const relDays = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 0 ? `in ${n} days` : `${-n} days ago`);
export const fmtDate = (iso: string) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '');
