// Small shared pieces for /study: the logo, icons, tabs, toasts, copying.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export const Wordmark = () => <span class="word"><span class="acc">/</span>study<span class="acc">.</span></span>;

/** The "/s." mark, drawn as paths so it needs no font. */
export const markSvg = (bg: string, acc: string, ink: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="1" fill="${bg}"/>` +
  `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M11 6 5 26" stroke="${acc}" stroke-width="3"/>` +
  `<path d="M21 14.6c-.8-1.3-2.1-1.9-3.6-1.9-2 0-3.4 1-3.4 2.6 0 3.6 7.2 2 7.2 5.8 0 1.7-1.6 2.9-3.8 2.9-1.8 0-3.2-.8-3.9-2.1" stroke="${ink}" stroke-width="2.6"/></g>` +
  `<circle cx="26.2" cy="24.4" r="2.1" fill="${acc}"/></svg>`;

/** The browser tab icon in the current theme's colours. */
export function paintFavicon() {
  const cs = getComputedStyle(document.documentElement);
  const v = (n: string) => cs.getPropertyValue(n).trim();
  let link = document.querySelector<HTMLLinkElement>('link[rel=icon]');
  if (!link) document.head.appendChild((link = Object.assign(document.createElement('link'), { rel: 'icon' })));
  link.href = `data:image/svg+xml,${encodeURIComponent(markSvg(v('--bg'), v('--acc'), v('--ink')))}`;
}

const P = { fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } as const;
export const ICONS: Record<string, ComponentChildren> = {
  home: <path d="M4 11 12 4l8 7v9h-5v-6H9v6H4Z" />,
  cite: <path d="M7 7h4v4c0 3-1.5 5-4 6M15 7h4v4c0 3-1.5 5-4 6" />,
  essay: <path d="M4 6h16M4 11h16M4 16h10" />,
  cards: <><rect x="3" y="7" width="14" height="12" rx="2" /><path d="M7 4h12a2 2 0 0 1 2 2v9" /></>,
  plan: <><rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>,
  grades: <><path d="M3 9.5 12 5l9 4.5-9 4.5Z" /><path d="M7 11.5V16c3 2 7 2 10 0v-4.5" /></>,
  calc: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8.5 7h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" /></>,
  focus: <><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 2M10 3h4" /></>,
  convert: <path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4" />,
  save: <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  trash: <path d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  plus: <path d="M12 5v14M5 12h14" />,
  link: <path d="M10 14a4 4 0 0 0 5.6 0l3-3a4 4 0 0 0-5.6-5.6l-1 1M14 10a4 4 0 0 0-5.6 0l-3 3a4 4 0 0 0 5.6 5.6l1-1" />,
  play: <path d="M8 5v14l11-7Z" />,
  pencil: <><path d="M15.5 4.5l4 4L8 20H4v-4Z" /><path d="M13 7l4 4" /></>,
  ok: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  copy: <><rect x="8" y="8" width="12" height="12" rx="1.5" /><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4 4" /></>,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  next: <path d="M5 12h14M13 6l6 6-6 6" />,
  shuffle: <path d="M4 7h3.5c4 0 5 10 9 10H20M4 17h3.5c1.6 0 2.7-1.6 3.6-3.5M13 10.5C13.9 8.6 15 7 16.5 7H20M17 4l3 3-3 3M17 14l3 3-3 3" />,
  reset: <><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4 4v4h4" /></>,
  up: <path d="M6 15l6-6 6 6" />,
  down: <path d="M6 9l6 6 6-6" />,
  books: <><path d="M5 4h4v16H5zM10 4h4v16h-4z" /><path d="m15.5 5.2 3.8-1 3 15.5-3.8 1z" /></>,
  star: <path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 17l-5.2 2.7 1-5.9-4.3-4.1 5.9-.8Z" />,
  eye: <><path d="M2.5 12C5 7.8 8.2 5.8 12 5.8s7 2 9.5 6.2c-2.5 4.2-5.7 6.2-9.5 6.2S5 16.2 2.5 12Z" /><circle cx="12" cy="12" r="2.8" /></>,
  eyeoff: <path d="M8.5 18.3A12 12 0 0 1 2.5 12c2.5-4.2 5.7-6.2 9.5-6.2q1.5 0 2.9.4M18 7.9a14 14 0 0 1 3.5 4.1c-2.5 4.2-5.7 6.2-9.5 6.2M18 4 7 20" />,
  folder: <path d="M3.5 6h6l2 2.5h9V19h-17Z" />,
  slider: <><path d="M3 8h9M17 8h4M3 16h3M11 16h10" /><circle cx="14.5" cy="8" r="2.5" /><circle cx="8.5" cy="16" r="2.5" /></>,
  points: <><path d="M3 19C9 19 9 5 21 5" /><path d="M4 5l16 14" /><circle cx="12" cy="12" r="2.6" fill="currentColor" /></>,
  minus: <path d="M5 12h14" />,
  out: <path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" />,
  erase: <path d="M20 6H9l-5 6 5 6h11ZM16 10l-4 4M12 10l4 4" />,
  pause: <path d="M8 5v14M16 5v14" />,
};
/** A square button that's just an icon; the label shows as a tooltip and is read out by screen readers. */
export const IconBtn = ({ icon, label, onClick, disabled, primary, on }: { icon: string; label: string; onClick?: () => void; disabled?: boolean; primary?: boolean; on?: boolean }) => (
  <button type={onClick ? 'button' : 'submit'} class={`icon-btn${primary ? ' primary' : ''}${on ? ' on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={onClick} disabled={disabled}><Icon name={icon} /></button>
);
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
  return <div class="toasts" aria-live="polite">{list.map((t) => <div class="toast" key={t.id}>{t.text}</div>)}</div>;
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
