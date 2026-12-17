/** Themes: colours (themes.css), the save point's look, the D20, and the animated background. */
import { useEffect, useState } from 'preact/hooks';
import type { Fx } from '../three/stage';
import { setFavicon } from './crystalIcon';

export type BackdropKind = 'embers' | 'space' | 'rain' | 'western' | 'summit' | 'cyberpunk' | 'anime' | 'manga' | 'realm' | 'ruins' | 'norse' | 'hollow' | 'coast' | 'subsea' | 'phosphor' | 'sandbox' | 'tundra';
export type CrystalShape = 'octa' | 'hex' | 'geode' | 'icicle' | 'cube' | 'star' | 'omega' | 'emblem' | 'ring' | 'wanted' | 'cluster' | 'bulb' | 'leaf' | 'sheriff' | 'heart' | 'sakura' | 'diamond' | 'dodeca' | 'paw' | 'pillar' | 'pylon' | 'stone';
export type ShardShape = 'octa' | 'cube' | FloaterKind;

import type { FloaterKind } from '../three/floaters';
export interface CrystalLook {
  shape: CrystalShape;
  shards: ShardShape;
  body: number;
  emissive: number;
  core: string;
  edge: number;
  light: number;
  opacity: number;
  /** only the glowing outline (terminal) */
  wire?: boolean;
  /** hand-drawn look: flat paper tones, ink outline, wobbly "boiling" pencil lines (manga) */
  sketch?: boolean;
  /** redrawn through a style filter (ASCII for the terminal, pixels for pixel-art themes…); see three/stage.ts */
  fx?: Fx;
  /** the overworld pylon taken over by the astral infection (the "astrum" secret): violet metal stand, glowing veins */
  astral?: boolean;
}

/** What the overworld pylon looks like while the astral infection is out. */
// astral-violet crystal with an orange core and cyan edges: the Astral Infection's colours
export const ASTRAL_PYLON: CrystalLook = { shape: 'pylon', shards: 'cube', body: 0x7b6cc9, emissive: 0x2a1d5c, core: '#ffa94d', edge: 0x6ff3ff, light: 0x5ff0ff, opacity: 0.9, astral: true, fx: 'pixel' };

export interface Theme {
  id: string;
  /** only for the /go link page: not in the theme menu or profile themes */
  hubOnly?: boolean;
  /** hidden from the theme menu until unlocked (Terminal: the Konami code; Sunlit Realm: visit /go signed in) */
  secret?: boolean;
  name: string;
  blurb: string;
  swatch: [string, string, string];
  metaColor: string;
  crystal: CrystalLook;
  die: { body: number; edge: number; num: string };
  backdrop: { kind: BackdropKind; colors: string[] };
}

