/**
 * Site badges as line icons (one stroke style, the text colour), so they look the same everywhere: the old
 * glyphs mixed symbols and emoji, and emoji came out full colour on Macs and phones.
 */
const D: Record<string, string> = {
  owner: 'M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z',
  mod: 'M5 21V4M5 4h11l-2 4 2 4H5',
  nat20: 'M12 2.5 20.5 7.5v9L12 21.5 3.5 16.5v-9zM12 8.8l4.6 7.4H7.4zM12 2.5v6.3M3.5 7.5 12 8.8l8.5-1.3M3.5 7.5l3.9 8.7M3.5 16.5h3.9M12 21.5l-4.6-5.3M20.5 7.5l-3.9 8.7M20.5 16.5h-3.9M12 21.5l4.6-5.3',
  'theme-hopper': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 3a9 9 0 0 1 0 18',
  'save-made': 'M12 2 19 9l-7 13L5 9zM5 9h14M9 9l3 13 3-13',
  'all-platforms': 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3',
  'note-taker': 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
  'deal-hunter': 'M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM8 8h.01',
  quester: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01',
  curator: 'm12 3 2.7 5.6 6.1.8-4.4 4.3 1.1 6.1L12 17l-5.5 2.8 1.1-6.1-4.4-4.3 6.1-.8z',
  personalized: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',
  perfectionist: 'M12 2.5l2.6 2 3.2-.3.9 3.1 2.8 1.6-1.2 3 1.2 3-2.8 1.6-.9 3.1-3.2-.3-2.6 2-2.6-2-3.2.3-.9-3.1-2.8-1.6 1.2-3-1.2-3 2.8-1.6.9-3.1 3.2.3zM8.5 12l2.5 2.5 4.5-5',
  veteran: 'M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9',
  'wiki-reader': 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM4 19.5v-15',
  explorer: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5 13.5 13.5 8.5 15.5 10.5 10.5z',
  glitched: 'M13 2 4 14h7l-1 8 9-12h-7z',
  snack: 'M3 12c3-5 9-6 13-2l5-3v10l-5-3c-4 4-10 3-13-2zM8 11h.01',
  'night-owl': 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  konami: 'M12 19V5M5 12l7-7 7 7',
  sharpshooter: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 1v4M12 19v4M1 12h4M19 12h4',
  // a meteor with a couple of craters, three streaks behind
  astral: 'M15 4.8a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4zM13.6 7.8h.01M16.4 10.2h.01M12 12 4 20M11.2 8.8 5.5 14.5M15.2 13.2 9.5 18.9',
  // the sun coming up over the horizon
  realm: 'M3 17.5h18M7 17.5a5 5 0 0 1 10 0M12 6.5v3M5.6 10.9l1.8 1.4M18.4 10.9l-1.8 1.4M2.5 14h2M19.5 14h2',
  'golden-berry': 'M12 7c4.5 0 7 2.5 6 6.5S14.5 21 12 21s-5-3.5-6-7.5S7.5 7 12 7zM9 3l3 4 3-4M10 12h.01M14 12h.01M12 15.5h.01',
};

/** The same line symbols as bio emojis (:nat20:, :trophy:…): every badge's, plus a few general ones. */
export const SYMBOLS: Record<string, string> = {
  ...Object.fromEntries(Object.entries(D).map(([k, d]) => [k.replace(/-/g, '_'), d])),
  trophy: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
  flame: 'M12 22c4 0 7-3 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4 3 7 7 7z',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  controller: 'M6 6h12a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4zM7 10v4M5 12h4M15.5 11h.01M17.5 13h.01',
  skull: 'M12 3a8 8 0 0 0-8 8c0 3 1.5 5 3.5 6v3h9v-3c2-1 3.5-3 3.5-6a8 8 0 0 0-8-8zM9 11h.01M15 11h.01M10 20v-2M14 20v-2',
  sword: 'M14.5 3H21v6.5L9 21.5 2.5 15zM5 13l6 6M3 21l3-3',
};

export function SymbolSvg({ d, class: cls }: { d: string; class?: string }) {
  return (
    <svg class={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}

export function BadgeIcon({ id, fallback }: { id: string; fallback?: string }) {
  const d = D[id];
  if (!d) return <span class="badge-glyph">{fallback ?? '?'}</span>;
  return <SymbolSvg d={d} class="badge-svg" />;
}
