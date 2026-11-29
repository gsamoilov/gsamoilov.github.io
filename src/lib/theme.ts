/** Themes: colours (themes.css), the save point's look, the D20, and the animated background. */
import { useEffect, useState } from 'preact/hooks';

export type BackdropKind = 'embers' | 'bubbles' | 'fireflies' | 'stars' | 'snow' | 'rain';
export type CrystalShape = 'octa' | 'hex' | 'geode' | 'icicle';
export type ShardShape = 'octa' | 'sphere' | 'tetra' | 'cube';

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
}

export interface Theme {
  id: string;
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
    id: 'crimson', name: 'Crimson', blurb: 'Maroon, a garnet save point and drifting embers', swatch: ['#0b0406', '#a11d3b', '#d9445f'], metaColor: '#0b0406',
    crystal: { shape: 'octa', shards: 'octa', body: 0x9e1730, emissive: 0x3a0010, core: '#ffc2cc', edge: 0xffb0bf, light: 0xd9445f, opacity: 0.93 },
    die: { body: 0x5c0f22, edge: 0xd9445f, num: '#ffd6de' },
    backdrop: { kind: 'embers', colors: ['#ff7a90', '#d9445f', '#a11d3b'] },
  },
  {
    id: 'abyss', name: 'Abyss', blurb: 'Deep sea, a sapphire and rising bubbles', swatch: ['#030a10', '#1f8fd1', '#3fd6e8'], metaColor: '#030a10',
    crystal: { shape: 'octa', shards: 'sphere', body: 0x1f6fd1, emissive: 0x062040, core: '#c8f1ff', edge: 0xa8e6ff, light: 0x3fc8e6, opacity: 0.88 },
    die: { body: 0x0b2f55, edge: 0x3fc8e6, num: '#d6f6ff' },
    backdrop: { kind: 'bubbles', colors: ['#7fe6ff', '#3fc8e6', '#1f8fd1'] },
  },
  {
    id: 'grove', name: 'Grove', blurb: 'Night forest, an emerald and fireflies', swatch: ['#040a06', '#2fae6a', '#8be8ad'], metaColor: '#040a06',
    crystal: { shape: 'hex', shards: 'tetra', body: 0x1f9a55, emissive: 0x05301a, core: '#d6ffe4', edge: 0xb5ffd0, light: 0x57d68c, opacity: 0.9 },
    die: { body: 0x0f4a26, edge: 0x57d68c, num: '#e0ffe9' },
    backdrop: { kind: 'fireflies', colors: ['#f4ff9a', '#b6f5a0', '#57d68c'] },
  },
  {
    id: 'void', name: 'Void', blurb: 'Deep space, an amethyst geode and stars', swatch: ['#07040f', '#8a5cf6', '#c9a6ff'], metaColor: '#07040f',
    crystal: { shape: 'geode', shards: 'cube', body: 0x7b45e6, emissive: 0x1e0a4a, core: '#efe2ff', edge: 0xd9c2ff, light: 0xb18cff, opacity: 0.9 },
    die: { body: 0x2a1770, edge: 0xb18cff, num: '#f0e6ff' },
    backdrop: { kind: 'stars', colors: ['#ffffff', '#d9c2ff', '#8a5cf6'] },
  },
  {
    id: 'frost', name: 'Frost', blurb: 'Winter night, an ice spike and snowfall', swatch: ['#070b12', '#6fa7e6', '#eef8ff'], metaColor: '#070b12',
    crystal: { shape: 'icicle', shards: 'octa', body: 0xcfe8ff, emissive: 0x0a2340, core: '#ffffff', edge: 0xffffff, light: 0xa9d6ff, opacity: 0.72 },
    die: { body: 0x2a4a75, edge: 0xa9d6ff, num: '#eef7ff' },
    backdrop: { kind: 'snow', colors: ['#ffffff', '#d5e8ff'] },
  },
  {
    id: 'terminal', name: 'Terminal', blurb: 'Green on black, a wireframe and code rain', swatch: ['#020a04', '#1fcf5f', '#47ff86'], metaColor: '#020a04',
    crystal: { shape: 'octa', shards: 'cube', body: 0x02140a, emissive: 0x001a08, core: '#47ff86', edge: 0x47ff86, light: 0x47ff86, opacity: 0.35, wire: true },
    die: { body: 0x021a0a, edge: 0x47ff86, num: '#47ff86' },
    backdrop: { kind: 'rain', colors: ['#47ff86', '#1fcf5f'] },
  },
];

const KEY = 'samoilov:theme';
export const themeById = (id: string | null) => THEMES.find((t) => t.id === id) ?? THEMES[0];

let current = themeById(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null);
const listeners = new Set<(t: Theme) => void>();

export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t.id;
  void import('./crystalIcon').then((m) => m.setFavicon(t));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.metaColor);
}

export function setTheme(id: string) {
  current = themeById(id);
  localStorage.setItem(KEY, current.id);
  applyTheme(current);
  listeners.forEach((l) => l(current));
}

export const getTheme = () => current;

export function useTheme(): Theme {
  const [t, set] = useState(current);
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  return t;
}