export const THEMES: Theme[] = [
  {
    id: 'crimson', name: 'Crimson', blurb: 'Maroon. Embers, spark trails, hold to swirl', swatch: ['#0b0406', '#a11d3b', '#d9445f'], metaColor: '#0b0406',
    crystal: { shape: 'octa', shards: 'octa', body: 0x9e1730, emissive: 0x3a0010, core: '#ffc2cc', edge: 0xffb0bf, light: 0xd9445f, opacity: 0.93},
    die: { body: 0x5c0f22, edge: 0xd9445f, num: '#ffd6de' },
    backdrop: { kind: 'embers', colors: ['#ff7a90', '#d9445f', '#a11d3b'] },
  },
  {
    id: 'aliensea', name: 'Alien Sea', blurb: 'Sunny alien shallows. Coral, bubbles, little big-eyed fish', swatch: ['#06384a', '#2fc4cf', '#ffcf6a'], metaColor: '#06384a',
    crystal: { shape: 'cluster', shards: 'bubble', body: 0x2bd4c4, emissive: 0x053a40, core: '#ffe08a', edge: 0xbffcf4, light: 0x2fc4cf, opacity: 0.85, fx: 'water' },
    die: { body: 0x0b4a5c, edge: 0x2fc4cf, num: '#ffe08a' },
    backdrop: { kind: 'subsea', colors: ['#2fc4cf', '#7ff6ff', '#ff7aa8'] },
  },
  {
    id: 'void', name: 'Void', blurb: 'Deep space. Constellations, supernovas, a UFO', swatch: ['#07040f', '#8a5cf6', '#c9a6ff'], metaColor: '#07040f',
    crystal: { shape: 'geode', shards: 'asteroid', body: 0x7b45e6, emissive: 0x1e0a4a, core: '#efe2ff', edge: 0xd9c2ff, light: 0xb18cff, opacity: 0.9 },
    die: { body: 0x2a1770, edge: 0xb18cff, num: '#f0e6ff' },
    backdrop: { kind: 'space', colors: ['#ffffff', '#d9c2ff', '#8a5cf6'] },
  },
  {
    id: 'western', name: 'Western', blurb: 'Golden fields at sundown. Tumbleweeds, bottles on a fence, a six-shooter', swatch: ['#160b04', '#e8782a', '#ffc14a'], metaColor: '#160b04',
    crystal: { shape: 'sheriff', shards: 'bullet', body: 0xe3a23a, emissive: 0x3a1a00, core: '#fff0c2', edge: 0xffe2a0, light: 0xff9a3c, opacity: 0.95, fx: 'sepia' },
    die: { body: 0x5a2a10, edge: 0xffa040, num: '#ffe9c4' },
    backdrop: { kind: 'western', colors: ['#ffc14a', '#e8782a', '#b5441b'] },
  },
  {
    id: 'cyberpunk', name: 'Cyberpunk', blurb: 'Neon city. Rain, flying cars, glitches', swatch: ['#07060d', '#00f0ff', '#f5e400'], metaColor: '#07060d',
    crystal: { shape: 'cube', shards: 'cube', body: 0xf5e400, emissive: 0x2a2600, core: '#00f0ff', edge: 0x00f0ff, light: 0x00f0ff, opacity: 0.7, fx: 'glitch' },
    die: { body: 0x14142e, edge: 0x00f0ff, num: '#f5e400' },
    backdrop: { kind: 'cyberpunk', colors: ['#f5e400', '#00f0ff', '#ff2a6d'] },
  },
  {
    id: 'anime', name: 'Anime', blurb: 'Sakura dusk. Petals, rim-lit clouds, a little train', swatch: ['#0e0a1f', '#b69cff', '#ff8fb7'], metaColor: '#0e0a1f',
    crystal: { shape: 'sakura', shards: 'petal', body: 0xe8669a, emissive: 0x3a0a22, core: '#fff4c2', edge: 0xffe0ee, light: 0xff8fb7, opacity: 0.9, fx: 'cel' },
    die: { body: 0x2a1f4a, edge: 0xff8fb7, num: '#ffe0ee' },
    backdrop: { kind: 'anime', colors: ['#ffa6c9', '#ffe3ee', '#fff4c2'] },
  },
  {
    id: 'manga', name: 'Manga', blurb: 'Ink on paper. Screentone, line art, sound effects', swatch: ['#ece6da', '#6b645a', '#1d1a16'], metaColor: '#ece6da',
    crystal: { shape: 'diamond', shards: 'inkstar', body: 0xf3eee4, emissive: 0x000000, core: '#1d1a16', edge: 0x1d1a16, light: 0xffffff, opacity: 1, sketch: true, fx: 'halftone' },
    die: { body: 0xf3eee4, edge: 0x1d1a16, num: '#1d1a16' },
    backdrop: { kind: 'manga', colors: ['#1d1a16'] },
  },
  {
    id: 'underground', name: 'Underground', blurb: 'Purple ruins. Vines, red leaves, a glowing save star', swatch: ['#160a22', '#5d3383', '#ffd84a'], metaColor: '#160a22',
    crystal: { shape: 'star', shards: 'sparkle', body: 0xffd84a, emissive: 0x8a6400, core: '#fff7c8', edge: 0xfff3a6, light: 0xffd84a, opacity: 1, fx: 'bits' },
    die: { body: 0x2f1745, edge: 0xffd84a, num: '#fff3a6' },
    backdrop: { kind: 'ruins', colors: ['#ffd84a', '#5d3383'] },
  },
  {
    id: 'ragnarok', name: 'Ragnarök', blurb: 'A frozen Norse forest. Draugr in the trees, a frost axe', swatch: ['#0b1622', '#7fd3ff', '#c4161c'], metaColor: '#0b1622',
    crystal: { shape: 'omega', shards: 'iceshard', body: 0xb31d1a, emissive: 0x2a0000, core: '#e0262d', edge: 0x4a0808, light: 0xff4436, opacity: 1 },
    die: { body: 0x1b2420, edge: 0xc4161c, num: '#e8e2d6' },
    backdrop: { kind: 'norse', colors: ['#c4161c', '#7fd3ff'] },
  },
  {
    id: 'hollow', name: 'Undercity', blurb: 'A rainy city deep underground. Lanterns, glowing bugs, a bench', swatch: ['#060a16', '#9ad7ff', '#e6ecf5'], metaColor: '#060a16',
    crystal: { shape: 'emblem', shards: 'glowbug', body: 0xf4f8ff, emissive: 0x3a4a66, core: '#9ad7ff', edge: 0xffffff, light: 0x9ad7ff, opacity: 0.85, fx: 'ink' },
    die: { body: 0x101c31, edge: 0xe6ecf5, num: '#e6ecf5' },
    backdrop: { kind: 'hollow', colors: ['#9ad7ff', '#eef4ff'] },
  },
  {
    id: 'neoncoast', name: 'Afterglow', blurb: 'Sunset beach city. Palms, a coast road, six stars', swatch: ['#2a0f4a', '#ff8a3d', '#ff4f9a'], metaColor: '#2a0f4a',
    crystal: { shape: 'wanted', shards: 'moneybag', body: 0xff4f9a, emissive: 0x40102a, core: '#ffd08a', edge: 0x3fe0d0, light: 0xff7a59, opacity: 0.9, fx: 'vhs' },
    die: { body: 0x2a0f4a, edge: 0xff4f9a, num: '#ffd08a' },
    backdrop: { kind: 'coast', colors: ['#ff4f9a', '#ff8a3d', '#3fe0d0'] },
  },
  {
    id: 'lightbulb', name: 'Phosphor', blurb: 'A pixel hill at night. Craters, a tower of light, one warm bulb', swatch: ['#0a0612', '#7a6cf0', '#ffd77a'], metaColor: '#0a0612',
    crystal: { shape: 'bulb', shards: 'pixel', body: 0xffe27a, emissive: 0x8a6812, core: '#fffbe8', edge: 0xffffff, light: 0xffd77a, opacity: 0.65, fx: 'pixel' },
    die: { body: 0x221a5c, edge: 0xa99cff, num: '#ffd77a' },
    backdrop: { kind: 'phosphor', colors: ['#b9b2ff', '#6a5cd8', '#ffd77a'] },
  },
  {
    id: 'realm', name: 'Sunlit Realm', blurb: 'Golden meadows under a big sky. Old broken pillars, drifting light', swatch: ['#17283a', '#e8b04a', '#7fc77a'], metaColor: '#17283a', secret: true,
    crystal: { shape: 'pillar', shards: 'leaf', body: 0xf3d48a, emissive: 0x4a3008, core: '#fff3c4', edge: 0xfff6dc, light: 0xffc85a, opacity: 0.9 },
    die: { body: 0x2a3a2a, edge: 0xe8b04a, num: '#fff3c4' },
    backdrop: { kind: 'realm', colors: ['#ffd27a', '#7fc77a', '#e8b04a'] },
  },
  {
    id: 'summit', name: 'Summit', blurb: 'A pixel mountain at sunset. A cloud sea, a campfire cove, strawberries, and a shadow that follows you', swatch: ['#150818', '#c23a6e', '#ff8fb3'], metaColor: '#1a1233',
    crystal: { shape: 'heart', shards: 'feather', body: 0xd6336c, emissive: 0x3a0820, core: '#ffd1e3', edge: 0xffb3cf, light: 0xff5c96, opacity: 0.8, fx: 'pixel' },
    die: { body: 0x2c1036, edge: 0xff5c96, num: '#ffd1e3' },
    backdrop: { kind: 'summit', colors: ['#ff5c96', '#a14fd0', '#ffd1e3'] },
  },
  {
    id: 'overworld', name: 'Overworld', blurb: 'A pixel world at dusk. Dig up blocks, catch a falling star, a slime hops by', swatch: ['#0d1822', '#5fbf3a', '#b8f06a'], metaColor: '#0d1822',
    crystal: { shape: 'pylon', shards: 'cube', body: 0x2fc455, emissive: 0x0d6a26, core: '#d8ffb0', edge: 0xc8ff8a, light: 0x6fcf4a, opacity: 0.88, fx: 'pixel' },
    die: { body: 0x1a2a1c, edge: 0x6fcf4a, num: '#d8ffb0' },
    backdrop: { kind: 'sandbox', colors: ['#6fcf4a', '#e8c04a', '#7fb8ff'] },
  },
  {
    id: 'astral', name: 'Astral Infection', secret: true, blurb: 'The pixel world after the meteor. Grey-mauve ground, cyan veins, dark monoliths', swatch: ['#141224', '#ff9a45', '#5fe8ff'], metaColor: '#141224',
    crystal: ASTRAL_PYLON,
    die: { body: 0x1c1a2c, edge: 0x5fe8ff, num: '#ffb35a' },
    backdrop: { kind: 'sandbox', colors: ['#ff9a45', '#5fe8ff', 'astral'] },
  },
  {
    id: 'frostfell', name: 'Frostfell', blurb: 'Snowy peaks under the northern lights, a dragon on the wind. Click to shout', swatch: ['#0c1213', '#5ee0b4', '#e3d3ad'], metaColor: '#0c1213',
    crystal: { shape: 'stone', shards: 'runestone', body: 0x5d6866, emissive: 0x0a1a16, core: '#6ff0c4', edge: 0x2a3634, light: 0x5ee0b4, opacity: 1, fx: 'frost' },
    die: { body: 0x1a2422, edge: 0x5ee0b4, num: '#e3d3ad' },
    backdrop: { kind: 'tundra', colors: ['#5ee0b4', '#e3d3ad'] },
  },
  {
    id: 'terminal', name: 'Terminal', secret: true, blurb: 'Green on black. Code rain, hidden messages', swatch: ['#020a04', '#1fcf5f', '#47ff86'], metaColor: '#020a04',
    crystal: { shape: 'dodeca', shards: 'bits', body: 0x3fb46a, emissive: 0x05200f, core: '#47ff86', edge: 0x47ff86, light: 0x47ff86, opacity: 0.95, fx: 'ascii' },
    die: { body: 0x021a0a, edge: 0x47ff86, num: '#47ff86' },
    backdrop: { kind: 'rain', colors: ['#47ff86', '#1fcf5f'] },
  },
];

