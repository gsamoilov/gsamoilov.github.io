/**
 * Site badges as line icons (one stroke style, the text colour), so they look the same everywhere: the old
 * glyphs mixed symbols and emoji, and emoji came out full colour on Macs and phones.
 */
export const D: Record<string, string> = {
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
  // Round 65: one per theme
  'over-overkill': 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM6 10c4 0 8 3 12 6M6.5 15c3-3 7-5 11-6M9.5 9.5l5 5M14.5 9.5l-5 5',
  'unrelenting-force': 'M3 12h2M8 8a6 6 0 0 1 0 8M12 5.5a9 9 0 0 1 0 13M16 3a12 12 0 0 1 0 18',
  'close-encounter': 'M3 13c0-2 4-3.5 9-3.5s9 1.5 9 3.5-4 3.5-9 3.5-9-1.5-9-3.5zM8 10a4 4 0 0 1 8 0M7.5 20 9 16.5M16.5 20 15 16.5M12 20.5v-4',
  liftoff: 'M12 2c3 2.5 4 6 4 10l-1.5 4h-5L8 12c0-4 1-7.5 4-10zM8 12l-3 3v3l3.5-2M16 12l3 3v3l-3.5-2M12 8.5h.01M10.5 19l1.5 3 1.5-3',
  wish: 'M17 3l1.2 2.8L21 7l-2.8 1.2L17 11l-1.2-2.8L13 7l2.8-1.2zM13 11 3 21M10 9 4 15M15 14l-5 5',
  scatter: 'M2 19c6 2 14 2 20 0M3 8.5l3 2 3-2M13 4.5l3 2 3-2M9 13l2.5 1.7L14 13',
  determined: 'M5 5h4v1h2v2h2V6h2V5h4v1h1v5h-1v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H4V6h1z',
  'draugr-slayer': 'M6 21 16 4M14 3.5c2.5-.5 5.5.5 7 3-2 1.8-4.8 2.5-7.3 1.8M5 5v5M2.5 7.5h5',
  rested: 'M4 13h16M5 13v6M19 13v6M5 16h14M6 13V8c0-2 2-3 3.5-2 1 .7 1.5 2 2.5 2s1.5-1.3 2.5-2c1.5-1 3.5 0 3.5 2v5',
  'most-wanted': 'M7 18v-6a5 5 0 0 1 10 0v6M5 18h14v3H5zM12 2v2M4.5 5.5 6 7M19.5 5.5 18 7M12 10v4',
  moth: 'M12 7v12M12 7l-2-4M12 7l2-4M12 10C9 6 4 5 3 7s2 6 9 6M12 10c3-4 8-5 9-3s-2 6-9 6M12 13c-3 1-6 3-5 5s4 0 5-2M12 13c3 1 6 3 5 5s-4 0-5-2',
  birdwatcher: 'M6.5 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM17.5 12a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM10 15.5h4M3 15V8l2-3h3l1 3v5M21 15V8l-2-3h-3l-1 3v5',
  'shadow-boxing': 'M8 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 8v7l-2 5M8 15l2 5M8 10l3 2M16 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM16 8v7l2 5M16 15l-2 5M16 10l-3 2',
  'eye-beaten': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM4 4l16 16',
  devourer: 'M6 6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM10.5 11a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM16 13a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM4.5 6 3 3.5M7.5 6 9 3.5M18.5 15.5h2.5',
  // a firework burst: straight rays only (the old curved arms read as a swastika)
  firestorm: 'M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 3.5v3.5M12 17v3.5M3.5 12H7M17 12h3.5M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18',
  salvager: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 7v14M8.5 10h7M5 13a7 8 0 0 0 14 0M3.5 14.5 5 13l1.5 1.5M17.5 14.5 19 13l1.5 1.5',
  root: 'M4 4h16v16H4zM7.5 9l3 3-3 3M12.5 15h4',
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
