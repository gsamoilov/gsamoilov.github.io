/** 2D icon of a theme's save point: used for the favicon and the top-bar logo. */
import type { CrystalShape, Theme } from './theme';

const OUTLINES: Partial<Record<CrystalShape, string>> = {
  octa: '32,3 49,32 32,61 15,32',
  hex: '32,3 46,15 46,49 32,61 18,49 18,15',
  geode: '32,4 50,17 53,40 34,60 13,47 12,22',
  icicle: '32,2 41,34 32,62 23,34',
  cube: '32,4 56,18 56,46 32,60 8,46 8,18',
  star: '32,2 39,25 62,32 39,39 32,62 25,39 2,32 25,25',
  wanted: '32,3 39.6,21.5 59.6,23 44.4,36 49,55.5 32,45 15,55.5 19.6,36 4.4,23 24.4,21.5',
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
/** Path commands on the 64×64 icon grid, shared by the SVG icons and the 3D save point. */
export type Cmd = ['M' | 'L', number, number] | ['Q', number, number, number, number];
const mirror = (cmds: Cmd[]): Cmd[] => cmds.map((c) => (c[0] === 'Q' ? ['Q', 64 - c[1], c[2], 64 - c[3], c[4]] : [c[0], 64 - c[1], c[2]]) as Cmd);
const wingUp: Cmd[] = [['M', 24, 31], ['Q', 14, 19, 5, 24], ['Q', 10, 34, 24, 35]];
const wingDown: Cmd[] = [['M', 24, 38], ['Q', 12, 38, 8, 47], ['Q', 18, 48, 25, 42]];
const prong: Cmd[] = [['M', 27.5, 20], ['Q', 22, 12, 24, 6], ['Q', 27, 13, 30.5, 19]];
/** The Undercity save point: a simplified glowing bug emblem (wings, crown of prongs, a striped body, a tail). */
export const EMBLEM = {
  parts: [wingUp, wingDown, mirror(wingUp), mirror(wingDown), prong, mirror(prong),
    [['M', 30.5, 19], ['L', 32, 4], ['L', 33.5, 19]], [['M', 28, 45], ['Q', 32, 51, 32, 60], ['Q', 32, 51, 36, 45]]] as Cmd[][],
  body: { cx: 32, cy: 35, rx: 8.5, ry: 12 },
  head: { cx: 32, cy: 21, r: 3.6 },
  stripes: [31, 38.5],
};
const cmdPath = (cmds: Cmd[]) => cmds.map((c) => c.join(' ')).join(' ') + 'Z';
const emblemPath = () => EMBLEM.parts.map(cmdPath).join('') + ell(EMBLEM.head.cx, EMBLEM.head.cy, EMBLEM.head.r, EMBLEM.head.r)
  + ell(EMBLEM.body.cx, EMBLEM.body.cy, EMBLEM.body.rx, EMBLEM.body.ry);
/** Shapes that need curves: SVG path data. */
const PATHS: Partial<Record<CrystalShape, string>> = {
  omega: 'M19.1,45.5A21,21 0 1,1 44.9,45.5L40.6,40A14,14 0 1,0 23.4,40ZM8,52H25V45.5H8ZM39,52H56V45.5H39Z',
  ring: 'M48.4,13.6A24,24 0 1,0 55.6,36.2L46.8,34.5A15,15 0 1,1 42.3,20.7Z',
  cluster: 'M28,60L25,22L32,5L39,22L36,60ZM17,60L9,34L13,24L22,32L26,60ZM47,60L42,32L51,24L55,34L47,60Z',
  leaf: 'M32,62L32,55C14,50 10,34 16,22C20,12 28,6 32,2C36,6 44,12 48,22C54,34 50,50 32,55Z',
  pillar: 'M14,60H50V53H43V15L38,8L34,14L29,9L21,16V53H14Z',
  heart: 'M32,58L13,38Q4,29 7,19Q11,9 21,9Q28,9 32,17Q36,9 43,9Q53,9 57,19Q60,29 51,38Z',
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

/** Hand-drawn 16×16 sprites for the pixel-art themes ('.' = empty). Drawn as whole cells only, so every pixel is the
 *  same size; the CSS shows them at whole multiples (16/32/48px), never stretched. */
const PIXEL_ROWS: Record<'heart' | 'star' | 'pylon' | 'bulb', string[]> = {
  heart: [
    '................', '..XXXX....XXXX..', '.XhhooX..XooooX.', 'XhwhoooXXooooodX', 'XhhooooooooooodX', 'XhoooooooooooddX',
    'XooooooooooooddX', '.XooooooooooddX.', '..XooooooooddX..', '...XooooooddX...', '....XooooddX....', '.....XooddX.....',
    '......XodX......', '.......XX.......', '................', '................',
  ],
  star: [
    '.......XX.......', '.......XX.......', '......XhyX......', '......XhyX......', '.....XhhyyX.....', '....XhhhyyyX....',
    '..XXhhhhyyyyXX..', 'XXhhhhhwwyyyyyXX', 'XXyyyyywwdddddXX', '..XXyyyyddddXX..', '....XyyydddX....', '.....XyyddX.....',
    '......XydX......', '......XydX......', '.......XX.......', '.......XX.......',
  ],
  pylon: [
    '.......XX.......', '......XhgX......', '.....XhhggX.....', '....XhhggkkX....', '....XhgccgkX....', '....XhgccgkX....',
    '....XhggggkX....', '.D...XhggkX...D.', 'Ds....XgkX....sD', 'Ds.....XX.....sD', 'Ds............sD', '.Ds...RRRR...sD.',
    '..DsSSSSSSSSsD..', '..DSSSSSSSSSSD..', '.DTTTTTTTTTTTTD.', '.DDDDDDDDDDDDDD.',
  ],
  bulb: [
    '................', '.....XXXXXX.....', '....XWyyyyyX....', '...XWWyyyyyyX...', '..XWWyyccyyyyX..', '..XWyycccccyyX..',
    '..XyyccWcWccyX..', '..XyycWccWccyX..', '...XyycWWcyX....', '....XyyWWyX.....', '.....XyWWyX.....', '.....PPPPPP.....',
    '.....pPPPPp.....', '.....PPPPPP.....', '......pppp......', '................',
  ],
};
const STONE = { D: '#2a2e36', s: '#8a919c', S: '#6d7480', T: '#4a505c' };
const PIXEL_PAL = {
  heart: { X: '#5a0f30', o: '#d6336c', h: '#ff8fb3', w: '#ffe3ee', d: '#a3214f' },
  star: { X: '#7a5200', y: '#ffd84a', h: '#fff7c8', w: '#ffffff', d: '#d9a520' },
  pylon: { X: '#0d4a1c', g: '#2fc455', h: '#c8ff8a', k: '#1e8a3a', c: '#eaffd0', R: '#6fcf4a', ...STONE },
  astral: { X: '#1c2640', g: '#8290b8', h: '#c8d2f0', k: '#5a6488', c: '#ffa94d', R: '#5ff0ff', D: '#1a1926', s: '#9a94b4', S: '#45435a', T: '#2b2a3a' },
  bulb: { X: '#6a5214', W: '#ffffff', y: '#ffe27a', c: '#fffbe8', P: '#b79cff', p: '#7a4fc4' },
} as Record<string, Record<string, string>>;

/** Pixel sprite for themes whose save point is pixel art, else null. */
function pixelSvg(t: Theme): string | null {
  const c = t.crystal;
  const key = c.astral ? 'astral' : c.shape;
  const rows = PIXEL_ROWS[(c.astral ? 'pylon' : c.shape) as keyof typeof PIXEL_ROWS];
  if (!rows) return null;
  return gridSvg(rows.map((r) => [...r].map((ch) => PIXEL_PAL[key][ch] ?? '')));
}

/** A grid of colours ('' = empty) as an SVG of 1×1 cells, merged into runs along each row. */
function gridSvg(g: string[][]): string {
  let out = '';
  g.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      let w = 1;
      while (row[x] && row[x + w] === row[x]) w++;
      if (row[x]) out += `<rect x="${x}" y="${y}" width="${w}" height="1" fill="${row[x]}"/>`;
      x += w;
    }
  });
  return `<svg class="pix" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g[0].length} ${g.length}" shape-rendering="crispEdges">${out}</svg>`;
}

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
  const px = pixelSvg(t);
  if (px) return px;
  const c = t.crystal;
  const glowDefs = opts.glow ? `<defs><radialGradient id="g"><stop offset="0" stop-color="${hex(c.light)}" stop-opacity=".5"/><stop offset="1" stop-color="${hex(c.light)}" stop-opacity="0"/></radialGradient></defs><circle cx="32" cy="32" r="31" fill="url(#g)"/>` : '';
  if (c.shape === 'cube') return cubeSvg(t, glowDefs);
  if (c.shape === 'bulb') return bulbSvg(t, glowDefs);
  if (c.shape === 'wanted') {
    // gem-cut star: each arm's two halves catch the light differently
    const p = OUTLINES.wanted!.split(' ');
    let facets = '';
    for (let i = 0; i < 10; i++) {
      const lit = i % 2 === 0;
      facets += `<polygon points="32,31 ${p[i]} ${p[(i + 1) % 10]}" fill="${lit ? '#fff' : '#000'}" fill-opacity="${lit ? 0.22 : 0.18}"/>`;
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<polygon points="${OUTLINES.wanted}" fill="${hex(c.body)}"/>${facets}`
      + `<polygon points="${OUTLINES.wanted}" fill="none" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/><polygon points="32,25 35,31 32,37 29,31" fill="${c.core}"/></svg>`;
  }
  if (c.shape === 'sheriff') {
    // six-point gem-cut star with a ball on each tip
    const pts: string[] = [];
    for (let i = 0; i < 12; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 6, r = i % 2 ? 14.5 : 25;
      pts.push(`${(32 + Math.cos(a) * r).toFixed(1)},${(32 + Math.sin(a) * r).toFixed(1)}`);
    }
    let facets = '';
    for (let i = 0; i < 12; i++) {
      const lit = i % 2 === 0;
      facets += `<polygon points="32,32 ${pts[i]} ${pts[(i + 1) % 12]}" fill="${lit ? '#fff' : '#000'}" fill-opacity="${lit ? 0.2 : 0.16}"/>`;
    }
    const balls = [0, 2, 4, 6, 8, 10].map((i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 6;
      return `<circle cx="${(32 + Math.cos(a) * 27).toFixed(1)}" cy="${(32 + Math.sin(a) * 27).toFixed(1)}" r="3.6" fill="${hex(c.body)}" stroke="${hex(c.edge)}" stroke-width="1"/>`;
    }).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<polygon points="${pts.join(' ')}" fill="${hex(c.body)}"/>${facets}`
      + `<polygon points="${pts.join(' ')}" fill="none" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>${balls}<polygon points="32,26 35,32 32,38 29,32" fill="${c.core}"/></svg>`;
  }
  if (c.shape === 'emblem') {
    // white line-glow emblem with dark stripes across the body
    const bg = '#0a1120', e = hex(c.edge);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<path d="${emblemPath()}" fill="${hex(c.body)}" stroke="${e}" stroke-width="1" stroke-linejoin="round"/>`
      + EMBLEM.stripes.map((y) => `<path d="M25.5,${y}H38.5" stroke="${bg}" stroke-width="1.8" stroke-linecap="round"/>`).join('') + '</svg>';
  }
  if (c.shape === 'pylon') {
    // a long green crystal (its waist zigzags) floating over a stone stand with two claws and a glowing ring
    const b = hex(c.body), e = hex(c.edge);
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}`
      + '<path d="M17,50Q10,38 15,26L18,24Q14,37 21,48Z M47,50Q54,38 49,26L46,24Q50,37 43,48Z" fill="#8a919c" stroke="#3a3f48" stroke-width="1"/>'
      + '<path d="M20,50H44L48,55H16Z" fill="#6d7480" stroke="#3a3f48" stroke-width="1" stroke-linejoin="round"/><path d="M13,55H51L54,61H10Z" fill="#4a505c" stroke="#2a2e36" stroke-width="1" stroke-linejoin="round"/>'
      + `<ellipse cx="32" cy="50" rx="8" ry="1.6" fill="none" stroke="${hex(c.light)}" stroke-width="1.4"/>`
      + '<path d="M14,58Q22,53 30,56T50,54" fill="none" stroke="#4fae3a" stroke-width="1.3"/>'
      + `<polygon points="32,3 42,19 42,27 32,44 22,27 22,19" fill="${b}" stroke="${e}" stroke-width="1.2" stroke-linejoin="round"/>`
      + '<polygon points="32,3 22,19 27,25 32,21" fill="#fff" fill-opacity=".28"/><polygon points="32,3 32,21 37,25 42,19" fill="#fff" fill-opacity=".12"/>'
      + '<polygon points="42,27 32,44 37,25" fill="#000" fill-opacity=".2"/>'
      + `<path d="M22,19L27,25L32,21L37,25L42,19M22,27L27,25M37,25L42,27M27,25L32,44L37,25" fill="none" stroke="${e}" stroke-width=".7" stroke-opacity=".7"/>`
      + `<polygon points="32,20 34.5,25 32,31 29.5,25" fill="${c.core}"/></svg>`;
  }
  if (c.shape === 'stone') {
    // a standing stone with a jade gem set in it, a ring of cuts round the gem and runes down the face
    const out = [[-0.62, -1.7], [0.6, -1.7], [0.56, -0.6], [0.5, 0.6], [0.4, 1.25], [0.18, 1.62], [-0.08, 1.72], [-0.34, 1.5], [-0.48, 1.0], [-0.55, 0.0]]
      .map(([x, y]) => `${(32 + x * 19).toFixed(1)},${(32 - y * 16).toFixed(1)}`).join(' ');
    const ink = '#1c2423';
    let ring = '';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, x = 32 + Math.cos(a) * 9.5, y = 20.5 - Math.sin(a) * 9.5;
      ring += `M${(x - Math.sin(a) * 1.4).toFixed(1)},${(y - Math.cos(a) * 1.4).toFixed(1)}L${(x + Math.sin(a) * 1.4).toFixed(1)},${(y + Math.cos(a) * 1.4).toFixed(1)}`;
    }
    const runes = 'M32,33V40M32,34L35,36M32,43V50M32,44L35,46M32,47L35,49M29,53L35,57M35,53L29,57';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<polygon points="${out}" fill="${hex(c.body)}" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>`
      + '<polygon points="20.2,59.2 26,59.2 27,6 22,16" fill="#fff" fill-opacity=".14"/>'
      + `<path d="${ring}${runes}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>`
      + `<polygon points="32,12 37,20.5 32,29 27,20.5" fill="${c.core}" stroke="#fff" stroke-opacity=".5" stroke-width=".6"/><polygon points="32,12 27,20.5 32,20.5" fill="#fff" fill-opacity=".35"/></svg>`;
  }
  if (c.shape === 'omega') {
    // a closed Ω (ring and bar in one piece) with dark runes cut into it
    const d = 'M4,53.5H60V46.5H44.4A22,22 0 1,0 19.6,46.5H4ZM32,15.5A13.5,13.5 0 1,0 32.01,15.5Z';
    const ink = '#1a0302';
    const runes = 'M26,12L28,16M28,12L26,16M36,12V16M38,12V16M36,12L38,16M13,26L16,28M13,28L16,26M48,25L50,27L48,29L46,27ZM15,38V34M15,36L17,34M30,48V52M34,48V52M30,48L34,52M10,48L13,52M13,48L10,52M53,48L55,50L53,52L51,50Z';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<defs><clipPath id="som"><path d="${d}" clip-rule="evenodd"/></clipPath></defs>`
      + `<path d="${d}" fill="${hex(c.body)}" fill-rule="evenodd" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>`
      + `<ellipse cx="24" cy="14" rx="18" ry="9" fill="#fff" fill-opacity=".2" clip-path="url(#som)"/>`
      + `<path d="${runes}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  if (c.shape === 'sakura' || PATHS[c.shape]) {
    // curved shapes: path outline, a soft highlight clipped to the shape, the core in the middle
    const d = c.shape === 'sakura' ? sakuraPath() : PATHS[c.shape]!;
    const id = `s${c.shape}`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`
      + `<path d="${d}" fill="${c.wire ? 'none' : hex(c.body)}" fill-rule="nonzero" stroke="${hex(c.edge)}" stroke-width="1.5" stroke-linejoin="round"/>`
      + `<ellipse cx="24" cy="18" rx="16" ry="10" fill="#fff" fill-opacity=".2" clip-path="url(#${id})"/>`
      + (c.shape === 'ring' ? '' : `<polygon points="32,24 35,32 32,40 29,32" fill="${c.core}"/>`)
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
  // every favicon is pixel art: pixel themes use their sprite, the rest are the vector gem cut down to a 16×16 grid
  const px = pixelSvg(t);
  if (px) return showFavicon(px);
  const img = new Image();
  img.onload = () => showFavicon(gridSvg(pixelate(img, t)));
  img.src = 'data:image/svg+xml,' + encodeURIComponent(crystalSvg(t).replace('<svg ', '<svg width="64" height="64" '));
}

/** 16×16 cells from a 64px render: a cell is filled when over half covered, with its average colour; empty cells
 *  touching a filled one become a dark outline so the shape reads at favicon size. */
function pixelate(img: HTMLImageElement, t: Theme): string[][] {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.drawImage(img, 0, 0, 64, 64);
  const d = ctx.getImageData(0, 0, 64, 64).data;
  const g: string[][] = [];
  for (let y = 0; y < 16; y++) {
    g.push([]);
    for (let x = 0; x < 16; x++) {
      let r = 0, gr = 0, b = 0, a = 0;
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        const k = ((y * 4 + j) * 64 + x * 4 + i) * 4, al = d[k + 3];
        r += d[k] * al; gr += d[k + 1] * al; b += d[k + 2] * al; a += al;
      }
      g[y].push(a > 16 * 128 ? '#' + [r, gr, b].map((v) => Math.round(v / a).toString(16).padStart(2, '0')).join('') : '');
    }
  }
  const e = t.crystal.edge, ink = hex(((e >> 16 & 255) * 0.3) << 16 | ((e >> 8 & 255) * 0.3) << 8 | (e & 255) * 0.3);
  return g.map((row, y) => row.map((v, x) => v || ([[0, 1], [0, -1], [1, 0], [-1, 0]].some(([i, j]) => g[y + j]?.[x + i]) ? ink : '')));
}

function showFavicon(svg: string) {
  const url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  let link = document.querySelector<HTMLLinkElement>('link[rel="icon"][type="image/svg+xml"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    document.head.appendChild(link);
  }
  link.href = url;
  // browsers that prefer PNG favicons (Safari) get the same sprite at 4× (a whole multiple, so pixels stay square)
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, 64, 64);
    const png = c.toDataURL('image/png');
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"][type="image/png"]').forEach((l) => (l.href = png));
  };
  img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.replace('<svg ', '<svg width="64" height="64" '));
}

/** A round, tilted light bulb: big glowing globe, white rim, a curly filament, a purple screw base. */
function bulbSvg(t: Theme, glowDefs: string) {
  const c = t.crystal;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${glowDefs}<g transform="rotate(-28 32 32)">`
    + '<path d="M25,46H39V56Q32,60 25,56Z" fill="#7a4fc4" stroke="#b79cff" stroke-width="1"/><path d="M25,50H39M25,53H39" stroke="#b79cff" stroke-width="1.2"/>'
    + `<circle cx="32" cy="27" r="20" fill="${hex(c.body)}" stroke="#fff" stroke-width="2.5"/>`
    + `<circle cx="32" cy="29" r="12" fill="${c.core}" fill-opacity=".8"/>`
    + '<path d="M28,46V36Q24,30 28,28Q32,26 31,31Q30,35 34,33Q38,30 34,28Q31,27 36,36V46" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'
    + '<ellipse cx="24" cy="18" rx="5" ry="3.5" fill="#fff" fill-opacity=".9"/></g></svg>';
}