const KEY = 'samoilov:theme';
/** Retired themes and the ones that replaced them (saved choices keep working). */
export const RENAMED: Record<string, string> = { abyss: 'aliensea', frost: 'ragnarok', synthwave: 'neoncoast', lofi: 'realm', catnap: 'realm', autumn: 'western' };
export const themeById = (id: string | null) => THEMES.find((t) => t.id === (id && RENAMED[id] ? RENAMED[id] : id)) ?? THEMES[0];

let current = themeById(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null);

// ---- secret themes (Terminal: unlocked with the Konami code, remembered on this device and on your account) ----
const UNLOCKED = 'samoilov:unlocked-themes';
const readUnlocked = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(UNLOCKED) ?? '[]'));
  } catch {
    return new Set();
  }
};
let unlocked = typeof localStorage !== 'undefined' ? readUnlocked() : new Set<string>();
// anyone already using a secret theme keeps it
if (current.secret && !unlocked.has(current.id)) {
  unlocked.add(current.id);
  try { localStorage.setItem(UNLOCKED, JSON.stringify([...unlocked])); } catch { /* blocked */ }
}
const menuListeners = new Set<() => void>();
export const isUnlocked = (id: string) => unlocked.has(id);
/** Returns true the first time (newly unlocked). */
export function unlockTheme(id: string): boolean {
  if (unlocked.has(id)) return false;
  unlocked.add(id);
  try { localStorage.setItem(UNLOCKED, JSON.stringify([...unlocked])); } catch { /* blocked */ }
  menuListeners.forEach((l) => l());
  return true;
}
/** Themes you can pick: not the /go-only ones, and secret ones only once unlocked. */
export const menuThemes = () => THEMES.filter((t) => !t.hubOnly && (!t.secret || unlocked.has(t.id)));
// "astrum" on the Overworld: once the meteor has hit and the infection has had a moment to spread, the site
// switches to the Astral Infection theme (unlocking it in the Vault). "astrum" again there cleanses it: back to
// the Overworld.
if (typeof window !== 'undefined')
  addEventListener('samoilov:astral', (e) => {
    if ((e as CustomEvent<boolean>).detail && shown().id === 'overworld') {
      const fresh = unlockTheme('astral');
      dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'astral' })); // (signed in only; see badges.ts)
      setTimeout(() => {
        if (shown().id !== 'overworld') return; // they moved on
        setTheme('astral');
        dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: fresh ? 'Secret theme unlocked: Astral Infection' : 'Astral Infection', body: fresh ? 'It’s yours now, in the Vault. Type “astrum” again to cleanse it.' : 'Type “astrum” again to cleanse it.', icon: '✦' } }));
      }, 3200);
    }
  });
