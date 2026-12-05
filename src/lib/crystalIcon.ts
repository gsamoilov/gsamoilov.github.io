/** 2D icon of a theme's save point: used for the favicon and the top-bar logo. */
import type { CrystalShape, Theme } from './theme';

const OUTLINES: Partial<Record<CrystalShape, string>> = {
  octa: '32,3 49,32 32,61 15,32',
  hex: '32,3 46,15 46,49 32,61 18,49 18,15',
  geode: '32,4 50,17 53,40 34,60 13,47 12,22',
  icicle: '32,2 41,34 32,62 23,34',
  cube: '32,4 56,18 56,46 32,60 8,46 8,18',
  star: '32,2 39,25 62,32 39,39 32,62 25,39 2,32 25,25',
  diamond: '12,24 22,12 42,12 52,24 32,58',
  dodeca: '32,4 58,23 48,56 16,56 6,23',
};

const ell = (cx: number, cy: number, rx: number, ry: number) => `M${cx - rx},${cy}a${rx},${ry} 0 1,0 ${rx * 2},0a${rx},${ry} 0 1,0 ${-rx * 2},0Z`;
const sakuraPath = () => {
  let d = '';
  for (let i = 0; i <= 120; i++) {
    const a = (i / 120) * Math.PI * 2 - Math.PI / 2;
    const k = ((a + Math.PI / 2) * 5) / (Math.PI * 2), p = k - Math.floor(k);
    const r = (0.55 + 0.75 * Math.sin(Math.PI * p) ** 0.7 - 0.28 * Math.exp(-(((p - 0.5) / 0.06) ** 2))) * 22.5;
    d += `${i ? 'L' : 'M'}${(32 + Math.cos(a) * r).toFixed(1)},${(32 + Math.sin(a) * r).toFixed(1)}`;
  }
  return d + 'Z';
};
/** A swirl (spiral band, thin at the centre, thick at the tail) as an outline in unit coords; y up. */
export function swirlOutline(steps = 60): [number, number][] {
  const max = Math.PI * 2.6, out: [number, number][] = [], inn: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const th = (i / steps) * max, k = th / max;
    const r = 0.1 + 0.78 * k, wd = 0.04 + 0.2 * k, a = th + Math.PI * 0.35;
    out.push([Math.cos(a) * (r + wd / 2), Math.sin(a) * (r + wd / 2)]);
    inn.push([Math.cos(a) * Math.max(0, r - wd / 2), Math.sin(a) * Math.max(0, r - wd / 2)]);
  }
  return [...out, ...inn.reverse()];
}
const swirlPath = () => swirlOutline().map(([x, y], i) => `${i ? 'L' : 'M'}${(32 + x * 28).toFixed(1)},${(32 - y * 28).toFixed(1)}`).join('') + 'Z';
/** Shapes that need curves: SVG path data. */
const PATHS: Partial<Record<CrystalShape, string>> = {
  omega: 'M19.1,45.5A21,21 0 1,1 44.9,45.5L40.6,40A14,14 0 1,0 23.4,40ZM8,52H25V45.5H8ZM39,52H56V45.5H39Z',
  ring: 'M48.4,13.6A24,24 0 1,0 55.6,36.2L46.8,34.5A15,15 0 1,1 42.3,20.7Z',
  cluster: 'M28,60L25,22L32,5L39,22L36,60ZM17,60L9,34L13,24L22,32L26,60ZM47,60L42,32L51,24L55,34L47,60Z',
  bulb: 'M26,59H38V50H26ZM26,48C26,40 14,37 14,25A18,18 0 1,1 50,25C50,37 38,40 38,48Z',
  leaf: 'M32,62L32,55C14,50 10,34 16,22C20,12 28,6 32,2C36,6 44,12 48,22C54,34 50,50 32,55Z',
  paw: ell(32, 42, 14, 11) + ell(14, 26, 6, 7.5) + ell(25, 15, 6.5, 8) + ell(39, 15, 6.5, 8) + ell(50, 26, 6, 7.5),
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/**
 * Cube on its corner, drawn with the same recipe as the other crystals: flat body colour, thin outline in the
 * edge colour, one light facet (top) at 20%, one shaded facet (right), the small diamond core, no inner lines.
 */
function cubeSvg(t: Theme, glow: string): string {
  const c = t.crystal;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glow}`
    + `<polygon points="32,4 56,18 56,46 32,60 8,46 8,18" fill="${hex(c.body)}" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<polygon points="32,32 56,18 56,46 32,60" fill="#000" fill-opacity=".22"/>`
    + `<polygon points="32,4 56,18 32,32 8,18" fill="#fff" fill-opacity=".2"/>`
    + `<polygon points="32,22 36,32 32,42 28,32" fill="${c.core}"/></svg>`;
}

export function crystalSvg(t: Theme, opts: { glow?: boolean } = {}): string {
  const c = t.crystal;
  const glowDefs = opts.glow ? `<defs><radialGradient id="g"><stop offset="0" stop-color="${hex(c.light)}" stop-opacity=".5"/><stop offset="1" stop-color="${hex(c.light)}" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#g)"/>` : '';
  if (c.shape === 'cube') return cubeSvg(t, glowDefs);
  if (c.shape === 'sakura' || c.shape === 'swirl' || PATHS[c.shape]) {
    // curved shapes: path outline, a soft highlight clipped to the shape, the core in the middle
    const d = c.shape === 'sakura' ? sakuraPath() : c.shape === 'swirl' ? swirlPath() : PATHS[c.shape]!;
    const id = `s${c.shape}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`
      + `<path d="${d}" fill="${c.wire ? 'none' : hex(c.body)}" fill-rule="nonzero" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>`
      + `<ellipse cx="24" cy="18" rx="16" ry="10" fill="#fff" fill-opacity=".2" clip-path="url(#${id})"/>`
      + (c.shape === 'bulb' ? `<circle cx="32" cy="27" r="5" fill="${c.core}"/>` : c.shape === 'ring' || c.shape === 'swirl' ? '' : `<polygon points="32,24 35,32 32,40 29,32" fill="${c.core}"/>`)
      + '</svg>';
  }
  const pts = OUTLINES[c.shape] ?? OUTLINES.octa!;
  const [first, ...rest] = pts.split(' ');
  const body = hex(c.body);
  const edge = hex(c.edge);
  // light facet: from the top point to the centre and the right side
  const top = first;
  const right = rest[0];
  const fill = c.wire ? 'none' : body;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${
    opts.glow ? `<defs><radialGradient id="g"><stop offset="0" stop-color="${hex(c.light)}" stop-opacity=".5"/><stop offset="1" stop-color="${hex(c.light)}" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#g)"/>` : ''
  }<polygon points="${pts}" fill="${fill}" stroke="${edge}" stroke-width="${c.wire ? 3 : 1.5}" stroke-linejoin="round"/>${
    c.wire ? '' : `<polygon points="${top} ${right} 32,32" fill="#fff" fill-opacity=".2"/>`
  }<polygon points="32,22 36,32 32,42 28,32" fill="${c.core}"/></svg>`;
}

export function setFavicon(t: Theme) {
  const url = 'data:image/svg+xml,' + encodeURIComponent(crystalSvg(t, { glow: true }));
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = url;
  // browsers that prefer PNG favicons (Safari) get the same themed gem, drawn to a canvas
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    c.getContext('2d')!.drawImage(img, 0, 0, 64, 64);
    const png = c.toDataURL('image/png');
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"][type="image/png"]').forEach((l) => (l.href = png));
  };
  img.src = url;
}
