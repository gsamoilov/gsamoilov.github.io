/** 2D icon of a theme's save point: used for the favicon and the top-bar logo. */
import type { CrystalShape, Theme } from './theme';

const OUTLINES: Record<CrystalShape, string> = {
  octa: '32,3 49,32 32,61 15,32',
  hex: '32,3 46,15 46,49 32,61 18,49 18,15',
  geode: '32,4 50,17 53,40 34,60 13,47 12,22',
  icicle: '32,2 41,34 32,62 23,34',
  cube: '32,4 56,18 56,46 32,60 8,46 8,18',
  star: '32,2 39,25 62,32 39,39 32,62 25,39 2,32 25,25',
  axe: '27,4 31,4 31,10 50,4 56,20 52,38 42,28 31,30 31,62 27,62',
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
  const pts = OUTLINES[c.shape];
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