if (typeof window !== 'undefined') addEventListener('samoilov:cleanse', () => shown().id === 'astral' && setTheme('overworld'));
export function useMenuThemes(): Theme[] {
  const [, bump] = useState(0);
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    menuListeners.add(l);
    return () => void menuListeners.delete(l);
  }, []);
  return menuThemes();
}
const listeners = new Set<(t: Theme) => void>();

/** Astral Infection has no app icons of its own: it uses the Overworld's. */
const iconId = (t: Theme) => (t.id === 'astral' ? 'overworld' : t.id);

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t.id;
  setFavicon(t);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.metaColor);
  // "Add to home screen" copies the icon at that moment: point it at this theme's gem
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute('href', `/images/touch/${iconId(t)}-180.png`);
  document.querySelector('link[rel="manifest"]')?.setAttribute('href', `/manifests/${iconId(t)}.webmanifest`);
  // Safari doesn't repaint gradient text (background-clip: text) when the colour variables change:
  // nudge every gradient headline so it picks up the new theme's colours
  requestAnimationFrame(() =>
    document.querySelectorAll<HTMLElement>('.grad').forEach((el) => {
      el.style.backgroundImage = 'none';
      void el.offsetWidth;
      el.style.backgroundImage = '';
    }),
  );
}

/** Someone's public page shows in the theme they chose, without changing yours. null = back to yours. */
let preview: Theme | null = null;
const shown = () => preview ?? current;

export function setTheme(id: string) {
  current = themeById(id);
  preview = null; // picking a theme yourself ends any preview
  localStorage.setItem(KEY, current.id);
  // "Theme hopper" badge: tried every theme
  try {
    const tried = new Set<string>((JSON.parse(localStorage.getItem('samoilov:themes-tried') ?? '[]') as string[]).map((id) => RENAMED[id] ?? id));
    tried.add(current.id);
    localStorage.setItem('samoilov:themes-tried', JSON.stringify([...tried]));
    if (THEMES.filter((t) => !t.hubOnly && !t.secret).every((t) => tried.has(t.id))) dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'theme-hopper' }));
  } catch {
    /* storage full or blocked: no badge */
  }
  applyTheme(current);
  listeners.forEach((l) => l(current));
}

/** Games a theme is a nod to: their info page (not the companion) shows in that theme. Matched by name, so it
 *  works for Steam and console (IGDB) pages alike. */
const GAME_THEMES: [RegExp, string][] = [
  [/^cyberpunk 2077\b/i, 'cyberpunk'],
  [/^god of war\b/i, 'ragnarok'],
  [/^hollow knight\b/i, 'hollow'],
  [/^celeste$/i, 'summit'],
  [/^terraria$/i, 'overworld'],
  [/skyrim/i, 'frostfell'],
  [/^red dead redemption\b/i, 'western'],
  [/^(undertale|deltarune)\b/i, 'underground'],
  [/^subnautica\b/i, 'aliensea'],
  [/^(grand theft auto|gta)\b/i, 'neoncoast'],
  [/^oneshot\b/i, 'lightbulb'],
];

export function themeForGame(name: string): string | null {
  const n = name.trim();
  return GAME_THEMES.find(([re]) => re.test(n))?.[1] ?? null;
}

export function previewTheme(id: string | null, accent?: string) {
  let next = id ? themeById(id) : null;
  // a custom accent colour also recolours the background scene
  if (next && accent) next = { ...next, backdrop: { ...next.backdrop, colors: [accent, ...next.backdrop.colors.slice(1)] } };
  const key = (t: Theme | null) => (t ? t.id + t.backdrop.colors.join() : null);
  if (key(next) === key(preview)) return;
  preview = next;
  applyTheme(shown());
  listeners.forEach((l) => l(shown()));
}

export const getTheme = () => shown();

export const PEEK_EVENT = 'samoilov:theme-peek';

/**
 * Colour-only preview while you hover a theme in the menu: swaps the CSS colours, hides the animated
 * background (html.theme-peek), and changes nothing else. null puts the real theme back.
 */
export function peekTheme(id: string | null) {
  const root = document.documentElement;
  // the home page's save point takes the previewed theme's gem too
  dispatchEvent(new CustomEvent(PEEK_EVENT, { detail: id }));
  if (!id) {
    root.dataset.theme = shown().id;
    root.classList.remove('theme-peek');
    return;
  }
  root.dataset.theme = themeById(id).id;
  root.classList.toggle('theme-peek', id !== shown().id);
}

export function useTheme(): Theme {
  const [t, set] = useState(shown());
  useEffect(() => {
    listeners.add(set);
    set(shown()); // it may have changed between render and subscribing (e.g. leaving a public page)
    return () => void listeners.delete(set);
  }, []);
  return t;
}
