/**
 * Overworld: a 2D pixel sandbox world at dusk, side-on (drawn small, scaled up with hard edges). Small tiles with
 * rounded corners, tall leafy trees with branch tufts, layered leafy forests behind, caves underground.
 * - a dusky sky with a big moon and a few stars, slow clouds, three layers of forest hills that shift a little
 *   with the cursor
 * - a strip of ground along the bottom made of blocks: grass, dirt, stone, the odd glinting ore, a couple of
 *   trees and a torch; it gets darker the deeper it goes
 * - fireflies drift about and shy away from the cursor; grass bends as the cursor passes
 * - click a block to dig it (a few hits for stone and ore); it drops a little block that floats to your cursor.
 *   Dug holes grow back after a while. Click the sky and a star falls to the ground for you to pick up.
 * - now and then a slime hops across; click it and it pops
 * - now and then a suspicious looking eye flies over: a few clicks scare it off; keep clicking and it spins, grows a
 *   mouth and dashes about until it's beaten (a few coins)
 * - on the Astral Infection theme: no falling stars; a click on anything but a block pops a little pixel ring and a burst of shards (orange, cooling to cyan as
 *   they slow, after a well-known climbing game's dash); and now and then an astral sky-worm snakes across the sky:
 *   a few hits wake it, then it hunts the cursor in swooping loops until it's beaten, bursting apart segment by
 *   segment and dropping Star Soot, Celestial Shards and coins
 * - the world goes deep: scroll the page and the view sinks with it, through dirt and caves (torch-lit, a chest
 *   or two to open), stone caverns with richer ore, down to an underworld of ash, hellstone and lava
 * Calm on purpose: dim colours, slow movement, nothing flashes.
 */
import { artPixel, badgeEvent, bit, bossTitle, clamp, drawGlow, pixelDisc, rand, stepBits, type Bit, type Effect } from './kit';

// the boss banners' gradients: warm for the Overworld, cold for the Astral
const WORLD_TITLE: [string, string] = ['#ffe07a', '#e8463a'];
const ASTRAL_TITLE: [string, string] = ['#8ff6ff', '#a86bff'];

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

const B = 8; // art pixels per block
const WORM_GAP = 9; // art px between the sky-worm's segments
// the eye's sprite: its size, and where the middle of the ball sits in it
const EYE_W = 44, EYE_H = 27, EYE_CX = 30, EYE_CY = 13.5, EYE_HIT = 15;
const EYE_HITS = 8; // hits to make the eye transform, and as many again to beat it

// block kinds
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COPPER = 4, GOLD = 5, GEM = 6, ASH = 7, HELL = 8, ASTRAL = 9;
const HARD = [0, 2, 2, 3, 4, 4, 4, 2, 5, 5];
const NAME = ['', 'Dirt Block', 'Dirt Block', 'Stone Block', 'Copper Ore', 'Gold Ore', 'Amethyst', 'Ash Block', 'Hellstone', 'Astral Ore'];
const ITEM_KIND = [0, DIRT, DIRT, STONE, COPPER, GOLD, GEM, ASH, HELL, ASTRAL];
/** how far down the world goes, in screens below the first one */
const DEPTH_SCREENS = 12; // the world is as deep as the page (up to this many screens), so it scrolls with it

const DIRT_C = { base: '#8f6446', dark: '#6b4a33', light: '#a8795a' };
const STONE_C = { base: '#7a7a80', dark: '#5c5c63', light: '#94949b' };
const ASH_C = { base: '#5a4f55', dark: '#40373d', light: '#72656c' };
const ASTRAL_C = { base: '#3b3a4f', dark: '#26253a', light: '#57566f' }; // slate, with cyan and orange in it
const ORE: Record<number, [string, string]> = { [COPPER]: ['#c8763a', '#f0a565'], [GOLD]: ['#d9b23e', '#fff0a0'], [GEM]: ['#9a62d8', '#e2c0ff'], [HELL]: ['#c8361a', '#ffa040'], [ASTRAL]: ['#3fd8ff', '#ffa25a'] };

const SLIME = [
  '.....XXXXXX.....',
  '...XXhhooooXX...',
  '..XhhoooooooX...',
  '.XhhooooooooooX.',
  '.XhoooooooooooX.',
  'XoooeeoooooeeooX',
  'XoooeeoooooeeooX',
  'XoooooooooooooOX',
  'XooooooooooooOOX',
  'XOooooooooooOOOX',
  '.XOOOOOOOOOOOOX.',
  '..XXXXXXXXXXXX..',
];

function makeTile(kind: number, v: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = B;
  const g = c.getContext('2d')!;
  const pal = kind === ASTRAL ? ASTRAL_C : kind >= ASH ? ASH_C : kind === STONE || kind >= COPPER ? STONE_C : DIRT_C;
  for (let y = 0; y < B; y++)
    for (let x = 0; x < B; x++) {
      const n = hash(kind * 97 + v * 13.7 + x * 7.1 + y * 31.3);
      // blotchy rather than noisy: neighbours share a tone more often
      const m = hash(kind * 97 + v * 13.7 + Math.floor(x / 2) * 7.1 + Math.floor(y / 2) * 31.3);
      const q = (n + m) / 2;
      g.fillStyle = q < 0.25 ? pal.dark : q > 0.78 ? pal.light : pal.base;
      g.fillRect(x, y, 1, 1);
    }
  if (kind === GRASS) {
    // a green cap that drips a little into the dirt
    for (let x = 0; x < B; x++) {
      const d = 2 + (hash(v * 5 + x * 3.3) > 0.6 ? 1 : 0);
      for (let y = 0; y < d; y++) {
        g.fillStyle = y === 0 ? (hash(x + v) > 0.5 ? '#3fe04a' : '#2fcc3e') : y === d - 1 ? '#1e8a2c' : '#28b03a';
        g.fillRect(x, y, 1, 1);
      }
    }
  }
  if (ORE[kind]) {
    const [col, hi] = ORE[kind];
    for (let i = 0; i < 3; i++) {
      const x = 1 + Math.floor(hash(kind * 11 + v * 3 + i * 5.1) * (B - 3)), y = 1 + Math.floor(hash(kind * 7 + v * 9 + i * 2.7) * (B - 3));
      g.fillStyle = col;
      g.fillRect(x, y, 2, 2);
      g.fillStyle = hi;
      g.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

function makeWall(kind: 'dirt' | 'stone' | 'ash', v: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = B;
  const g = c.getContext('2d')!;
  for (let y = 0; y < B; y++)
    for (let x = 0; x < B; x++) {
      const n = hash(v * 17 + x * 5.3 + y * 11.9 + (kind === 'stone' ? 50 : kind === 'ash' ? 90 : 0));
      g.fillStyle = kind === 'stone' ? (n < 0.3 ? '#1e2026' : '#26282f') : kind === 'ash' ? (n < 0.3 ? '#1c0b0a' : '#240f0d') : n < 0.3 ? '#2a1b11' : '#342216';
      g.fillRect(x, y, 1, 1);
    }
  return c;
}

/** The code's letters for the sky hint (5×7, drawn 3× so strokes are 3 art px), and a little keyboard. */
const big = (rows: string[], k: number) => rows.flatMap((r) => Array(k).fill([...r].map((ch) => ch.repeat(k)).join('')));
const HINT_INK = { '#': '#d8f4ff' };
const GLYPHS = [
  ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
].map((g) => sprite(big(g, 3), HINT_INK));
const KEYBOARD = sprite(big(['#############', '#...........#', '#.#.#.#.#.#.#', '#...........#', '#.#.#.#.#.#.#', '#...........#', '#..#######..#', '#...........#', '#############'], 2), HINT_INK);

function sprite(rows: string[], colors: Record<string, string>): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = rows[0].length;
  c.height = rows.length;
  const g = c.getContext('2d')!;
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    g.fillStyle = colors[ch];
    g.fillRect(x, y, 1, 1);
  }));
  return c;
}

/**
 * The suspicious looking eye, facing right: a veiny eyeball trailing tendrils. m (0 → 1) swaps the iris for a toothy
 * mouth (its second phase); wig is the tendrils' wiggle frame.
 */
function eyeSprite(m: number, wig: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = EYE_W;
  c.height = EYE_H;
  const g = c.getContext('2d')!;
  const cx = EYE_CX, cy = EYE_CY, R = 9.8;
  // tendrils from the back
  g.fillStyle = '#7a1c22';
  for (let k = 0; k < 5; k++) {
    const y0 = cy - 6 + k * 3;
    for (let i = 0; i < 14; i++) g.fillRect(cx - 8 - i, Math.round(y0 + Math.sin(i * 0.6 + k * 1.7 + wig * Math.PI) * 1.4 + (y0 - cy) * i * 0.06), 1, i < 6 ? 2 : 1);
  }
  // the ball, pixel by pixel: shaded rim, pale face, and (second phase) a mouth cut into its front, so the
  // teeth sit inside the opening instead of jutting out
  // the mouth: the front of the ball opens into a gaping maw, a fleshy lip round a dark gullet, with rows of
  // big pointed teeth along the upper and lower jaw pointing in (top and bottom rows interlock)
  const mh = 6.5 * m, mx0 = 1.5 - 2 * m; // the opening's half-height, and where it starts (deeper as it opens)
  const TOOTH = [1, 2, 4, 2, 1, 0]; // one tooth: a 5-px-wide triangle, then a gap
  for (let y = 0; y < EYE_H; y++) {
    for (let x = 0; x < EYE_W; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy, d = Math.hypot(dx, dy);
      if (d > R) continue;
      let col = d > R - 1.3 ? '#8f7f70' : Math.hypot(dx + 1.5, dy + 1.8) < R - 2.6 ? '#ece5d8' : '#c9bcab';
      if (mh > 0.8 && dx > mx0 - 1.3) {
        const top = dy + mh, bot = mh - dy; // px below the upper jaw, above the lower one
        if (dx > mx0 && top > 0 && bot > 0) {
          const i = x - Math.round(cx + mx0);
          const up = TOOTH[(i + 6) % 6] * m, low = TOOTH[(i + 3) % 6] * m;
          if (top <= up) col = top <= 1 ? '#d8cdb8' : '#f6f0e2';
          else if (bot <= low) col = bot <= 1 ? '#d8cdb8' : '#f6f0e2';
          else col = Math.hypot((dx - mx0 - 7) / 1.6, dy) < mh * 0.5 ? '#1c0306' : '#4a0a12'; // the gullet, darkest deep in
        } else if (top > -1.3 && bot > -1.3) col = '#8a2a2e'; // the lip
      }
      g.fillStyle = col;
      g.fillRect(x, y, 1, 1);
    }
  }
  g.fillStyle = '#fff';
  g.fillRect(cx - 5, cy - 6, 3, 1);
  g.fillRect(cx - 6, cy - 5, 1, 1);
  // red veins creeping in from the back
  g.fillStyle = '#b8323a';
  for (const [x, y] of [[-8, -3], [-7, -3], [-6, -4], [-5, -5], [-8, -1], [-7, 0], [-8, 2], [-7, 3], [-6, 3], [-5, 4], [-4, 5], [-6, -6], [-3, 7], [-4, 6]]) g.fillRect(cx + x, cy + y, 1, 1);
  const ir = 4.8 * Math.max(0, 1 - m / 0.35); // the iris is gone before the mouth is open
  if (ir > 0.8) {
    g.fillStyle = '#5f8f2e';
    pixelDisc(g, cx + 4.5, cy, ir);
    g.fillStyle = '#0d0a0a';
    pixelDisc(g, cx + 5.3, cy, ir * 0.45);
  }
  return c;
}

export default function sandbox(colors: string[]): Effect {
  // the Astral Infection theme: the same world, already infected for good (typing the code doesn't cleanse it)
  const forever = colors.at(-1) === 'astral';
  let w = 0, h = 0, P = 4, lw = 0, lh = 0;
  let wh = 0; // the whole world's height in art px (lh plus the depths)
  let camY = 0; // how far the view has sunk, in whole art px (follows the page scroll)
  let camFrac = 0; // and the fraction of an art px past that, so the scene glides with the page instead of stepping
  let scrollMax = 0, scrollCheck = 0, wantDeep = 0;
  let uw = 0; // first row of the underworld
  let lava: boolean[][] = [];
  let chests: { r: number; c: number; open: number }[] = [];
  let lo: HTMLCanvasElement | null = null;
  let sky: HTMLCanvasElement | null = null;
  // the Astral Infection theme draws the world on clear glass, tints it, then lays the sky (and what moves in it) behind
  let skyNow: HTMLCanvasElement | null = null;
  const mask = document.createElement('canvas');
  let shooting: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  let nextShoot = 3;
  let hills: HTMLCanvasElement[] = [];
  let ground: HTMLCanvasElement | null = null;
  let dirtyFrom = 0, dirtyTo = -1; // rows of the ground canvas that need repainting
  const markDirty = (r0: number, r1 = r0) => ((dirtyFrom = Math.min(dirtyFrom, r0)), (dirtyTo = Math.max(dirtyTo, r1)));
  let cols = 0, rows = 0;
  let grid: number[][] = [], orig: number[][] = [];
  let surf: number[] = [];
  const dmg = new Map<string, { hits: number; at: number }>();
  let mined: { r: number; c: number; at: number }[] = [];
  type Tree = { c: number; hgt: number; r: number; branches: { y: number; side: number }[]; /** leaf pixels (dx, dy pairs from the trunk's foot), for the astral glints */ leaves?: number[] };
  let trees: Tree[] = [];
  // felling: hits on a trunk's foot, then the tree topples over (a sprite rotating round its foot) and grows back
  const treeHits = new Map<Tree, number>();
  let toppling: { img: HTMLCanvasElement; px: number; py: number; ox: number; oy: number; ang: number; av: number; dir: number; t: Tree; lie: number }[] = [];
  let regrow: { t: Tree; at: number }[] = [];
  const shaking = new Map<Tree, { img: HTMLCanvasElement; ox: number; oy: number; H: number; t0: number }>();
  const shakeCool = new Map<Tree, number>();
  let squirrel: { x: number; y: number; vy: number; dir: number; onGround: boolean; hop: number } | null = null;
  // the secret: type "astrum" and an astral meteor crashes down; the infection spreads out from the crater
  // (a nod to a well-known mod's Astral Infection). Type it again and the world is cleansed.
  const CODE = 'astrum';
  let typed = '';
  let astral: { x: number; rad: number; want: number; spires: { x: number; h: number; w: number; lean: number }[]; meteor: { x: number; y: number; vx: number; vy: number; trail: { x: number; y: number }[] } | null } | null = null;
  let quake = 0;
  let hint: { img: HTMLCanvasElement; x: number; y: number; a: number; ph: number }[] | null = null;
  let nextHint = 8;
  let motes: { x: number; y: number; vy: number; life: number; c: string }[] = [];
  let treeCols = new Set<number>();
  let torches: { x: number; y: number }[] = [];
  let tufts: { x: number; h: number; c: string; flower: string | null; bend: number }[] = [];
  let flies: { x: number; y: number; vx: number; vy: number; ph: number }[] = [];
  let clouds: { x: number; y: number; img: HTMLCanvasElement; v: number }[] = [];
  let twinkles: { x: number; y: number; ph: number }[] = [];
  // kind: a block kind, or -1 Gel, -2 Gold Coin
  let items: { x: number; y: number; vx: number; vy: number; kind: number; star: boolean; age: number; landed: boolean }[] = [];
  let falling: { x: number; y: number; vx: number; vy: number; trail: { x: number; y: number }[] }[] = [];
  let pops: { x: number; y: number; text: string; life: number }[] = [];
  let bits: Bit[] = [];
  const tally: Record<string, number> = {};
  let par = 0, parY = 0; // smoothed parallax
  // Astral Infection theme only: the click burst, and the sky-worm (all drawn after the tint, so they keep their colour)
  const late: (() => void)[] = [];
  const paintLate = (fn: () => void) => (forever ? late.push(fn) : fn());
  let rings: { x: number; y: number; age: number; big: boolean }[] = [];
  let shards: { x: number; y: number; vx: number; vy: number; age: number; max: number; spark: boolean }[] = [];
  let gbits: Bit[] = [];
  type Seg = { x: number; y: number; a: number; hurt: number };
  let worm: { segs: Seg[]; h: number; v: number; phase: number; hits: number; tx: number; ty: number; way: number; leaving: boolean; dying: number; lastHit: number; retarget: number } | null = null;
  let nextWorm = rand(18, 35);
  let ws = 1; // the worm's scale: its art is drawn at 2× on bigger screens, so it reads as a big beast
  let wormArt: { head: HTMLCanvasElement; body: HTMLCanvasElement; tail: HTMLCanvasElement } | null = null;
  // dev builds only: lets a test summon the worm and find it
  let slime: { x: number; y: number; vx: number; vy: number; dir: number; air: boolean; wait: number; squash: number } | null = null;
  let nextSlime = rand(12, 25);
  // the suspicious looking eye: flies across the sky now and then. Hit it and it turns on you; keep at it and it spins,
  // grows a mouth (its second phase) and dashes about until it's beaten
  let eye: { x: number; y: number; vx: number; vy: number; kx: number; ky: number; ang: number; hits: number; spin: number; phase: number; m: number; hurt: number; mode: number; tx: number; ty: number; y0: number } | null = null;
  let nextEye = rand(20, 40);
  let eyeSeen = false;
  let gemAt: { x: number; y: number; r: number } | null = null, gemCheck = 0; // the save point (screen px), to keep the eye off it
  let shakeBlock: { r: number; c: number; until: number } | null = null;

  const tiles: Record<number, HTMLCanvasElement[]> = {};
  for (const k of [GRASS, DIRT, STONE, COPPER, GOLD, GEM]) tiles[k] = [0, 1, 2].map((v) => makeTile(k, v));
  const walls = { dirt: [0, 1].map((v) => makeWall('dirt', v)), stone: [0, 1].map((v) => makeWall('stone', v)), ash: [0, 1].map((v) => makeWall('ash', v)) };
  const wallFor = (r: number, c: number) => (orig[r][c] >= ASH ? walls.ash : orig[r][c] >= STONE ? walls.stone : walls.dirt)[(r + c) % 2];
  for (const k of [ASH, HELL, ASTRAL]) tiles[k] = [0, 1, 2].map((v) => makeTile(k, v));
  const eyeSprites = [0, 1, 2, 3, 4, 5].map((i) => [0, 1].map((wg) => eyeSprite(i / 5, wg)));
  const slimeSprite = sprite(SLIME, { X: '#1d4f8f', o: '#3f8fe8', O: '#2f6fc0', h: '#cfe8ff', e: '#0a1a33' });

  const solid = (r: number, c: number) => (grid[r]?.[c] ?? AIR) !== AIR;
  /** top of the ground (art px) at an x (art px) */
  const groundY = (x: number) => {
    const c = clamp(Math.floor(x / B), 0, cols - 1);
    for (let r = 0; r < rows; r++) if (solid(r, c)) return r * B;
    return lh + 4;
  };
  /** the first floor (a block, or lava) at or below y, in art px */
  const floorBelow = (x: number, y: number) => {
    const c = clamp(Math.floor(x / B), 0, cols - 1);
    for (let r = Math.max(0, Math.floor(y / B)); r < rows; r++) if (solid(r, c) || lava[r][c]) return r * B;
    return wh + 4;
  };
  /** smooth 2D value noise, 0..1 */
  let nseed = 0;
  const noise2 = (x: number, y: number) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const v = (a: number, b: number) => hash(a * 57.31 + b * 131.7 + nseed);
    const top = v(xi, yi) + (v(xi + 1, yi) - v(xi, yi)) * sx;
    const bot = v(xi, yi + 1) + (v(xi + 1, yi + 1) - v(xi, yi + 1)) * sx;
    return top + (bot - top) * sy;
  };

  // ---------- building the world ----------

  /** The astral theme's own things, after the tint (world coordinates): the sky-worm, click bursts, their sparks. */
  function astralFrame(g: CanvasRenderingContext2D, t: number, dt: number, mx: number, my: number, cursor: boolean) {
    // the sky-worm comes now and then, while the view is up in the sky
    nextWorm -= dt;
    if (!worm && nextWorm <= 0 && camY < lh * 0.3) {
      const dir = Math.random() < 0.5 ? 1 : -1, n = ws > 1 ? 12 : 11, y = lh * rand(0.12, 0.3), x0 = dir > 0 ? -14 * ws : lw + 14 * ws;
      worm = {
        segs: Array.from({ length: n }, (_, i) => ({ x: x0 - dir * i * WORM_GAP * ws, y, a: dir > 0 ? 0 : Math.PI, hurt: 0 })),
        h: dir > 0 ? 0 : Math.PI, v: 34, phase: 1, hits: 0, tx: lw / 2 + dir * lw * 0.15, ty: lh * rand(0.1, 0.3), way: 3, leaving: false, dying: -1, lastHit: t, retarget: 0,
      };
    }
    if (worm) {
      const wv = worm, hd = wv.segs[0];
      if (wv.dying >= 0) {
        // beaten: it bursts apart from the tail up, and the head drops the loot
        wv.dying += dt;
        while (wv.segs.length && wv.dying > 0.07) {
          wv.dying -= 0.07;
          const q = wv.segs.pop()!;
          rings.push({ x: q.x, y: q.y, age: 0, big: false });
          for (let i = 0; i < 12; i++) gbits.push(bit({ x: q.x, y: q.y, vx: rand(-2, 2), vy: rand(-2.4, 0.6), decay: rand(0.015, 0.03), r: 1, c: ['#5fe8ff', '#ff9a45', '#4d4670', '#ffffff', '#ff5a3c'][i % 5] }));
          if (!wv.segs.length) {
            const drop = (kind: number, k: number) => {
              for (let i = 0; i < k; i++) items.push({ x: q.x, y: q.y, vx: rand(-1.4, 1.4), vy: rand(-2.6, -0.8), kind, star: false, age: 0, landed: false });
            };
            drop(-5, 7);
            drop(-6, 3);
            drop(-2, 5);
            quake = Math.max(quake, 0.7);
            bossTitle(['THE ASTRAL DEVOURER', 'HAS BEEN DEFEATED!'], ASTRAL_TITLE);
            badgeEvent('devourer');
            worm = null;
            nextWorm = rand(90, 180);
          }
        }
      } else {
        if (wv.phase === 1) {
          // drifts across the sky by a few waypoints, then leaves the way it's heading
          if (!wv.leaving && Math.hypot(wv.tx - hd.x, wv.ty - hd.y) < 14) {
            if (--wv.way <= 0) {
              wv.leaving = true;
              wv.tx = Math.cos(wv.h) > 0 ? lw + 300 : -300;
              wv.ty = lh * rand(0.05, 0.3);
            } else {
              let tx = rand(lw * 0.12, lw * 0.88);
              if (Math.abs(tx - hd.x) < lw * 0.25) tx = hd.x < lw / 2 ? hd.x + lw * 0.3 : hd.x - lw * 0.3;
              wv.tx = tx;
              wv.ty = lh * rand(0.08, 0.34);
            }
          }
          wv.v = 34 * (ws > 1 ? 1.3 : 1);
        } else {
          // awake: hunts the cursor in swooping passes (it can't turn sharply, so it overshoots and loops back)
          wv.v = (64 + Math.sin(t * 0.9) * 10) * (ws > 1 ? 1.25 : 1);
          wv.retarget -= dt;
          if (wv.retarget <= 0 || Math.hypot(wv.tx - hd.x, wv.ty - hd.y) < 10) {
            const chase = cursor && my < camY + lh && Math.random() < 0.7;
            wv.tx = chase ? mx : rand(20, lw - 20);
            wv.ty = clamp(chase ? my : lh * rand(0.05, 0.4), 6, lh * 0.5);
            wv.retarget = rand(1, 1.6);
          }
          // left alone long enough, it loses interest
          if (t - wv.lastHit > 30) Object.assign(wv, { phase: 1, way: 0, leaving: true, tx: Math.cos(wv.h) > 0 ? lw + 300 : -300 });
        }
        let da = Math.atan2(wv.ty - hd.y, wv.tx - hd.x) - wv.h;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        const turn = (wv.phase === 2 ? 2.4 : 1.3) * dt;
        wv.h += clamp(da, -turn, turn);
        const hs = wv.h + Math.sin(t * 3) * 0.22; // a slither
        hd.x += Math.cos(hs) * wv.v * dt;
        hd.y += Math.sin(hs) * wv.v * dt;
        hd.a = hs;
        // each segment follows the one in front at a fixed distance
        for (let i = 1; i < wv.segs.length; i++) {
          const p = wv.segs[i - 1], q = wv.segs[i], dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
          if (d > WORM_GAP * ws) (q.x = p.x - (dx / d) * WORM_GAP * ws), (q.y = p.y - (dy / d) * WORM_GAP * ws);
          q.a = Math.atan2(dy, dx);
        }
        // the thruster sheds embers
        const tl = wv.segs[wv.segs.length - 1];
        if (Math.random() < 0.4) gbits.push(bit({ x: tl.x - Math.cos(tl.a) * 7 * ws, y: tl.y - Math.sin(tl.a) * 7 * ws, vx: -Math.cos(tl.a) * 0.6 + rand(-0.2, 0.2), vy: -Math.sin(tl.a) * 0.6 + rand(-0.2, 0.2), decay: rand(0.04, 0.07), r: 1, c: Math.random() < 0.5 ? '#ff9a45' : '#ffd08a' }));
        if (wv.leaving && wv.segs.every((q) => q.x < -30 * ws || q.x > lw + 30 * ws || q.y < -30 * ws)) (worm = null), (nextWorm = rand(60, 120));
      }
      if (worm) {
        wormArt ??= makeWormArt();
        for (let i = worm.segs.length - 1; i >= 0; i--) {
          const q = worm.segs[i];
          const img = i === 0 ? wormArt.head : i === worm.segs.length - 1 && worm.dying < 0 ? wormArt.tail : wormArt.body;
          g.save();
          g.translate(Math.round(q.x), Math.round(q.y));
          g.rotate(q.a);
          g.scale(ws, Math.cos(q.a) < 0 ? -ws : ws); // never upside down
          const ox = -Math.round(img.width / 2) - (i === 0 ? 1 : 0), oy = -Math.round(img.height / 2);
          g.drawImage(img, ox, oy);
          if (q.hurt > 0) {
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = 0.7;
            g.drawImage(img, ox, oy);
          }
          g.restore();
          q.hurt = Math.max(0, q.hurt - dt);
        }
      }
    }
    // click rings: a chunky pixel circle popping outwards
    rings = rings.filter((r) => {
      r.age += dt;
      const life = r.big ? 0.6 : 0.42, k = r.age / life;
      if (k >= 1) return false;
      const rad = (r.big ? 4 : 3) + (r.big ? 20 : 11) * (1 - (1 - k) * (1 - k) * (1 - k));
      // a two-pixel band that thins to one as it fades
      g.globalAlpha = 1 - k * k;
      const n = Math.max(10, Math.round(rad * 6));
      for (const [dr, col] of k < 0.5 ? ([[0, k < 0.2 ? '#ffffff' : '#c8fbff'], [-1, '#5fe8ff']] as const) : ([[0, '#5fe8ff']] as const)) {
        g.fillStyle = col;
        for (let i = 0; i < n; i++) g.fillRect(Math.round(r.x + Math.cos((i / n) * Math.PI * 2) * (rad + dr)), Math.round(r.y + Math.sin((i / n) * Math.PI * 2) * (rad + dr)), 1, 1);
      }
      // the flash at the centre: a white diamond, then a cross
      if (r.age < 0.1) {
        g.globalAlpha = 1;
        g.fillStyle = '#ffffff';
        const cx = Math.round(r.x), cy = Math.round(r.y), e = r.age < 0.05 ? 2 : 1;
        g.fillRect(cx - e, cy, e * 2 + 1, 1);
        g.fillRect(cx, cy - e, 1, e * 2 + 1);
        if (e > 1) g.fillRect(cx - 1, cy - 1, 3, 3);
      }
      return true;
    });
    // shards: fast and orange, cooling to cyan as they slow; a few little twinkling sparks drift up
    shards = shards.filter((sh) => {
      sh.age += dt;
      if (sh.age >= sh.max) return false;
      const drag = Math.exp(-dt * (sh.spark ? 1.5 : 5.5));
      sh.vx *= drag;
      sh.vy *= drag;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      const k = sh.age / sh.max, x = Math.round(sh.x), y = Math.round(sh.y);
      g.globalAlpha = 1 - k * k;
      if (sh.spark) {
        g.fillStyle = Math.sin(sh.age * 18) > 0 ? '#ffffff' : '#9ff6ff';
        g.fillRect(x, y, 1, 1);
        if (k < 0.5) g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3);
      } else {
        const sp = Math.hypot(sh.vx, sh.vy);
        g.fillStyle = sp > 70 ? '#ffe0a8' : sp > 25 ? '#ff9a45' : '#5fe8ff';
        g.fillRect(x, y, 1, 1);
        // a short streak behind it while it's fast
        if (sp > 25) g.fillRect(Math.round(sh.x - (sh.vx / sp) * 1.5), Math.round(sh.y - (sh.vy / sp) * 1.5), 1, 1);
        if (sp > 70) (g.fillStyle = '#ff9a45'), g.fillRect(Math.round(sh.x - (sh.vx / sp) * 3), Math.round(sh.y - (sh.vy / sp) * 3), 1, 1);
      }
      return true;
    });
    gbits = stepBits(gbits, 0.06, 0.97);
    for (const b of gbits) {
      g.globalAlpha = clamp(b.life * 1.5, 0, 1);
      g.fillStyle = b.c;
      g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
    }
    g.globalAlpha = 1;
  }

  /** A click on the astral theme: a chunky pixel ring pops, shards fly out and cool from orange to cyan. */
  // a star's landing: a gold pixel ring flattened on the grass, and a thin beam that shrinks into it
  let lands: { x: number; y: number; age: number }[] = [];
  // the eye's afterimages while it dashes
  let ghosts: { x: number; y: number; ang: number; img: HTMLCanvasElement; life: number }[] = [];

  function burst(x: number, y: number, big: boolean) {
    rings.push({ x, y, age: 0, big });
    const n = big ? 32 : 20;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.2, 0.2), sp = rand(70, 170) * (big ? 1.6 : 1);
      shards.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, max: rand(0.45, 0.8), spark: false });
    }
    for (let i = 0; i < 3; i++) shards.push({ x: x + rand(-3, 3), y: y + rand(-3, 3), vx: rand(-12, 12), vy: rand(-26, -10), age: 0, max: rand(0.9, 1.4), spark: true });
  }

  /** The sky-worm's pieces, facing right (+x), pixel by pixel: an armoured head with forward prongs and a burning
   *  maw, body plates with an ember core and swept-back cyan fins, a tapering tail with a forked fin and a thruster. */
  function makeWormArt() {
    const make = (W: number, H: number, draw: (px: (x: number, y: number, c: string) => void) => void) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d')!;
      draw((x, y, col) => ((g.fillStyle = col), g.fillRect(Math.round(x), Math.round(y), 1, 1)));
      return c;
    };
    const shell = (px: (x: number, y: number, c: string) => void, cx: number, cy: number, rx: number, ry: number) => {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const nx = (x - cx) / rx, ny = (y - cy) / ry, d = nx * nx + ny * ny;
          if (d > 1) continue;
          px(x, y, d > 0.72 ? '#14111f' : ny < -0.3 ? '#4d4670' : ny > 0.4 ? '#221d36' : '#342e50');
        }
    };
    const line = (px: (x: number, y: number, c: string) => void, x0: number, y0: number, x1: number, y1: number, col: (k: number) => string) => {
      const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let k = 0; k <= n; k++) px(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n, col(k / n));
    };
    const fin = (k: number) => (k > 0.75 ? '#c8fffb' : k > 0.3 ? '#3fe0e6' : '#1c8a96');
    // a curved blade: along a bend from the shoulder, thick at the root, thinning to a pale tip
    const blade = (px: (x: number, y: number, c: string) => void, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => {
      for (let i = 0; i <= 24; i++) {
        const k = i / 24, u = 1 - k;
        const x = u * u * x0 + 2 * u * k * x1 + k * k * x2, y = u * u * y0 + 2 * u * k * y1 + k * k * y2;
        px(x, y, fin(k));
        if (k < 0.55) px(x + 1, y, k < 0.25 ? '#1c8a96' : '#2bb8c4');
        if (k < 0.3) px(x, y + Math.sign(y2 - y0), '#14646e');
      }
    };
    const body = make(14, 21, (px) => {
      // fins first (behind the plate): crescent blades swept back from the shoulder
      for (const sg of [1, -1]) blade(px, 9, 10 + sg * 3, 7, 10 + sg * 10, 1, 10 + sg * 9);
      shell(px, 7, 10, 5.6, 5);
      // a pale dorsal ridge, plate seams, a dark collar at the front
      for (let x = 4; x <= 9; x++) px(x, 6, '#6a6290');
      for (const x of [4, 10]) for (let y = 7; y <= 13; y++) px(x, y, '#1a1629');
      for (let y = 8; y <= 12; y++) px(12, y, '#0e0c18');
      // the ember core
      px(7, 10, '#ffd08a');
      px(8, 10, '#ff7a2a');
      px(7, 9, '#ff5a3c');
      px(7, 11, '#ff5a3c');
      px(6, 10, '#c8332a');
      // small claws forward
      px(12, 6, '#5a5280');
      px(13, 5, '#8a82b0');
      px(12, 14, '#5a5280');
      px(13, 15, '#8a82b0');
    });
    const head = make(22, 23, (px) => {
      for (const sg of [1, -1]) {
        blade(px, 8, 11 + sg * 3, 5, 11 + sg * 12, -1, 11 + sg * 10);
        // the prongs: long and forward, cyan at the tips
        // the prongs: long and forward, curving in, cyan at the tips
        blade(px, 12, 11 + sg * 4, 19, 11 + sg * 9, 21, 11 + sg * 3);
        line(px, 12, 11 + sg * 3, 18, 11 + sg * 5, () => '#3a3456');
      }
      shell(px, 8.5, 11, 7.5, 6.2);
      for (let x = 5; x <= 11; x++) px(x, 6, '#6a6290');
      // the prow, narrowing forward
      for (let x = 14; x <= 19; x++) {
        const hh = Math.max(0, Math.round(2.6 - (x - 14) * 0.45));
        for (let y = 11 - hh; y <= 11 + hh; y++) px(x, y, y === 11 - hh ? '#5a5280' : '#2a2540');
      }
      // eye slits, the burning maw, and a few cracks in the carapace
      px(11, 8, '#ff9a45');
      px(12, 8, '#ffd08a');
      px(11, 14, '#ff9a45');
      px(12, 14, '#ffd08a');
      px(14, 10, '#ff7a2a');
      px(14, 12, '#ff7a2a');
      px(15, 11, '#ffe0a0');
      px(14, 11, '#ffb35a');
      for (const [x, y] of [[6, 8], [7, 9], [9, 14], [10, 13], [4, 11]]) px(x, y, '#ff9a45');
    });
    const tail = make(16, 13, (px) => {
      for (const sg of [1, -1]) blade(px, 7, 6 + sg * 2, 3, 6 + sg * 6, 0, 6 + sg * 6);
      for (let x = 3; x <= 14; x++) {
        const hh = Math.min(4.5, 0.8 + (x - 3) * 0.4);
        for (let y = Math.round(6 - hh); y <= Math.round(6 + hh); y++) {
          const ny = (y - 6) / hh;
          px(x, y, Math.abs(ny) > 0.8 ? '#14111f' : ny < -0.3 ? '#4d4670' : ny > 0.4 ? '#221d36' : '#342e50');
        }
      }
      px(10, 6, '#ff7a2a');
      px(9, 6, '#c8332a');
      // the thruster
      px(2, 6, '#ffd08a');
      px(1, 6, '#ff9a45');
      px(2, 5, '#ff7a2a');
      px(2, 7, '#ff7a2a');
    });
    return { head, body, tail };
  }

  /** The astral sky this frame: the painted sky, coloured stars twinkling, now and then a shooting star. */
  function drawSkyNow(c: HTMLCanvasElement, t: number, dt: number) {
    const g = c.getContext('2d')!;
    g.drawImage(sky!, 0, 0);
    for (const s of twinkles) {
      const a = Math.max(0, Math.sin(t * 0.8 + s.ph));
      if (a < 0.3) continue;
      g.fillStyle = s.ph % 1 > 0.5 ? `rgba(150,240,255,${(a - 0.3) * 1.1})` : `rgba(255,200,140,${(a - 0.3) * 1.1})`;
      g.fillRect(s.x, s.y, 1, 1);
      if (a > 0.85) g.fillRect(s.x - 1, s.y, 3, 1), g.fillRect(s.x, s.y - 1, 1, 3);
    }
    if (!shooting && (nextShoot -= dt) <= 0) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      shooting = { x: rand(lw * 0.2, lw * 0.8), y: rand(lh * 0.03, lh * 0.25), vx: dir * rand(110, 160), vy: rand(35, 60), life: 1 };
      nextShoot = rand(4, 9);
    }
    if (shooting) {
      const sh = shooting;
      sh.x += sh.vx * dt;
      sh.y += sh.vy * dt;
      sh.life -= dt / 0.9;
      // an orange tail fading behind a cyan head
      for (let k = 0; k < 14; k++) {
        g.fillStyle = k < 2 ? `rgba(200,250,255,${sh.life})` : `rgba(255,${170 - k * 5},80,${sh.life * (1 - k / 14) * 0.8})`;
        g.fillRect(Math.round(sh.x - (sh.vx / 140) * k), Math.round(sh.y - (sh.vy / 140) * k), 1, 1);
      }
      if (sh.life <= 0) shooting = null;
    }
    return c;
  }

  function paintSky() {
    sky = document.createElement('canvas');
    sky.width = lw;
    sky.height = lh;
    const g = sky.getContext('2d')!;
    // a smooth deep-blue night gradient, dithered between bands (ImageData: one pass, not a fillRect per pixel)
    const bands = [[8, 14, 40], [11, 20, 52], [15, 27, 64], [20, 35, 76], [27, 44, 86], [36, 54, 94], [48, 64, 100], [62, 74, 104], [78, 84, 106]];
    const img = g.createImageData(lw, lh);
    const horizon = lh * 0.8;
    for (let y = 0; y < lh; y++) {
      const f = clamp(y / horizon, 0, 0.999) * (bands.length - 1);
      const i = Math.floor(f), frac = f - i;
      for (let x = 0; x < lw; x++) {
        const d = ((x + y * 2) % 4) / 4;
        const c = bands[Math.min(bands.length - 1, frac > 0.75 + d * 0.25 ? i + 1 : i)];
        const o = (y * lw + x) * 4;
        img.data[o] = c[0];
        img.data[o + 1] = c[1];
        img.data[o + 2] = c[2];
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // stars, mostly up top; a few bigger ones
    for (let i = 0; i < (lw * lh) / 380; i++) {
      const x = Math.floor(hash(i * 3.1) * lw), y = Math.floor(hash(i * 7.7) ** 1.6 * lh * 0.62);
      g.fillStyle = hash(i * 1.3) > 0.7 ? 'rgba(255,250,230,.8)' : 'rgba(200,215,255,.4)';
      g.fillRect(x, y, 1, 1);
      if (hash(i * 5.9) > 0.97) g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3);
    }
    // moonlight spreading through the sky in dithered rings
    for (let y = -60; y <= 60; y++) for (let x = -60; x <= 60; x++) {
      const d = Math.hypot(x, y) / 60;
      if (d < 1 && (1 - d) * 5 > ((x + y * 2) & 3) + 0.6) (g.fillStyle = 'rgba(190,210,255,.07)'), g.fillRect(Math.round(lw * 0.8) + x, Math.round(lh * 0.17) + y, 1, 1);
    }
    // the moon: big and pale, a crescent's shadow on one side, a few craters
    const mx = Math.round(lw * 0.8), my = Math.round(lh * 0.17), R = 16;
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = x * x + y * y;
        if (d > R * R) continue;
        const sh = (x + 5) * (x + 5) + (y - 3) * (y - 3) > (R + 2) * (R + 2);
        g.fillStyle = sh ? '#b9b39c' : d > (R - 1) * (R - 1) ? '#dcd6c0' : '#efead6';
        g.fillRect(mx + x, my + y, 1, 1);
      }
    g.fillStyle = '#d2ccb5';
    for (const [cx, cy, r] of [[-5, -4, 3], [5, 3, 2], [2, -9, 2], [-2, 7, 2], [8, -5, 1]] as const)
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r) g.fillRect(mx + cx + x, my + cy + y, 1, 1);
  }

  /** The Astral Infection's own sky (that theme only): a deep violet night with a nebula across it, coloured stars,
   *  a small cyan world and a dark astral moon cracked with orange. Drawn behind the tinted world, so it keeps its colour. */
  function paintAstralSky() {
    sky = document.createElement('canvas');
    sky.width = lw;
    sky.height = lh + 1;
    const g = sky.getContext('2d')!;
    const bands = [[9, 6, 20], [13, 8, 28], [19, 11, 38], [26, 15, 48], [35, 20, 58], [46, 26, 66], [60, 33, 72], [76, 42, 76], [92, 52, 78]];
    // smooth value noise, a few octaves (its random points worked out once: a sine for each of millions of lookups froze the page)
    const lattice = Float32Array.from({ length: 65536 }, (_, i) => hash((i & 255) * 57.3 + (i >> 8) * 311.7 + 0.5));
    const vn = (x: number, y: number) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
      const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
      const at = (a: number, b: number) => lattice[(b & 255) * 256 + (a & 255)];
      const top = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx, bot = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
      return top + (bot - top) * sy;
    };
    const fbm = (x: number, y: number) => vn(x, y) * 0.55 + vn(x * 2.1, y * 2.1) * 0.3 + vn(x * 4.3, y * 4.3) * 0.15;
    const img = g.createImageData(lw, lh + 1);
    const horizon = lh * 0.8;
    for (let y = 0; y <= lh; y++) {
      const f = clamp(y / horizon, 0, 0.999) * (bands.length - 1);
      const i = Math.floor(f), frac = f - i;
      for (let x = 0; x < lw; x++) {
        const d = ((x + y * 2) % 4) / 4;
        const c = [...bands[Math.min(bands.length - 1, frac > 0.75 + d * 0.25 ? i + 1 : i)]];
        // the nebula: a soft river of violet light running across the sky, wisps of cyan along its edges,
        // dark dust lanes through it; stepped into a few dithered levels so it stays pixel art
        const mid = lh * 0.26 + (x - lw / 2) * 0.22 + Math.sin(x / 37) * lh * 0.05;
        const band = Math.exp(-(((y - mid) / (lh * 0.13)) ** 2));
        const o = (y * lw + x) * 4;
        if (band < 0.03) { // clear of the nebula
          img.data[o] = c[0], (img.data[o + 1] = c[1]), (img.data[o + 2] = c[2]), (img.data[o + 3] = 255);
          continue;
        }
        const n = fbm(x / 34, y / 22);
        const v = band * clamp((n - 0.3) * 2.2, 0, 1);
        const lv = Math.floor(clamp(v * 3.6 + (d - 0.4) * 0.5, 0, 3));
        const add = [[0, 0, 0], [22, 10, 34], [44, 20, 62], [78, 40, 98]][lv];
        const wisp = band * clamp((fbm(x / 18 + 9, y / 12) - 0.55) * 4, 0, 1);
        const cy = wisp > 0.35 + d * 0.3 ? 1 : 0;
        const dust = band > 0.3 && fbm(x / 14 + 3, y / 9 + 7) > 0.66 ? 0.6 : 1;
        img.data[o] = (c[0] + add[0] + cy * 6) * dust;
        img.data[o + 1] = (c[1] + add[1] + cy * 34) * dust;
        img.data[o + 2] = (c[2] + add[2] + cy * 40) * dust;
        img.data[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    // stars: more than the overworld's, in the infection's colours
    const tints = ['rgba(255,250,240,.85)', 'rgba(170,240,255,.7)', 'rgba(255,190,120,.7)', 'rgba(230,180,255,.6)', 'rgba(200,200,255,.35)'];
    for (let i = 0; i < (lw * lh) / 150; i++) {
      const x = Math.floor(hash(i * 3.1) * lw), y = Math.floor(hash(i * 7.7) ** 1.4 * lh * 0.66);
      g.fillStyle = tints[Math.floor(hash(i * 1.3) * tints.length)];
      g.fillRect(x, y, 1, 1);
      if (hash(i * 5.9) > 0.975) g.fillRect(x - 1, y, 3, 1), g.fillRect(x, y - 1, 1, 3);
    }
    const disc = (cx: number, cy: number, R: number, paint: (x: number, y: number, d: number) => string | null) => {
      for (let y = -R; y <= R; y++)
        for (let x = -R; x <= R; x++) {
          const d = Math.hypot(x, y);
          if (d > R + 0.3) continue;
          const col = paint(x, y, d);
          if (col) (g.fillStyle = col), g.fillRect(cx + x, cy + y, 1, 1);
        }
    };
    // a small far-off cyan world
    disc(Math.round(lw * 0.14), Math.round(lh * 0.12), 4, (x, y) => (x + y > 2 ? '#2a7f99' : x + y > -2 ? '#4fc6de' : '#9af2ff'));
    // the dark astral moon: violet-grey rock, a cyan rim where it's lit, glowing orange cracks; a faint halo round it
    const mx = Math.round(lw * 0.8), my = Math.round(lh * 0.17), R = 17;
    for (let k = 0; k < 3; k++) disc(mx, my, R + 6 - k * 2, (x, y, d) => (d > R + 4 - k * 2 && (x + y + k) % 2 === 0 ? `rgba(160,120,220,${0.06 + k * 0.04})` : null));
    disc(mx, my, R, (x, y, d) => {
      const lit = (x - 6) * (x - 6) + (y + 5) * (y + 5) < (R + 3) * (R + 3);
      if (d > R - 1) return lit && x - y < 0 ? '#7af0ff' : '#3a3150';
      return lit ? (hash(x * 13 + y * 7) > 0.85 ? '#4a4166' : '#544a72') : hash(x * 13 + y * 7) > 0.85 ? '#2a2340' : '#332a4a';
    });
    g.fillStyle = '#ff9a45';
    for (const [x0, y0, len, dir] of [[-9, -3, 12, 0.4], [-2, 4, 10, -0.5], [3, -10, 8, 1.3], [-6, 8, 7, -1.1]] as const) {
      let x = x0, y = y0, a = dir;
      for (let k = 0; k < len; k++) {
        if (x * x + y * y < (R - 2) * (R - 2)) {
          g.fillStyle = k % 3 === 0 ? '#ffd08a' : '#ff9a45';
          g.fillRect(mx + Math.round(x), my + Math.round(y), 1, 1);
        }
        a += (hash(x0 * 31 + k * 7) - 0.5) * 1.2;
        x += Math.cos(a);
        y += Math.sin(a);
      }
    }
  }

  /** a puffy cloud: overlapping round lumps, lit on top */
  function cloudSprite(cw: number): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = cw + 4;
    c.height = Math.round(cw * 0.45) + 4;
    const g = c.getContext('2d')!;
    const lumps = Array.from({ length: 5 }, (_, i) => ({ x: 2 + cw * (0.15 + i * 0.17) + rand(-2, 2), y: c.height * 0.62 - Math.sin((i / 4) * Math.PI) * c.height * 0.28, r: cw * (0.12 + Math.sin((i / 4) * Math.PI) * 0.1) }));
    const blob = (col: string, dy: number, k: number) => {
      g.fillStyle = col;
      for (const l of lumps) pixelDisc(g, l.x, l.y + dy, l.r * k);
      g.fillRect(Math.round(lumps[0].x), Math.round(c.height * 0.62 + dy), Math.round(lumps[4].x - lumps[0].x), Math.round(c.height * 0.2 * k));
    };
    blob('#22325a', 1, 1);
    blob('#2c3e68', 0, 0.92);
    blob('#374a74', -1.5, 0.6);
    return c;
  }

  /** a strip of hills with pixel trees on top (transparent around it), a little wider than the screen for parallax */
  function hillLayer(base: number, amp: number, hill: string, tree: string, seed: number, treeEvery: number) {
    const c = document.createElement('canvas');
    c.width = lw + 120;
    c.height = lh;
    const g = c.getContext('2d')!;
    const top: number[] = [];
    for (let x = 0; x < c.width; x++) {
      const y = Math.round(base + Math.sin(x * 0.011 + seed) * amp + Math.sin(x * 0.029 + seed * 2) * amp * 0.45);
      top.push(y);
      g.fillStyle = hill;
      g.fillRect(x, y, 1, lh - y);
    }
    // a forest of tall broadleaf trees: thin trunks, round lumpy crowns, the odd branch tuft
    g.fillStyle = tree;
    for (let x = 6; x < c.width - 6; x += treeEvery + Math.floor(hash(x + seed) * treeEvery)) {
      const y = top[x], th = 22 + Math.floor(hash(x * 3 + seed) * 26), r = 6 + Math.floor(hash(x + seed * 5) * 5);
      g.fillRect(x - 1, y - th, 2, th);
      if (hash(x * 4.4 + seed) > 0.5) {
        const by = y - Math.round(th * 0.5), sd = hash(x * 7 + seed) > 0.5 ? 1 : -1;
        g.fillRect(sd > 0 ? x + 1 : x - 4, by, 3, 1);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 5) g.fillRect(x + sd * 5 + dx, by - 1 + dy, 1, 1);
      }
      const crown = [[0, 0, 1], [-r * 0.6, r * 0.35, 0.7], [r * 0.6, r * 0.35, 0.7], [0, -r * 0.45, 0.75]] as const;
      for (const [ox, oy, k] of crown) {
        const rr = Math.round(r * k);
        for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) if (dx * dx + dy * dy <= rr * rr + 1) g.fillRect(Math.round(x + ox + dx), Math.round(y - th + oy + dy), 1, 1);
      }
      g.fillStyle = 'rgba(150,190,235,.13)'; // the side the moon's on
      for (const [ox, oy, k] of crown) pixelDisc(g, x + ox + r * 0.25, y - th + oy - r * 0.3, r * k * 0.55);
      g.fillStyle = tree;
    }
    // mist gathering low down (dithered)
    g.globalCompositeOperation = 'source-atop';
    for (let lv = 1; lv <= 4; lv++) {
      const cell = document.createElement('canvas'); // one 4×2 dither cell per level
      cell.width = 4;
      cell.height = 2;
      const q = cell.getContext('2d')!;
      q.fillStyle = 'rgba(120,160,210,.09)';
      for (let i = 0; i < 8; i++) if ([0, 2, 1, 3, 3, 1, 2, 0][i] < lv) q.fillRect(i % 4, i >> 2, 1, 1);
      g.fillStyle = g.createPattern(cell, 'repeat')!;
      const y0 = Math.round(base - 26 + (lh - base + 26) * (0.22 + (lv - 1) * 0.11));
      g.fillRect(0, y0, c.width, lv < 4 ? Math.round((lh - base + 26) * 0.11) : lh);
    }
    g.globalCompositeOperation = 'source-over';
    return c;
  }

  // world-gen seeds and the surface row, kept so the depths can be regrown without touching the surface
  let s1 = 0, s2 = 0, baseRow = 0;
  /** what a cell starts as. Nothing above the underworld depends on how deep the world is, so the depths can be
   *  cut or extended (to fit the page) without changing anything above them */
  function cell(r: number, c: number): number {
    const d = r - surf[c];
    if (d < 0) return AIR;
    if (d === 0) return GRASS;
    const n0 = hash(r * 13.1 + c * 7.3 + s2);
    // the underworld: ash, a band of hellstone, a big open cavern, and lava pooled at the bottom
    const uwr = uw + Math.round(Math.sin(c * 0.13 + s1) * 1.6 + Math.sin(c * 0.37 + s2) * 0.8);
    if (r >= uwr) {
      if (r >= rows - 2) return ASH;
      if (r >= uwr + 4 && (r >= rows - 8 || noise2(c * 0.09, r * 0.22) > 0.38)) return AIR;
      return n0 > 0.86 ? HELL : ASH;
    }
    // big caverns in the stone layers, more of them the deeper it goes
    const f = clamp((r - baseRow) / 90, 0, 1);
    if (d > 16 && noise2(c * 0.11, r * 0.14) > 0.66 - f * 0.08) return AIR;
    // a long winding tunnel through the stone
    if (d > 16 && Math.abs(r - (baseRow + 25 + Math.sin(c * 0.08 + s2) * 4)) < 1.1 + noise2(c * 0.2, 3) * 1.4) return AIR;
    // rarer, richer ore further down
    if (d > 10) {
      if (n0 > 0.955 - f * 0.02) return GEM;
      if (n0 > 0.915 - f * 0.03) return GOLD;
      if (n0 > 0.86 - f * 0.02) return COPPER;
    }
    const dirtDepth = 4 + Math.round(hash(c * 1.9 + s1) * 3);
    const n = n0;
    // winding caves a little way down (open, with the wall behind showing)
    const cave = Math.sin(c * 0.19 + s1 * 2) * 2.2 + Math.sin(c * 0.07 + s2) * 3;
    if (d > 6 && Math.abs(r - (surf[c] + 9 + cave)) < 1.2 + Math.sin(c * 0.31 + s2) * 1.1) return AIR;
    if (d <= dirtDepth) return n > 0.93 ? STONE : DIRT;
    if (n > 0.955) return GEM;
    if (n > 0.92) return GOLD;
    if (n > 0.86) return COPPER;
    return n < 0.07 ? DIRT : STONE;
  }

  /** how deep the world goes below the first screen (art px): as far as the page scrolls, so the view sinks
   *  one to one with it, but always deep enough for the caves and the underworld, and at most a few screens */
  const fitDeep = () => {
    const page = Math.max(0, document.documentElement.scrollHeight - innerHeight) / P;
    const least = (baseRow + 4 + 46) * B - lh;
    return Math.round(clamp(page, least, lh * DEPTH_SCREENS));
  };

  /** torches on cavern floors and a few chests, from row r0 down to the underworld */
  function decorateCaves(r0: number) {
    const floors: { r: number; c: number }[] = [];
    for (let r = r0; r < uw; r++)
      for (let c = 2; c < cols - 2; c++) if (!solid(r, c) && !solid(r - 1, c) && solid(r + 1, c) && solid(r + 1, c - 1) && solid(r + 1, c + 1)) floors.push({ r, c });
    const bands = Math.max(1, Math.round((uw - r0) / 18));
    for (let b = 0; b < bands; b++) {
      const lo = r0 + ((uw - r0) * b) / bands, hi = r0 + ((uw - r0) * (b + 1)) / bands;
      const here = floors.filter((f) => f.r >= lo && f.r < hi);
      if (!here.length) continue;
      const t = here[Math.floor(rand(0, here.length))];
      torches.push({ x: t.c * B + 4, y: (t.r + 1) * B });
      const ch = here.filter((f) => Math.abs(f.c - t.c) > 4 && b % 2 === 0);
      if (ch.length) {
        const k = ch[Math.floor(rand(0, ch.length))];
        chests.push({ r: k.r, c: k.c, open: -1 });
      }
    }
  }

  /** Cut or extend the depths to `deep` art px below the first screen. Everything from a little above the old
   *  (or new) underworld is regrown; the surface, the caves and whatever happened up there stay as they are. */
  function setDepth(deep: number) {
    const newRows = Math.ceil((lh + deep) / B) + 1;
    if (newRows === rows || !ground) return;
    const keep = Math.max(baseRow + 20, Math.min(uw, newRows - 17) - 12);
    wh = lh + deep;
    rows = newRows;
    uw = rows - 17;
    const fresh = Array.from({ length: rows - keep }, (_, i) => Array.from({ length: cols }, (_, c) => cell(keep + i, c)));
    grid = grid.slice(0, keep).concat(fresh);
    orig = orig.slice(0, keep).concat(fresh.map((row) => row.slice()));
    lava = grid.map((row, r) => row.map((k) => k === AIR && r >= rows - 6 && r < rows - 2));
    mined = mined.filter((m) => m.r < keep);
    for (const k of [...dmg.keys()]) if (+k.split(',')[0] >= keep) dmg.delete(k);
    chests = chests.filter((ch) => ch.r < keep - 1);
    torches = torches.filter((o) => o.y / B - 1 < keep - 1);
    decorateCaves(keep);
    // keep the painted rows above the cut; repaint the rest
    const old = ground;
    ground = document.createElement('canvas');
    ground.width = lw;
    ground.height = rows * B;
    ground.getContext('2d')!.drawImage(old, 0, 0, lw, keep * B, 0, 0, lw, keep * B);
    markDirty(keep, rows - 1);
  }

  function buildWorld() {
    cols = Math.ceil(lw / B) + 1;
    baseRow = Math.floor((lh * (w < 700 ? 0.8 : 0.78)) / B);
    wh = lh + fitDeep();
    rows = Math.ceil(wh / B) + 1;
    uw = rows - 17;
    nseed = rand(0, 100);
    s1 = rand(0, 10);
    s2 = rand(0, 10);
    surf = Array.from({ length: cols }, (_, c) => baseRow + Math.round(Math.sin(c * 0.21 + s1) * 1.2 + Math.sin(c * 0.067 + s2) * 2.6 + Math.sin(c * 0.5 + s1 * 3) * 0.4));
    grid = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => cell(r, c)));
    // lava fills the bottom of the underworld cavern
    lava = grid.map((row, r) => row.map((k) => k === AIR && r >= rows - 6 && r < rows - 2));
    orig = grid.map((row) => row.slice());
    dmg.clear();
    mined = [];
    toppling = [];
    regrow = [];
    if (astral && !forever) dispatchEvent(new CustomEvent('samoilov:astral', { detail: false }));
    astral = null;
    motes = [];
    treeHits.clear();
    // trees and a torch on the surface, away from the edges
    trees = [];
    treeCols = new Set();
    const want = w < 700 ? 3 : Math.round(clamp(lw / 110, 4, 8));
    for (let i = 0; i < 40 && trees.length < want; i++) {
      const c = 2 + Math.floor(rand(0, cols - 4));
      if (trees.every((t) => Math.abs(t.c - c) > 7)) {
        const hgt = 48 + Math.floor(rand(0, 30));
        const branches = Array.from({ length: 1 + Math.floor(rand(0, 3)) }, (_, j) => ({ y: Math.round(hgt * (0.3 + j * 0.2 + rand(0, 0.08))), side: j % 2 ? 1 : -1 }));
        trees.push({ c, hgt, r: 11 + Math.floor(rand(0, 4)), branches });
      }
    }
    trees.forEach((t) => treeCols.add(t.c));
    torches = [];
    for (let i = 0; i < 30 && torches.length < (w < 700 ? 2 : 3); i++) {
      const c = 1 + Math.floor(rand(0, cols - 2));
      if (!treeCols.has(c) && trees.every((t) => Math.abs(t.c - c) > 2) && torches.every((o) => Math.abs(o.x / B - c) > 10)) torches.push({ x: c * B + 4, y: surf[c] * B });
    }
    // down in the caves: torches on cavern floors, and a few chests
    chests = [];
    decorateCaves(baseRow + 14);
    // grass tufts and the odd flower
    tufts = [];
    for (let x = 0; x < lw; x += 2) {
      if (hash(x * 0.7) < 0.35) continue;
      const flower = hash(x * 2.3) > 0.94 ? (hash(x) > 0.5 ? '#e86a8a' : '#f2d36a') : null;
      tufts.push({ x, h: flower ? 5 : 2 + Math.floor(hash(x * 1.1) * 4), c: hash(x * 3.7) > 0.5 ? '#2fcc3e' : '#28b03a', flower, bend: 0 });
    }
    markDirty(0, rows - 1);
  }

  /** repaint rows r0..r1 of the ground (all of it when the world is built; a few rows after a dig) */
  function paintGround(r0: number, r1: number) {
    if (!ground || ground.width !== lw || ground.height !== rows * B) {
      ground = ground ?? document.createElement('canvas');
      ground.width = lw;
      ground.height = rows * B;
    }
    r0 = clamp(r0, 0, rows - 1);
    r1 = clamp(r1, 0, rows - 1);
    const g = ground.getContext('2d')!;
    g.save();
    g.beginPath();
    g.rect(0, r0 * B, lw, (r1 - r0 + 1) * B);
    g.clip();
    g.clearRect(0, r0 * B, lw, (r1 - r0 + 1) * B);
    for (let r = r0; r <= r1; r++)
      for (let c = 0; c < cols; c++) {
        const k = grid[r][c], x = c * B, y = r * B;
        const depth = r - surf[c];
        if (lava[r][c]) {
          // lava: bright on top, deep orange below
          const top = !lava[r - 1]?.[c];
          g.fillStyle = '#f0561c';
          g.fillRect(x, y, B, B);
          g.fillStyle = '#c83a14';
          for (let i = 0; i < 4; i++) g.fillRect(x + Math.floor(hash(r * 5 + c * 9 + i) * 7), y + 2 + Math.floor(hash(r * 3 + c * 11 + i) * 5), 2, 1);
          if (top) (g.fillStyle = '#ffb347'), g.fillRect(x, y, B, 2), (g.fillStyle = '#ffe08a'), g.fillRect(x + ((c * 3) % 5), y, 2, 1);
          continue;
        }
        if (k === AIR) {
          if (depth > 0) g.drawImage(wallFor(r, c), x, y);
        } else {
          g.drawImage(tiles[k][Math.floor(hash(r * 31 + c * 17) * 3)], x, y);
          const up = solid(r - 1, c), left = solid(r, c - 1), right = solid(r, c + 1), down = solid(r + 1, c) || r + 1 >= rows;
          // grass creeps down the open side of a grassy step
          if (k === GRASS) {
            for (const [open, gx] of [[!left, x], [!right, x + B - 1]] as const)
              if (open) for (let yy = 0; yy < B - 1; yy++) if (hash(c * 3 + yy * 7 + gx) < 0.85 - yy * 0.1) (g.fillStyle = yy < 2 ? '#2fcc3e' : '#1e8a2c'), g.fillRect(gx, y + yy, 1, 1);
          }
          // a thin dark outline where a block meets open air
          g.fillStyle = 'rgba(12,8,6,.6)';
          if (!left) g.fillRect(x, y, 1, B);
          if (!right) g.fillRect(x + B - 1, y, 1, B);
          if (!down) g.fillRect(x, y + B - 1, B, 1);
          if (!up && k !== GRASS) g.fillRect(x, y, B, 1);
          // rounded corners where two sides are open (cut back to what's behind)
          const behind = (cx: number, cy: number) => {
            if (depth > 0) g.drawImage(wallFor(r, c), cx - x, cy - y, 2, 2, cx, cy, 2, 2);
            else g.clearRect(cx, cy, 2, 2);
          };
          if (!up && !left) behind(x, y), g.clearRect(x + 2, y, 1, 1), g.clearRect(x, y + 2, 1, 1);
          if (!up && !right) behind(x + B - 2, y), g.clearRect(x + B - 3, y, 1, 1), g.clearRect(x + B - 1, y + 2, 1, 1);
          if (!down && !left && r + 1 < rows) behind(x, y + B - 2);
          if (!down && !right && r + 1 < rows) behind(x + B - 2, y + B - 2);
        }
        // it gets darker the deeper you go (torches and your cursor light the caves); the underworld glows red
        if (depth > 0) {
          const hot = clamp((r - (uw - 10)) / 12, 0, 1);
          const dark = Math.min(0.36, 0.04 + depth * 0.045) * (1 - hot) + 0.12 * hot;
          g.fillStyle = `rgba(6,8,16,${dark})`;
          g.fillRect(x, y, B, B);
          if (hot > 0) (g.fillStyle = `rgba(150,40,10,${0.22 * hot})`), g.fillRect(x, y, B, B);
        }
      }
    for (const t of trees) if (!shaking.has(t)) drawTree(g, t, t.c * B + 2, surf[t.c] * B);
    // torch posts
    for (const o of torches) {
      g.fillStyle = '#6e4a2c';
      g.fillRect(o.x, o.y - 7, 1, 7);
    }
    // dusk over everything on the ground
    // (lighter underground, where the cave lighting does the work)
    const deepRow = Math.max(...surf) + 6;
    if (r0 < deepRow) (g.fillStyle = 'rgba(14,22,48,.38)'), g.fillRect(0, r0 * B, lw, (Math.min(r1, deepRow - 1) - r0 + 1) * B);
    // (and none over the lava: it should glow)
    const lavaRow = rows - 7, d0 = Math.max(r0, deepRow), d1 = Math.min(r1, lavaRow - 1);
    if (d1 >= d0) (g.fillStyle = 'rgba(14,22,48,.2)'), g.fillRect(0, d0 * B, lw, (d1 - d0 + 1) * B);
    g.restore();
    dirtyFrom = rows;
    dirtyTo = -1;
  }

  /** One tree, its trunk's foot at (bx, by): drawn into the ground canvas, or into a sprite when it's felled. */
  function drawTree(g: CanvasRenderingContext2D, t: Tree, bx: number, by: number) {
    // trees: a tall trunk with bark lines and flared roots, a few branches with leaf tufts, a big lobed crown
    const rec = t.leaves ? null : (t.leaves = [] as number[]);
    const leaf = (cx: number, cy: number, rr: number, seed: number) => {
      for (let dy = -rr; dy <= rr; dy++)
        for (let dx = -rr - 1; dx <= rr + 1; dx++) {
          const d = (dx * dx) / 1.15 + dy * dy;
          if (d > rr * rr + hash(dx * 3 + dy * 7 + seed) * rr * 1.2) continue;
          const lit = dx + dy * 1.4 < -rr * 0.5, shade = dy > rr * 0.45 || dx + dy > rr * 0.8;
          const n = hash(dx * 5.1 + dy * 9.3 + seed);
          g.fillStyle = lit ? (n > 0.5 ? '#4fd85a' : '#3ec44c') : shade ? '#17702c' : n > 0.85 ? '#3ec44c' : '#27a03c';
          g.fillRect(cx + dx, cy + dy, 1, 1);
          rec?.push(cx + dx - bx, cy + dy - by);
        }
    };
    {
      const tw = 4;
      for (let y = by - t.hgt; y < by; y++) {
        for (let x = 0; x < tw; x++) {
          g.fillStyle = x === 0 ? '#3e2616' : x === tw - 1 ? '#6e4a2c' : (y + x * 3) % 7 === 0 ? '#4a2f1c' : '#5a3a22';
          g.fillRect(bx + x, y, 1, 1);
        }
      }
      // root flare
      g.fillStyle = '#4a2f1c';
      g.fillRect(bx - 2, by - 2, 2, 2);
      g.fillRect(bx - 1, by - 3, 1, 1);
      g.fillRect(bx + tw, by - 2, 2, 2);
      g.fillRect(bx + tw, by - 3, 1, 1);
      for (const br of t.branches) {
        const y = by - br.y, x0 = br.side > 0 ? bx + tw : bx - 5;
        g.fillStyle = '#4a2f1c';
        g.fillRect(x0, y, 5, 1);
        g.fillRect(br.side > 0 ? x0 + 4 : x0, y - 1, 1, 1);
        leaf(br.side > 0 ? bx + tw + 7 : bx - 7, y - 2, 4, t.c + br.y);
      }
      const cx = bx + 2, cy = by - t.hgt - 4;
      leaf(cx - Math.round(t.r * 0.7), cy + 3, Math.round(t.r * 0.7), t.c * 3);
      leaf(cx + Math.round(t.r * 0.7), cy + 3, Math.round(t.r * 0.7), t.c * 5);
      leaf(cx, cy, t.r, t.c);
      leaf(cx, cy - Math.round(t.r * 0.6), Math.round(t.r * 0.65), t.c * 7);
    }
  }

  /** A tree drawn on its own (foot at ox, oy), with the same dusk the ground gets. */
  function treeSprite(tr: Tree) {
    const W = tr.r * 4 + 30, H = tr.hgt + tr.r * 2 + 12;
    const img = document.createElement('canvas');
    img.width = W;
    img.height = H;
    const ox = Math.round(W / 2) - 2, oy = H - 1;
    const ig = img.getContext('2d')!;
    drawTree(ig, tr, ox, oy);
    ig.globalCompositeOperation = 'source-atop';
    ig.fillStyle = 'rgba(14,22,48,.38)';
    ig.fillRect(0, 0, W, H);
    return { img, ox, oy, H };
  }
  const treeRows = (tr: Tree): [number, number] => [Math.floor((surf[tr.c] * B - tr.hgt - tr.r * 2 - 12) / B) - 1, surf[tr.c]];

  /** Brush through a crown fast and the tree shakes (lifted out of the ground picture while it sways); now and
   *  then an acorn drops out, or a squirrel bolts. */
  function shake(tr: Tree, t: number) {
    shaking.set(tr, { ...treeSprite(tr), t0: t });
    shakeCool.set(tr, t + 2.5);
    markDirty(...treeRows(tr));
    const bx = tr.c * B + 4, cy = surf[tr.c] * B - tr.hgt - 4;
    for (let i = 0; i < 5; i++) bits.push(bit({ x: bx + rand(-tr.r, tr.r), y: cy + rand(-tr.r * 0.6, tr.r * 0.4), vx: rand(-0.4, 0.4), vy: rand(-0.3, 0.4), decay: rand(0.012, 0.02), r: 1, c: Math.random() < 0.5 ? '#3ec44c' : '#27a03c' }));
    const roll = Math.random();
    if (roll < 0.18) items.push({ x: bx - 2 + rand(-tr.r * 0.5, tr.r * 0.5), y: cy, vx: rand(-0.4, 0.4), vy: -0.6, kind: -4, star: false, age: 0, landed: false });
    else if (roll < 0.3 && !squirrel) {
      const dir = bx < lw / 2 ? -1 : 1; // off to the nearer edge
      squirrel = { x: bx, y: cy + tr.r * 0.3, vy: 0, dir, onGround: false, hop: 0 };
    }
  }

  /** Take a tree out of the ground and set it toppling, away from the side it was chopped from. */
  function fell(tr: Tree, dir: number, t: number) {
    treeHits.delete(tr);
    trees = trees.filter((q) => q !== tr);
    treeCols.delete(tr.c);
    shaking.delete(tr);
    const bx = tr.c * B + 2, by = surf[tr.c] * B;
    const { img, ox, oy, H } = treeSprite(tr);
    toppling.push({ img, px: bx + 2, py: by, ox: ox + 2, oy, ang: 0, av: 0.15, dir, t: tr, lie: 0 });
    markDirty(Math.floor((by - H) / B) - 1, Math.ceil(by / B));
    regrow.push({ t: tr, at: t + rand(40, 70) });
  }

  /** The meteor lands: a crater, astral ore round its rim, a quake, and the infection starts spreading. */
  function crash(x: number) {
    const r0 = crater(x);
    quake = 1;
    for (let i = 0; i < 40; i++) bits.push(bit({ x, y: r0 * B, vx: rand(-2.2, 2.2), vy: rand(-3.2, -0.6), decay: rand(0.015, 0.03), r: 1, c: ['#3fd8ff', '#ffa25a', '#9a92b4', '#ffffff'][i % 4] }));
    dispatchEvent(new CustomEvent('samoilov:astral', { detail: true })); // the save point's pylon turns astral too
    dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: 'The Astral Infection has spread', body: 'Something fell from the stars…', icon: '✦' } }));
  }

  /** The hole the meteor leaves, ringed with astral ore. Returns the surface row there. */
  function crater(x: number) {
    const c0 = clamp(Math.floor(x / B), 2, cols - 3), r0 = surf[c0];
    for (let dc = -3; dc <= 3; dc++)
      for (let dr = -1; dr <= 3; dr++) {
        const r = r0 + dr, c = c0 + dc;
        if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
        const d = Math.hypot(dc, dr * 1.3);
        if (d < 2.4) grid[r][c] = AIR;
        else if (d < 3.6 && grid[r][c] !== AIR) grid[r][c] = ASTRAL;
      }
    markDirty(r0 - 3, r0 + 5);
    return r0;
  }

  /** The meteor's landing spot and the monoliths that rise round it. */
  function infection(x: number, meteor: boolean): NonNullable<typeof astral> {
    // dark astral monoliths, cracked with orange, rise round the crater as the infection reaches them
    // spaced out (never overlapping), each standing on flat ground clear of trees, alternating sides of the crater
    const spires: { x: number; h: number; w: number; lean: number }[] = [];
    const want = w < 700 ? 4 : 7;
    const flat = (cx: number, half: number) => {
      const g = groundY(cx);
      for (let dx = -half - 1; dx <= half + 1; dx += 2) if (groundY(cx + dx) !== g || treeCols.has(Math.floor((cx + dx) / B))) return false;
      return true;
    };
    for (let tries = 0; spires.length < want && tries < 200; tries++) {
      const sw = Math.round(rand(9, 13)), side = tries % 2 ? 1 : -1;
      const cx = Math.round(x + side * rand(16, lw * 0.45));
      if (cx < sw || cx > lw - sw || !flat(cx, sw / 2) || spires.some((s) => Math.abs(s.x - cx) < (s.w + sw) / 2 + 8)) continue;
      spires.push({ x: cx, h: Math.round(rand(30, 56)), w: sw, lean: rand(-0.04, 0.04) });
    }
    return { x, rad: meteor ? 0 : lw * 1.3, want: lw * 1.2, spires, meteor: meteor ? { x: x - 160, y: camY - 40, vx: 160 / 1.4, vy: (groundY(x) - (camY - 40)) / 1.4, trail: [] } : null };
  }

  // ---------- digging ----------

  function chips(x: number, y: number, kind: number, n: number) {
    const pal = kind === ASTRAL ? ASTRAL_C : kind === STONE || kind >= COPPER ? STONE_C : DIRT_C;
    for (let i = 0; i < n; i++) {
      const c = ORE[kind] && Math.random() < 0.4 ? ORE[kind][0] : kind === GRASS && Math.random() < 0.5 ? '#4fae3a' : Math.random() < 0.5 ? pal.base : pal.dark;
      bits.push(bit({ x, y, vx: rand(-0.9, 0.9), vy: rand(-1.6, -0.4), decay: rand(0.025, 0.045), r: 1, c }));
    }
  }

  function dig(r: number, c: number, t: number) {
    const k = grid[r][c];
    if (r === surf[c] && treeCols.has(c)) return; // roots: too tough
    const key = `${r},${c}`;
    const d = dmg.get(key) ?? { hits: 0, at: t };
    d.hits++;
    d.at = t;
    dmg.set(key, d);
    shakeBlock = { r, c, until: t + 0.12 };
    chips(c * B + 4, r * B + 4, k, 3);
    if (d.hits < HARD[k]) return;
    dmg.delete(key);
    grid[r][c] = AIR;
    markDirty(r - 1, r + 1);
    mined.push({ r, c, at: t });
    chips(c * B + 4, r * B + 4, k, 10);
    items.push({ x: c * B + 2, y: r * B + 2, vx: rand(-0.4, 0.4), vy: -1.4, kind: ITEM_KIND[k], star: false, age: 0, landed: false });
  }

  function collect(it: (typeof items)[number]) {
    const name = it.star ? 'Fallen Star' : it.kind === -2 ? 'Gold Coin' : it.kind === -3 ? 'Wood' : it.kind === -4 ? 'Acorn' : it.kind === -5 ? 'Star Soot' : it.kind === -6 ? 'Celestial Shard' : it.kind < 0 ? 'Gel' : NAME[it.kind];
    tally[name] = (tally[name] ?? 0) + 1;
    pops.push({ x: it.x * P, y: (it.y - 5) * P, text: tally[name] > 1 ? `${name} (${tally[name]})` : name, life: 1 });
    for (let i = 0; i < 5; i++) bits.push(bit({ x: it.x + 2, y: it.y + 2, vx: rand(-0.5, 0.5), vy: rand(-0.8, -0.1), decay: 0.05, r: 1, c: it.star ? '#fff0a0' : '#ffffff' }));
  }

  return {
    dev: { Eye: () => (nextEye = 0), Devourer: () => (nextWorm = 0), Slime: () => (nextSlime = 0), 'Boss title': () => bossTitle(['THE SUSPICIOUS LOOKING EYE', 'HAS AWOKEN!'], WORLD_TITLE) },
    maxDpr: 1,
    scrolls: true,
    resize(nw, nh) {
      w = nw;
      h = nh;
      // two screen px per art px (three on big screens): tiles end up about 16 px, like a 2D sandbox game
      P = artPixel('sandbox', w, h);
      lw = Math.ceil(w / P);
      lh = Math.ceil(h / P);
      ws = lw >= 300 ? 2 : 1;
      lo = document.createElement('canvas');
      lo.width = lw;
      lo.height = lh + 1; // one spare row: the view slides by part of an art px
      if (forever) {
        paintAstralSky();
        skyNow = document.createElement('canvas');
        skyNow.width = mask.width = lw;
        skyNow.height = mask.height = lh + 1;
      } else paintSky();
      buildWorld();
      hills = [
        hillLayer(lh * 0.58, 14, '#1f3354', '#1c3050', rand(0, 9), 18),
        hillLayer(lh * 0.66, 12, '#172b45', '#142840', rand(0, 9), 14),
        hillLayer(lh * 0.73, 9, '#10223a', '#0e2034', rand(0, 9), 11),
      ];
      flies = Array.from({ length: Math.round(clamp((lw * lh) / 3200, 6, 16)) }, () => ({ x: rand(0, lw), y: rand(lh * 0.45, lh * 0.75), vx: 0, vy: 0, ph: rand(0, 9) }));
      // (the astral sky has its nebula instead of clouds)
      clouds = Array.from({ length: forever ? 0 : 5 }, (_, i) => ({ x: rand(0, lw), y: lh * (0.08 + i * 0.08) + rand(-6, 6), img: cloudSprite(40 + Math.floor(rand(0, 50))), v: rand(2, 4) }));
      twinkles = Array.from({ length: forever ? 22 : 7 }, () => ({ x: Math.floor(rand(0, lw)), y: Math.floor(rand(0, lh * 0.45)), ph: rand(0, 9) }));
      items = [];
      falling = [];
      slime = null;
      if (forever) {
        astral = infection(lw * rand(0.3, 0.7), false);
        crater(astral.x);
      }
    },
    key(k) {
      if (k.length !== 1) return;
      typed = (typed + k).slice(-CODE.length);
      if (typed !== CODE) return;
      typed = '';
      if (forever) {
        // on the Astral Infection theme: cleanse it, back to the Overworld
        dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: 'The world is cleansed', body: 'The Astral Infection recedes.', icon: '✧' } }));
        dispatchEvent(new Event('samoilov:cleanse'));
        return;
      }
      if (astral && astral.want > 0) {
        astral.want = 0; // cleansed: it shrinks back
        dispatchEvent(new CustomEvent('samoilov:astral', { detail: false }));
        dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: 'The world is cleansed', body: 'The Astral Infection recedes.', icon: '✧' } }));
        return;
      }
      astral = infection(lw * rand(0.3, 0.7), true);
    },
    click(x, y, f) {
      if (!lo) return;
      const ax = x / P, ay = y / P + camY;
      if (forever) {
        // (not when mining: digging has its own chips)
        const bc = Math.floor(ax / B), br = Math.floor(ay / B);
        if (!(bc >= 0 && bc < cols && br >= 0 && br < rows && solid(br, bc))) burst(ax, ay, false);
        // the sky-worm: a few hits wake it; then it's a fight
        if (worm && worm.dying < 0) {
          const sg = worm.segs.find((q) => Math.hypot(ax - q.x, ay - q.y) < 7 * ws);
          if (sg) {
            const wv = worm;
            sg.hurt = 0.12;
            wv.hits++;
            wv.lastHit = f.t;
            pops.push({ x: sg.x * P, y: (sg.y - 9) * P, text: String(Math.round(rand(18, 42))), life: 1 });
            for (let i = 0; i < 8; i++) gbits.push(bit({ x: sg.x, y: sg.y, vx: rand(-1.4, 1.4), vy: rand(-1.6, 0.4), decay: rand(0.03, 0.05), r: 1, c: ['#5fe8ff', '#ff9a45', '#ffffff', '#ff5a3c'][i % 4] }));
            if (wv.phase === 1 && wv.hits >= 5) {
              Object.assign(wv, { phase: 2, hits: 0, leaving: false, retarget: 0 });
              quake = Math.max(quake, 0.5);
              burst(wv.segs[0].x, wv.segs[0].y, true);
              bossTitle(['THE ASTRAL DEVOURER', 'HAS AWOKEN!'], ASTRAL_TITLE);
            } else if (wv.phase === 2 && wv.hits >= 18) {
              wv.dying = 0;
              quake = Math.max(quake, 0.6);
            }
            return;
          }
        }
      }
      // the eye: the first hit makes it turn on you; EYE_HITS and it transforms, EYE_HITS more and it's beaten
      if (eye && eye.spin === 0 && Math.hypot(ax - eye.x, ay - eye.y) < EYE_HIT) {
        const e = eye;
        e.hits++;
        e.hurt = 0.12;
        const d = Math.hypot(e.x - ax, e.y - ay) || 1;
        e.kx = ((e.x - ax) / d) * 25;
        e.ky = ((e.y - ay) / d) * 25;
        pops.push({ x: e.x * P, y: (e.y - 8) * P, text: String(Math.round(rand(11, 24))), life: 1 });
        for (let i = 0; i < 6; i++) bits.push(bit({ x: e.x, y: e.y, vx: rand(-1.2, 1.2), vy: rand(-1.6, 0), decay: rand(0.03, 0.05), r: 1, c: Math.random() < 0.5 ? '#b8323a' : '#e9e1d3' }));
        // aggro: it stops passing by and starts hovering and dashing at you (phase 1.5: still the eye)
        if (e.phase === 1) {
          Object.assign(e, { phase: 1.5, mode: 0.5, vx: 0, vy: 0 });
          bossTitle(['THE SUSPICIOUS LOOKING EYE', 'HAS AWOKEN!'], WORLD_TITLE);
        }
        if (e.phase === 1.5 && e.hits >= EYE_HITS) e.spin = 0.001;
        if (e.phase === 2 && e.hits >= EYE_HITS) {
          for (let i = 0; i < 40; i++) bits.push(bit({ x: e.x + rand(-5, 5), y: e.y + rand(-5, 5), vx: rand(-2.2, 2.2), vy: rand(-3, 0.5), decay: rand(0.015, 0.03), r: 1, c: ['#b8323a', '#e9e1d3', '#7a1c22', '#f3ecd8'][i % 4] }));
          for (let i = 0; i < 6; i++) items.push({ x: e.x, y: e.y, vx: rand(-1.2, 1.2), vy: rand(-2.4, -1), kind: -2, star: false, age: 0, landed: false });
          bossTitle(['THE SUSPICIOUS LOOKING EYE', 'HAS BEEN DEFEATED!'], WORLD_TITLE);
          badgeEvent('eye-beaten');
          eye = null;
          nextEye = rand(90, 180);
        }
        return;
      }
      // a chest? it opens and spills coins
      for (const ch of chests) {
        if (ch.open >= 0 || ax < ch.c * B - 1 || ax > ch.c * B + 9 || ay < (ch.r + 1) * B - 9 || ay > (ch.r + 1) * B) continue;
        ch.open = f.t;
        const n = 3 + Math.floor(rand(0, 3));
        for (let i = 0; i < n; i++) items.push({ x: ch.c * B + 2, y: ch.r * B, vx: rand(-0.9, 0.9), vy: rand(-2.6, -1.6), kind: -2, star: false, age: 0, landed: false });
        for (let i = 0; i < 8; i++) bits.push(bit({ x: ch.c * B + 4, y: ch.r * B + 4, vx: rand(-0.8, 0.8), vy: rand(-1.6, -0.4), decay: 0.04, r: 1, c: '#fff0a0' }));
        return;
      }
      // a tree's foot: chop it (five hits and it comes down)
      for (const tr of trees) {
        const bx = tr.c * B + 2, by = surf[tr.c] * B;
        if (ax < bx - 3 || ax > bx + 7 || ay < by - 20 || ay > by + 1) continue;
        const n = (treeHits.get(tr) ?? 0) + 1;
        treeHits.set(tr, n);
        for (let i = 0; i < 4; i++) bits.push(bit({ x: bx + 2, y: Math.min(ay, by - 2), vx: rand(-0.9, 0.9), vy: rand(-1.4, -0.3), decay: rand(0.03, 0.05), r: 1, c: Math.random() < 0.5 ? '#6e4a2c' : '#c89a64' }));
        if (n >= 5) fell(tr, ax < bx + 2 ? 1 : -1, f.t);
        return;
      }
      // the slime?
      if (slime && Math.abs(ax - slime.x) < 11 && ay > slime.y - 15 && ay < slime.y + 3) {
        for (let i = 0; i < 22; i++) bits.push(bit({ x: slime.x, y: slime.y - 6, vx: rand(-2, 2), vy: rand(-3, -0.6), decay: rand(0.02, 0.035), r: 1, c: Math.random() < 0.3 ? '#cfe8ff' : '#3f8fe8' }));
        // slimes drop Gel: it pops out as an item like any other
        items.push({ x: slime.x - 2, y: slime.y - 8, vx: rand(-0.6, 0.6), vy: -2.4, kind: -1, star: false, age: 0, landed: false });
        slime = null;
        nextSlime = rand(25, 50);
        return;
      }
      const c = Math.floor(ax / B), r = Math.floor(ay / B);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      if (solid(r, c)) return dig(r, c, f.t);
      // open sky: a star falls to the ground near here (not on the astral theme: there a click just bursts)
      if (!forever && r < surf[c] && falling.length + items.filter((i) => i.star).length < 3) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const sx = ax - dir * rand(80, 140);
        falling.push({ x: sx, y: -6, vx: dir * 2.2, vy: 0, trail: [] });
        // aim: it lands roughly under the click
        const fl = falling[falling.length - 1];
        const steps = Math.max(30, (ax - sx) / fl.vx);
        fl.vy = (groundY(ax) - 3 + 6) / steps;
      }
    },
    frame({ ctx, t, dt, mouse: m, home }) {
      if (!lo || !sky) return;
      if (dirtyTo >= dirtyFrom) paintGround(dirtyFrom, dirtyTo);
      // the view sinks with the page: about one to one, a little faster or slower so the bottom of the page
      // is the bottom of the world (within limits: a short page only goes a little way down)
      if (--scrollCheck <= 0) {
        scrollMax = Math.max(1, document.documentElement.scrollHeight - innerHeight);
        scrollCheck = 30;
        // the page got taller or shorter (another page, content loading in): once it settles, fit the depths to it
        const want = fitDeep();
        if (Math.abs(want - (wh - lh)) > B) {
          if (Math.abs(want - wantDeep) < B) setDepth(want);
          wantDeep = want;
        }
      }
      // one to one with the page (the depth is fitted to it), only off when the page is shorter than the caves
      const deepest = (wh - lh) * P;
      const camF = clamp((Math.max(0, scrollY) * Math.min(deepest / scrollMax, 1.6)) / P, 0, wh - lh - 1);
      camY = Math.floor(camF);
      camFrac = camF - camY;
      const g = lo.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      const mx = m.active ? m.x / P : -999, my = m.active ? m.y / P + camY : -999;
      const top = camY, bottom = camY + lh; // what's on screen, in world art px

      late.length = 0;
      if (forever) g.clearRect(0, 0, lw, lh + 1);
      else g.drawImage(sky, 0, 0);
      for (const s of forever ? [] : twinkles) {
        const a = Math.max(0, Math.sin(t * 0.8 + s.ph));
        if (a > 0.3) {
          g.fillStyle = `rgba(255,250,220,${(a - 0.3) * 0.9})`;
          g.fillRect(s.x, s.y, 1, 1);
          if (a > 0.85) g.fillRect(s.x - 1, s.y, 3, 1), g.fillRect(s.x, s.y - 1, 1, 3);
        }
      }
      // slow clouds
      for (const cl of clouds) {
        cl.x += dt * cl.v;
        if (cl.x > lw + 4) cl.x = -cl.img.width - 4;
        g.drawImage(cl.img, Math.round(cl.x), Math.round(cl.y));
      }
      // the hint: now and then, faint letters spelling the code drift across the sky behind a little keyboard
      if (home && !astral && !forever && !hint && t > nextHint) {
        const gap = Math.max(34, lw * 0.13);
        hint = GLYPHS.map((img, i) => ({ img, x: -24 - (GLYPHS.length - 1 - i) * gap, y: lh * rand(0.1, 0.34), a: rand(-0.4, 0.4), ph: rand(0, 9) }));
        hint.unshift({ img: KEYBOARD, x: hint[0].x - gap, y: lh * 0.22, a: 0, ph: 0 });
      }
      if (hint) {
        const v = Math.max(20, lw / 25);
        for (const l of hint) {
          l.x += dt * v;
          g.save();
          g.globalAlpha = 0.24;
          g.translate(Math.round(l.x), Math.round(l.y + Math.sin(t * 0.7 + l.ph) * 3));
          g.rotate(l.a + Math.sin(t * 0.5 + l.ph) * 0.06);
          g.drawImage(l.img, -l.img.width >> 1, -l.img.height >> 1);
          g.restore();
        }
        if (hint[0].x > lw + 30 || astral) {
          hint = null;
          nextHint = t + 45;
          if (!eyeSeen) nextEye = 2; // the eye always turns up two seconds after the first hint has gone
        }
      }
      // hills, shifting a touch with the cursor
      // the nearer the layer, the further it slides (up to 54 art px of its 60 px margin)
      par += ((m.active ? m.nx * 0.7 : 0) - par) * (1 - Math.exp(-dt * 3.5));
      parY += ((m.active ? m.ny * 0.7 : 0) - parY) * (1 - Math.exp(-dt * 3.5));
      hills.forEach((layer, i) => g.drawImage(layer, Math.round(-60 - par * (14 + i * 20)), Math.round(-camY * (0.8 + i * 0.07) - parY * (2 + i * 3))));

      g.drawImage(ground!, 0, camY, lw, lh + 1, 0, 0, lw, lh + 1);
      // everything below lives in the world, so it moves with the view
      g.save();
      g.translate(0, -camY);
      // brushing a crown fast shakes the tree
      if (m.active && Math.hypot(m.vx, m.vy) > 5) {
        for (const tr of trees) {
          const bx = tr.c * B + 4, cy = surf[tr.c] * B - tr.hgt - 4;
          if (Math.abs(mx - bx) > tr.r + 3 || my < cy - tr.r * 1.6 || my > cy + tr.r || shaking.has(tr) || t < (shakeCool.get(tr) ?? 0)) continue;
          shake(tr, t);
        }
      }
      // shaking trees: drawn row by row, each row pushed sideways by a sway that grows towards the top (stays crisp)
      for (const [tr, sh] of shaking) {
        const age = t - sh.t0;
        if (age > 0.9) {
          shaking.delete(tr);
          markDirty(...treeRows(tr));
          continue;
        }
        const sway = Math.sin(age * 22) * 3 * (1 - age / 0.9);
        const px = tr.c * B + 2 - sh.ox, py = surf[tr.c] * B - sh.oy;
        for (let y = 0; y < sh.H; y++) {
          const k = 1 - y / sh.H;
          g.drawImage(sh.img, 0, y, sh.img.width, 1, px + Math.round(sway * k * k), py + y, sh.img.width, 1);
        }
      }
      // a squirrel that got shaken out: drops to the ground, then bolts off in little hops
      if (squirrel) {
        const q = squirrel;
        if (!q.onGround) {
          q.vy += dt * 260;
          q.y += q.vy * dt;
          const gy = groundY(q.x);
          if (q.y >= gy) [q.y, q.onGround] = [gy, true];
        } else {
          q.x += q.dir * dt * 70;
          q.hop += dt * 14;
          q.y = groundY(q.x) - Math.abs(Math.sin(q.hop)) * 3;
        }
        if (q.x < -10 || q.x > lw + 10) squirrel = null;
        else {
          // body, head with an ear, a big curled tail behind (pixel art, facing where it runs)
          const x = Math.round(q.x), y = Math.round(q.y), d = q.dir;
          g.fillStyle = '#8a5a34';
          g.fillRect(x - 2, y - 3, 5, 3);
          g.fillRect(x + d * 3 - (d < 0 ? 1 : 0), y - 4, 2, 2);
          g.fillStyle = '#6a4226';
          g.fillRect(x + d * 3 + (d < 0 ? 0 : 1), y - 5, 1, 1);
          g.fillStyle = '#a8784a';
          g.fillRect(x - d * 3 - (d > 0 ? 1 : 0), y - 6, 2, 4);
          g.fillRect(x - d * 4 - (d > 0 ? 0 : 1) + (d > 0 ? 0 : 0), y - 7, 2, 2);
          g.fillStyle = '#1a1008';
          g.fillRect(x + d * 4 - (d < 0 ? 1 : 0) + (d > 0 ? 0 : 1), y - 4, 1, 1);
        }
      }
      // felled trees: tip slowly, then faster, then crash down into wood
      toppling = toppling.filter((f) => {
        f.av += Math.sin(Math.abs(f.ang) + 0.08) * dt * 4.5;
        f.ang += f.av * dt * f.dir;
        const down = Math.abs(f.ang) >= Math.PI / 2 - 0.12;
        if (down) f.lie += dt;
        g.save();
        g.translate(f.px, f.py);
        g.rotate(down ? (Math.PI / 2 - 0.12) * f.dir : f.ang);
        g.globalAlpha = clamp(1 - (f.lie - 0.35) / 0.3, 0, 1); // lies there a moment, then breaks up
        g.drawImage(f.img, -f.ox, -f.oy);
        g.restore();
        if (!down || f.lie > 0.05) return f.lie < 0.65;
        // crash: a spray of leaves and dust along where it fell, and logs to pick up
        const len = f.t.hgt + f.t.r;
        for (let i = 0; i < 26; i++) {
          const d = rand(0.15, 1) * len;
          bits.push(bit({ x: f.px + f.dir * d, y: f.py - 3, vx: rand(-0.8, 0.8), vy: rand(-1.8, -0.3), decay: rand(0.02, 0.04), r: 1, c: d > f.t.hgt * 0.8 ? (Math.random() < 0.5 ? '#3ec44c' : '#27a03c') : Math.random() < 0.5 ? '#6e4a2c' : 'rgba(200,170,120,.8)' }));
        }
        const logs = 3 + Math.floor(rand(0, 3));
        for (let i = 0; i < logs; i++) {
          const x = f.px + f.dir * (8 + (i / logs) * f.t.hgt * 0.9);
          items.push({ x: x - 2, y: groundY(x) - 8, vx: rand(-0.3, 0.3), vy: rand(-1.8, -0.8), kind: -3, star: false, age: 0, landed: false });
        }
        if (Math.random() < 0.7) items.push({ x: f.px + f.dir * len - 2, y: groundY(f.px + f.dir * len) - 10, vx: 0, vy: -1.5, kind: -4, star: false, age: 0, landed: false });
        return false;
      });
      // stumps, until a new tree grows where one was felled (if the spot is still clear)
      for (const rg of regrow) {
        const sx = rg.t.c * B + 4, sy = surf[rg.t.c] * B;
        g.fillStyle = '#4a2f1c';
        g.fillRect(sx - 2, sy - 3, 4, 3);
        g.fillStyle = '#a87c4c';
        g.fillRect(sx - 2, sy - 3, 4, 1);
      }
      regrow = regrow.filter((rg) => {
        if (t < rg.at) return true;
        if (toppling.some((f) => f.t === rg.t) || trees.some((q) => Math.abs(q.c - rg.t.c) < 4)) return false;
        trees.push(rg.t);
        treeCols.add(rg.t.c);
        markDirty(Math.floor((surf[rg.t.c] * B - rg.t.hgt - rg.t.r * 2 - 12) / B) - 1, surf[rg.t.c]);
        return false;
      });
      // a block that was just hit wobbles; cracks show how close it is to breaking
      for (const [key, d] of dmg) {
        if (t - d.at > 5) {
          dmg.delete(key);
          continue;
        }
        const [r, c] = key.split(',').map(Number);
        const k = grid[r][c];
        if (!k) continue;
        const sh = shakeBlock && shakeBlock.r === r && shakeBlock.c === c && t < shakeBlock.until ? (Math.sin(t * 90) > 0 ? 1 : -1) : 0;
        if (sh) g.drawImage(tiles[k][Math.floor(hash(r * 31 + c * 17) * 3)], c * B + sh, r * B);
        g.fillStyle = 'rgba(10,6,4,.85)';
        const x = c * B, y = r * B, stage = d.hits / HARD[k];
        g.fillRect(x + 3 + sh, y + 2, 1, 3);
        g.fillRect(x + 4 + sh, y + 4, 2, 1);
        if (stage > 0.4) g.fillRect(x + 1 + sh, y + 5, 2, 1), g.fillRect(x + 5 + sh, y + 1, 1, 2);
        if (stage > 0.6) g.fillRect(x + 2 + sh, y + 1, 1, 1), g.fillRect(x + 6 + sh, y + 5, 1, 2);
      }
      // holes grow back after a while
      mined = mined.filter((o) => {
        if (t - o.at < 50 || items.some((i) => Math.floor(i.x / B) === o.c && Math.floor(i.y / B) === o.r)) return true;
        grid[o.r][o.c] = orig[o.r][o.c];
        markDirty(o.r - 1, o.r + 1);
        for (let i = 0; i < 4; i++) bits.push(bit({ x: o.c * B + rand(0, B), y: o.r * B + rand(0, B), vx: 0, vy: -0.2, decay: 0.03, r: 1, c: '#c8f0a0' }));
        return false;
      });

      // grass tufts bend away from the cursor
      for (const tf of tufts) {
        const gy = groundY(tf.x);
        if (gy < top || gy - 8 > bottom || gy >= wh || grid[Math.floor(gy / B)]?.[Math.floor(tf.x / B)] !== GRASS) continue;
        const dx = tf.x - mx, dy = gy - my;
        const near = Math.abs(dx) < 16 && dy > -8 && dy < 26 ? (dx >= 0 ? 1 : -1) * (1 - Math.abs(dx) / 16) * 2.2 : 0;
        tf.bend += (near + Math.sin(t * 0.9 + tf.x * 0.15) * 0.35 - tf.bend) * (1 - Math.exp(-dt * 8));
        for (let i = 1; i <= tf.h; i++) {
          g.fillStyle = tf.flower && i === tf.h ? tf.flower : tf.c;
          g.fillRect(tf.x + Math.round((tf.bend * i) / tf.h), gy - i, 1, 1);
        }
      }
      // torch flames
      for (const o of torches) {
        if (o.y < top || o.y - 12 > bottom) continue;
        const fl = Math.sin(t * 11 + o.x) + Math.sin(t * 7.3) > 0.4;
        g.fillStyle = '#ffb347';
        g.fillRect(o.x, o.y - 9, 1, 2);
        g.fillRect(o.x - (fl ? 1 : 0), o.y - 9, 1, 1);
        g.fillStyle = fl ? '#fff2b0' : '#ffd27a';
        g.fillRect(o.x, o.y - 11 + (fl ? 0 : 1), 1, 2);
      }

      // chests: wooden with a gold band; open ones show their lid up, and close again after a while
      for (const ch of chests) {
        const x = ch.c * B, y = (ch.r + 1) * B;
        if (y < top || y - 10 > bottom) continue;
        if (ch.open >= 0 && t - ch.open > 45) ch.open = -1;
        const open = ch.open >= 0;
        g.fillStyle = '#5a3416';
        g.fillRect(x, y - 5, 8, 5);
        g.fillStyle = '#7a4a22';
        g.fillRect(x + 1, y - 4, 6, 3);
        g.fillStyle = '#d9b23e';
        g.fillRect(x, y - 5, 8, 1);
        g.fillRect(x + 3, y - 4, 2, 2);
        g.fillStyle = '#5a3416';
        if (open) g.fillRect(x, y - 9, 8, 2), (g.fillStyle = '#d9b23e'), g.fillRect(x, y - 7, 8, 1), (g.fillStyle = '#1a0c04'), g.fillRect(x + 1, y - 6, 6, 1);
        else g.fillRect(x, y - 7, 8, 2), (g.fillStyle = '#7a4a22'), g.fillRect(x + 1, y - 7, 6, 1);
      }
      // lava bubbles
      if (bottom > (rows - 7) * B) {
        for (let c = 0; c < cols; c++) {
          const r = rows - 6;
          if (!lava[r]?.[c] || lava[r - 1]?.[c]) continue;
          const ph = (t * 0.6 + hash(c * 7.7) * 9) % 3;
          if (ph < 0.5) {
            g.fillStyle = ph < 0.35 ? '#ffd27a' : '#ff9a3a';
            g.fillRect(c * B + 2 + Math.floor(hash(c) * 4), r * B - Math.floor(ph * 4), ph < 0.35 ? 2 : 1, ph < 0.35 ? 2 : 1);
          }
        }
      }

      // the slime: waits, squishes, hops across
      nextSlime -= dt;
      if (!slime && nextSlime <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const x = dir > 0 ? -12 : lw + 12;
        slime = { x, y: groundY(x), vx: 0, vy: 0, dir, air: false, wait: 0.6, squash: 0 };
      }
      if (slime) {
        const s = slime;
        if (s.air) {
          s.vy += 0.18;
          s.x += s.vx;
          s.y += s.vy;
          const gy = groundY(s.x);
          if (s.vy > 0 && s.y >= gy) {
            s.y = gy;
            s.air = false;
            s.wait = rand(0.7, 1.6);
            s.squash = 0.35;
            for (let i = 0; i < 6; i++) bits.push(bit({ x: s.x + (i - 2.5) * 2, y: gy - 1, vx: (i - 2.5) * 0.3, vy: rand(-0.9, -0.3), decay: rand(0.04, 0.06), r: 1, c: i % 2 ? '#7ab8ff' : '#3f8fe8' }));
          }
        } else {
          s.y = groundY(s.x);
          s.wait -= dt;
          if (s.wait <= 0) {
            s.air = true;
            s.vx = s.dir * rand(1.1, 1.6);
            s.vy = -rand(3.2, 4.2);
            s.squash = -0.25;
          }
        }
        s.squash *= Math.exp(-dt * 6);
        const breathe = s.air ? 0 : Math.sin(t * 3) * 0.06;
        const sw = Math.round(16 * (1 + s.squash + breathe)), shh = Math.round(12 * (1 - s.squash - breathe));
        // its shadow on the grass, smaller the higher it hops
        const gy = Math.round(groundY(s.x)), wide = Math.max(4, Math.round(14 - (gy - s.y) * 0.3));
        g.globalAlpha = 0.28;
        g.fillStyle = '#06142a';
        g.fillRect(Math.round(s.x - wide / 2), gy, wide, 1);
        g.globalAlpha = 0.85; // see-through, like jelly
        g.drawImage(slimeSprite, Math.round(s.x - sw / 2), Math.round(s.y - shh), sw, shh);
        g.globalAlpha = 1;
        if (s.x < -20 || s.x > lw + 20) (slime = null), (nextSlime = rand(30, 60));
      }

      // the suspicious looking eye (only while the view is up in the sky, and not in the infected-for-good world)
      nextEye -= dt;
      if (!eye && nextEye <= 0 && !forever && camY < lh * 0.3) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const y0 = lh * rand(0.12, 0.3);
        eyeSeen = true;
        eye = { x: dir > 0 ? -22 : lw + 22, y: y0, vx: dir * rand(12, 16), vy: 0, kx: 0, ky: 0, ang: dir > 0 ? 0 : Math.PI, hits: 0, spin: 0, phase: 1, m: 0, hurt: 0, mode: 0, tx: 0, ty: 0, y0 };
      }
      if (eye) {
        const e = eye;
        let face: number | null = null;
        if (e.spin > 0) {
          // the turn: it stops, spins up and down again, and the iris becomes a mouth while it's a blur
          e.spin += dt;
          const k = clamp(e.spin / 1.6, 0, 1);
          e.ang += Math.sin(Math.PI * k) * 26 * dt;
          e.m = clamp((k - 0.25) / 0.5, 0, 1);
          e.m = e.m * e.m * (3 - 2 * e.m);
          if (Math.random() < 0.3) bits.push(bit({ x: e.x, y: e.y, vx: rand(-1.5, 1.5), vy: rand(-1.5, 0.5), decay: 0.04, r: 1, c: '#b8323a' }));
          if (k >= 1) Object.assign(e, { spin: 0, phase: 2, hits: 0, mode: 0.6, tx: e.x, ty: e.y, vx: 0, vy: 0 });
        } else if (e.phase === 1) {
          e.vy = Math.cos(t * 1.4) * 8.4; // a slow bob
          e.x += e.vx * dt;
          e.y += e.vy * dt;
          face = Math.atan2(e.vy, e.vx);
          if (e.x < -40 || e.x > lw + 40 || e.y < -40) (eye = null), (nextEye = rand(60, 120));
        } else {
          // hover a moment (eyeing the cursor), then dash across to somewhere else in the sky
          e.mode -= dt;
          if (e.mode <= 0) {
            const dash = e.vx === 0 && e.vy === 0;
            if (dash) {
              // aggro: it dashes at the cursor (overshooting a little), else across the sky
              const at = mx > -999;
              e.tx = clamp(at ? mx + (mx - e.x) * 0.3 + rand(-12, 12) : e.x + (e.x < lw / 2 ? 1 : -1) * rand(lw * 0.3, lw * 0.6), 24, lw - 24);
              e.ty = clamp(at ? my + rand(-10, 10) : lh * rand(0.1, 0.38), 14, lh * 0.45);
              const d = Math.hypot(e.tx - e.x, e.ty - e.y) || 1;
              e.vx = ((e.tx - e.x) / d) * 65;
              e.vy = ((e.ty - e.y) / d) * 65;
              e.mode = d / 65;
            } else (e.vx = 0), (e.vy = 0), (e.mode = rand(1.4, 2.2));
          }
          if (e.vx || e.vy) {
            e.x += e.vx * dt;
            e.y += e.vy * dt;
            face = Math.atan2(e.vy, e.vx);
          } else {
            e.y += Math.cos(t * 2.2) * 3 * dt;
            face = mx > -999 ? Math.atan2(my - e.y, mx - e.x) : null;
          }
        }
        if (eye) {
          e.x += e.kx * dt;
          e.y += e.ky * dt;
          e.kx *= Math.exp(-dt * 6);
          e.ky *= Math.exp(-dt * 6);
          if (e.phase > 1) (e.x = clamp(e.x, 15, lw - 15)), (e.y = clamp(e.y, 12, lh * 0.45));
          // keep a few px clear of the save point's round middle (it would hide the eye, and eat the clicks)
          if (t > gemCheck) {
            gemCheck = t + 0.5;
            const r = document.querySelector('.crystal')?.getBoundingClientRect();
            gemAt = r?.width ? { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, r: Math.min(r.width, r.height) * 0.36 } : null;
          }
          if (gemAt) {
            const dx = e.x * P - gemAt.x, dy = (e.y - camY) * P - gemAt.y, d = Math.hypot(dx, dy) || 1, min = gemAt.r + EYE_HIT * P + 6;
            if (d < min) (e.x += (dx / d) * (min - d) / P), (e.y += (dy / d) * (min - d) / P);
          }
          if (face !== null) {
            let da = face - e.ang;
            da = Math.atan2(Math.sin(da), Math.cos(da));
            e.ang += da * Math.min(1, dt * 8);
          }
          e.hurt = Math.max(0, e.hurt - dt);
          const img = eyeSprites[Math.round(e.m * 5)][Math.floor(t * 6) % 2];
          if (Math.hypot(e.vx, e.vy) > 40 && Math.floor(t * 15) !== Math.floor((t - dt) * 15)) ghosts.push({ x: e.x, y: e.y, ang: e.ang, img, life: 1 });
          for (const q of ghosts) {
            q.life -= dt * 3;
            if (q.life <= 0) continue;
            g.save();
            g.globalAlpha = q.life * 0.35;
            g.translate(Math.round(q.x), Math.round(q.y));
            g.rotate(q.ang);
            if (Math.cos(q.ang) < 0) g.scale(1, -1);
            g.drawImage(q.img, -EYE_CX, -Math.floor(EYE_CY));
            g.restore();
          }
          ghosts = ghosts.filter((q) => q.life > 0);
          g.save();
          g.translate(Math.round(e.x), Math.round(e.y));
          g.rotate(e.ang);
          // flipped when it heads left, so it never flies upside down
          if (Math.cos(e.ang) < 0) g.scale(1, -1);
          g.drawImage(img, -EYE_CX, -Math.floor(EYE_CY));
          if (e.hurt > 0) {
            g.globalCompositeOperation = 'lighter';
            g.globalAlpha = 0.6;
            g.drawImage(img, -EYE_CX, -Math.floor(EYE_CY));
          }
          g.restore();
        }
      }

      // falling stars and their trails
      falling = falling.filter((s) => {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 22) s.trail.shift();
        s.x += s.vx;
        s.y += s.vy;
        if (Math.random() < 0.35) bits.push(bit({ x: s.x, y: s.y, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.1), decay: rand(0.03, 0.05), r: 1, c: Math.random() < 0.5 ? '#fff0a0' : '#ffb0d0' }));
        const trail = s.trail.map((p) => ({ ...p })), spin = Math.floor(t * 12) % 2, hx = Math.round(s.x), hy = Math.round(s.y);
        paintLate(() =>
        {
          // white-gold at the head, then rose, then violet: three pixels wide, tapering to one
          trail.forEach((p, i) => {
            const k = i / trail.length, tw = k > 0.75 ? 1 : 0;
            g.globalAlpha = 0.15 + k * 0.85;
            g.fillStyle = k > 0.8 ? '#fff6c8' : k > 0.5 ? '#ffc48c' : k > 0.25 ? '#ff8cbe' : '#a884ff';
            g.fillRect(Math.round(p.x) - tw, Math.round(p.y) - tw, 1 + tw * 2, 1 + tw * 2);
          });
          // a dim halo, and the star itself turning over
          g.globalAlpha = 0.22;
          g.fillStyle = '#ffe07a';
          g.fillRect(hx - 4, hy - 2, 9, 5), g.fillRect(hx - 2, hy - 4, 5, 9);
          g.globalAlpha = 1;
          g.fillStyle = '#ffe07a';
          if (spin) g.fillRect(hx - 2, hy, 5, 1), g.fillRect(hx, hy - 2, 1, 5), g.fillRect(hx - 1, hy - 1, 3, 3);
          else g.fillRect(hx - 2, hy - 2, 1, 1), g.fillRect(hx + 2, hy - 2, 1, 1), g.fillRect(hx - 2, hy + 2, 1, 1), g.fillRect(hx + 2, hy + 2, 1, 1), g.fillRect(hx - 1, hy - 1, 3, 3);
          g.fillStyle = '#ffffff';
          g.fillRect(hx, hy, 1, 1);
        });
        if (s.y >= groundY(s.x) - 3) {
          items.push({ x: s.x - 1, y: groundY(s.x) - 4, vx: 0, vy: -1, kind: 0, star: true, age: 0, landed: false });
          lands.push({ x: Math.round(s.x), y: Math.round(groundY(s.x)), age: 0 });
          for (let i = 0; i < 16; i++) bits.push(bit({ x: s.x, y: s.y, vx: rand(-1, 1), vy: rand(-1.4, -0.2), decay: rand(0.03, 0.05), r: 1, c: i % 2 ? '#fff0a0' : '#ffb0d0' }));
          return false;
        }
        return s.x > -20 && s.x < lw + 20;
      });

      lands = lands.filter((q) => {
        q.age += dt;
        const k = q.age / 0.6;
        if (k >= 1) return false;
        paintLate(() => {
          const R = 3 + 17 * (1 - (1 - k) ** 3), n = Math.round(R * 5), up = Math.round(26 * (1 - k) ** 2);
          g.globalAlpha = 1 - k * k;
          g.fillStyle = k < 0.4 ? '#fff6c8' : '#ffc46a';
          for (let i = 0; i < n; i++) g.fillRect(Math.round(q.x + Math.cos((i / n) * Math.PI * 2) * R), Math.round(q.y - 1 + Math.sin((i / n) * Math.PI * 2) * R * 0.35), 1, 1);
          g.fillStyle = '#fff6c8';
          g.fillRect(q.x, q.y - up, 1, up);
          if (k < 0.3) g.fillRect(q.x - 1, q.y - Math.round(up * 0.6), 3, Math.round(up * 0.6));
          g.globalAlpha = 1;
        });
        return true;
      });

      // dropped blocks and stars: bounce, then float to the cursor
      items = items.filter((it) => {
        it.age += dt;
        const dx = mx + 1 - (it.x + 2), dy = my + 1 - (it.y + 2), d = Math.hypot(dx, dy);
        if (m.active && it.age > 0.35 && d < 60) {
          const pull = 0.12 + (1 - d / 60) * 0.3;
          it.vx = it.vx * 0.86 + (dx / (d || 1)) * pull * 6;
          it.vy = it.vy * 0.86 + (dy / (d || 1)) * pull * 6;
          it.landed = false;
          if (d < 5) return collect(it), false;
        } else if (!it.landed) {
          it.vy += 0.2;
          it.vx *= 0.97;
        }
        it.x += it.vx;
        it.y += it.vy;
        const fc = clamp(Math.floor((it.x + 2) / B), 0, cols - 1), fr = Math.floor((it.y + 3) / B);
        if (lava[fr]?.[fc]) {
          // dropped in the lava: burns up
          for (let i = 0; i < 6; i++) bits.push(bit({ x: it.x + 2, y: it.y + 2, vx: rand(-0.4, 0.4), vy: rand(-1, -0.3), decay: 0.04, r: 1, c: i % 2 ? '#ffb347' : '#5a5a5a' }));
          return false;
        }
        const gy = floorBelow(it.x + 2, it.y + 3) - 5;
        if (!it.landed && it.y >= gy && it.vy >= 0) {
          it.y = gy;
          if (it.vy > 0.6) it.vy *= -0.35;
          else (it.vy = 0), (it.vx = 0), (it.landed = true);
        }
        if (it.landed) it.y = floorBelow(it.x + 2, it.y + 3) - 5;
        // no cursor (a tap, or it wandered off): picked up by itself after a while
        if (it.age > (m.active ? 25 : 2.5)) return collect(it), false;
        const bob = it.landed ? Math.round(Math.sin(t * 2.2 + it.x) * 0.6) : 0;
        const ix = it.x, iy = it.y;
        const draw = () => {
        if (it.star) {
          g.fillStyle = '#fff0a0';
          // a five-pointed star
          const sx = Math.round(it.x), sy = Math.round(it.y) + bob;
          g.fillRect(sx + 2, sy, 1, 2);
          g.fillRect(sx, sy + 2, 5, 1);
          g.fillRect(sx + 1, sy + 3, 3, 1);
          g.fillRect(sx + 1, sy + 4, 1, 1);
          g.fillRect(sx + 3, sy + 4, 1, 1);
        } else if (it.kind === -2) {
          // a gold coin, catching the light as it spins
          const cx = Math.round(it.x) + 1, cy = Math.round(it.y) + 1 + bob, wide = Math.sin(t * 6 + it.x) > -0.3;
          g.fillStyle = '#b8861e';
          g.fillRect(cx + (wide ? 0 : 1), cy, wide ? 3 : 1, 4);
          g.fillStyle = '#ffe07a';
          g.fillRect(cx + 1, cy + 1, 1, 1);
        } else if (it.kind === -5) {
          // Star Soot: a little heap of dark dust with a glint in it
          const gx = Math.round(ix), gy = Math.round(iy) + bob + 2;
          g.fillStyle = '#2a2440';
          g.fillRect(gx, gy + 1, 5, 2);
          g.fillRect(gx + 1, gy, 3, 1);
          g.fillStyle = Math.sin(t * 5 + ix) > 0 ? '#5fe8ff' : '#ff9a45';
          g.fillRect(gx + 1 + (Math.floor(t * 2 + ix) % 3), gy + 1, 1, 1);
        } else if (it.kind === -6) {
          // a Celestial Shard, in one of four colours
          const gx = Math.round(ix) + 1, gy = Math.round(iy) + bob;
          g.fillStyle = ['#ff6ad5', '#6ad8ff', '#ffb35a', '#9dff8a'][Math.floor(hash(Math.floor(ix * 7)) * 4)];
          g.fillRect(gx + 1, gy, 1, 5);
          g.fillRect(gx, gy + 1, 3, 3);
          g.fillStyle = '#ffffff';
          g.fillRect(gx + 1, gy + 1, 1, 1);
        } else if (it.kind === -3) {
          // a log of wood
          const gx = Math.round(it.x), gy = Math.round(it.y) + bob + 1;
          g.fillStyle = '#6e4a2c';
          g.fillRect(gx, gy, 6, 3);
          g.fillStyle = '#8a5e36';
          g.fillRect(gx, gy, 6, 1);
          g.fillStyle = '#c89a64';
          g.fillRect(gx + 5, gy, 1, 3);
        } else if (it.kind === -4) {
          // an acorn
          const gx = Math.round(it.x) + 1, gy = Math.round(it.y) + bob;
          g.fillStyle = '#5a3a22';
          g.fillRect(gx, gy, 4, 2);
          g.fillStyle = '#b07a3c';
          g.fillRect(gx, gy + 2, 4, 2);
          g.fillRect(gx + 1, gy + 4, 2, 1);
        } else if (it.kind < 0) {
          // a blob of blue gel
          const gx = Math.round(it.x), gy = Math.round(it.y) + bob;
          g.fillStyle = '#3f8fe8';
          g.fillRect(gx + 1, gy + 1, 3, 3);
          g.fillRect(gx, gy + 2, 5, 2);
          g.fillStyle = '#cfe8ff';
          g.fillRect(gx + 1, gy + 1, 1, 1);
        } else {
          g.drawImage(tiles[it.kind][0], 0, 0, B, B, Math.round(it.x), Math.round(it.y) + bob, 6, 6);
        }
        };
        // stars, coins and the worm's loot keep their colour on the astral theme
        if (it.star || it.kind === -2 || it.kind <= -5) paintLate(draw);
        else draw();
        return true;
      });

      bits = stepBits(bits, 0.06, 0.97);
      for (const b of bits) {
        g.globalAlpha = clamp(b.life * 1.5, 0, 1);
        g.fillStyle = b.c;
        g.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
      }
      g.globalAlpha = 1;

      // fireflies: wander, blink, and drift away from the cursor
      for (const fl of flies) {
        fl.vx += Math.sin(t * 0.7 + fl.ph * 3) * 0.008 + (Math.random() - 0.5) * 0.02;
        fl.vy += Math.cos(t * 0.5 + fl.ph * 2) * 0.008 + (Math.random() - 0.5) * 0.02;
        const dx = fl.x - mx, dy = fl.y - my, d = Math.hypot(dx, dy);
        if (d < 44) {
          fl.vx += (dx / (d || 1)) * 0.07;
          fl.vy += (dy / (d || 1)) * 0.07;
        }
        fl.vx *= 0.97;
        fl.vy *= 0.97;
        fl.x += fl.vx;
        fl.y += fl.vy;
        if (fl.x < -4) fl.x = lw + 4;
        if (fl.x > lw + 4) fl.x = -4;
        fl.y = clamp(fl.y, lh * 0.3, groundY(fl.x) - 3);
      }

      // the astral meteor: a streak of cyan and orange, then the crash
      if (astral?.meteor) {
        const mt = astral.meteor;
        mt.x += mt.vx * dt;
        mt.y += mt.vy * dt;
        mt.trail.push({ x: mt.x, y: mt.y });
        if (mt.trail.length > 40) mt.trail.shift();
        for (let i = 0; i < 2; i++) bits.push(bit({ x: mt.x + rand(-2, 2), y: mt.y + rand(-2, 2), vx: rand(-0.6, 0.6), vy: rand(-0.8, 0.2), decay: rand(0.02, 0.05), r: 1, c: i ? '#ffa25a' : '#5fe8ff' }));
        mt.trail.forEach((p, i) => {
          g.globalAlpha = i / mt.trail.length;
          g.fillStyle = i % 3 === 0 ? '#ffa25a' : i % 3 === 1 ? '#3fd8ff' : '#e6e2f4';
          const z = 1 + Math.round((i / mt.trail.length) * 4), j = Math.round(Math.sin(i * 1.7 + t * 20));
          g.fillRect(Math.round(p.x) - (z >> 1) + j, Math.round(p.y) - (z >> 1), z, z);
        });
        g.globalAlpha = 1;
        g.fillStyle = '#2a1d46';
        g.fillRect(Math.round(mt.x) - 3, Math.round(mt.y) - 3, 6, 6);
        g.fillStyle = '#3fd8ff';
        g.fillRect(Math.round(mt.x) - 2, Math.round(mt.y) - 2, 2, 2);
        g.fillStyle = '#ffa25a';
        g.fillRect(Math.round(mt.x) + 1, Math.round(mt.y), 2, 2);
        if (mt.y >= groundY(astral.x) - 2) {
          astral.meteor = null;
          crash(astral.x);
        }
      }
      // motes drifting up out of the infected ground
      if (astral && astral.rad > 4) {
        if (Math.random() < 0.5) {
          const x = astral.x + rand(-astral.rad, astral.rad);
          if (x > 0 && x < lw) motes.push({ x, y: groundY(x) - 2, vy: rand(-14, -6), life: 1, c: Math.random() < 0.5 ? '#3fd8ff' : '#ffa25a' });
        }
      }
      g.globalAlpha = 1;

      g.restore();

      // the infection: everything within its reach turns a dusky astral grey-mauve (keeping its light and shade),
      // lit by cyan and orange, like the Astral Infection's colours (and its golden-plated boss's)
      if (astral) {
        astral.rad += (astral.want - astral.rad) * Math.min(1, dt * (astral.want ? 0.35 : 0.8)) + (astral.want ? dt * 6 : -dt * 6);
        astral.rad = clamp(astral.rad, 0, lw * 1.3);
        if (!astral.meteor && astral.rad > 1) {
          const x0 = Math.max(0, astral.x - astral.rad), x1 = Math.min(lw, astral.x + astral.rad);
          if (forever) mask.getContext('2d')!.clearRect(0, 0, lw, lh + 1), mask.getContext('2d')!.drawImage(lo, 0, 0);
          g.save();
          g.globalCompositeOperation = 'color';
          g.fillStyle = '#7d7396';
          g.globalAlpha = 0.8;
          g.fillRect(x0, 0, x1 - x0, lh);
          // a dusky mauve haze low in the sky
          g.globalCompositeOperation = 'lighter';
          // (fades in and out again over the whole height: a hard stop drew a visible line across the screen)
          const sk = g.createLinearGradient(0, 0, 0, lh);
          sk.addColorStop(0, 'rgba(92,70,110,0)');
          sk.addColorStop(0.5, 'rgba(92,70,110,.14)');
          sk.addColorStop(1, 'rgba(92,70,110,0)');
          g.globalAlpha = 1;
          g.fillStyle = sk;
          g.fillRect(x0, 0, x1 - x0, lh);
          if (forever && skyNow) {
            // keep the tint on the world only, then put the sky behind it
            g.globalCompositeOperation = 'destination-in';
            g.drawImage(mask, 0, 0);
            g.globalCompositeOperation = 'destination-over';
            g.drawImage(drawSkyNow(skyNow, t, dt), 0, 0);
          }
          g.restore();
          // astral ore and glowing specks in the infected ground stay bright over the tint
          const firstR = Math.max(0, Math.floor(camY / B)), lastR = Math.min(rows - 1, Math.ceil((camY + lh) / B));
          for (let c = Math.max(0, Math.floor(x0 / B)); c <= Math.min(cols - 1, Math.floor(x1 / B)); c++) {
            // astral grass along the top: a pale grey cap with cyan tips
            const sr = surf[c];
            if (grid[sr]?.[c] === GRASS && sr >= firstR - 1 && sr <= lastR) {
              const gy = sr * B - camY;
              g.fillStyle = '#c4bfd6';
              g.fillRect(c * B, gy, B, 2);
              g.fillStyle = '#77708f';
              g.fillRect(c * B, gy + 2, B, 1);
              g.fillStyle = '#5ff0ff';
              for (let i = 0; i < 3; i++) g.fillRect(c * B + Math.floor(hash(c * 7 + i) * B), gy - (hash(c + i * 3) > 0.5 ? 1 : 0), 1, 1);
            }
            for (let r = Math.max(firstR, surf[c] + 1); r <= lastR; r++) {
              const k = grid[r][c];
              if (k === ASTRAL) g.drawImage(tiles[ASTRAL][(r + c) % 3], c * B, r * B - camY);
              else if (k !== AIR && hash(r * 13.1 + c * 7.7) < 0.12) {
                // glowing astral specks, twinkling
                const tw = 0.4 + 0.6 * Math.max(0, Math.sin(t * 2 + r * 1.7 + c));
                const sx = c * B + Math.floor(hash(r * 3 + c) * 5) + 1, sy = r * B - camY + Math.floor(hash(r + c * 5) * 5) + 1;
                g.globalAlpha = tw;
                g.fillStyle = hash(r + c * 3) < 0.5 ? '#3fd8ff' : '#ffa25a';
                g.fillRect(sx, sy, 2, 2);
                g.fillStyle = '#ffffff';
                g.fillRect(sx, sy, 1, 1);
                g.globalAlpha = 1;
              }
            }
          }
          // the monoliths: they rise once the infection's edge passes them, and sink again when it's cleansed
          for (const sp of astral.spires) {
            const reach = clamp((astral.rad - Math.abs(sp.x - astral.x)) / 40, 0, 1);
            if (reach <= 0 || sp.x < -10 || sp.x > lw + 10) continue;
            const half0 = Math.round(sp.w / 2);
            // stands on the lowest ground under it (digging beside it leaves it standing, not floating)
            let gy = 0;
            for (let dx = -half0; dx <= half0; dx++) gy = Math.max(gy, groundY(sp.x + dx));
            const base = gy - camY, hh = Math.round(sp.h * reach);
            if (base - hh > lh + 4 || base < -4) continue;
            // an obelisk: straight-ish sides, then a pointed cap; lit on the left, in shadow on the right
            for (let y = 0; y < hh; y++) {
              const f = y / sp.h, cap = f > 0.82 ? (f - 0.82) / 0.18 : 0;
              const half = Math.max(1, Math.round(half0 * (1 - f * 0.25) * (1 - cap)));
              const cx = Math.round(sp.x + sp.lean * y), row = base - 1 - y;
              g.fillStyle = '#211d30';
              g.fillRect(cx - half, row, half * 2, 1);
              g.fillStyle = '#16131f';
              g.fillRect(cx + Math.max(0, Math.floor(half * 0.35)), row, half - Math.max(0, Math.floor(half * 0.35)), 1);
              g.fillStyle = '#4a4466';
              g.fillRect(cx - half, row, 1, 1);
              // faint stone courses every few rows
              if (y % 9 === 4 && half > 2) (g.fillStyle = '#2d2840'), g.fillRect(cx - half + 1, row, half * 2 - 2, 1);
            }
            // rubble round the foot, so it sits in the ground instead of on it
            g.fillStyle = '#2b2639';
            g.fillRect(sp.x - half0 - 2, base - 1, half0 * 2 + 4, 1);
            g.fillRect(sp.x - half0 - 1, base - 2, 2, 1);
            g.fillRect(sp.x + half0 - 1, base - 2, 2, 1);
            // a glowing crack and runes down the middle
            const glow = 0.75 + 0.25 * Math.sin(t * 2 + sp.x);
            g.globalAlpha = glow;
            g.fillStyle = '#ff7a2a';
            for (let y = Math.round(hh * 0.15); y < hh * 0.7; y++) g.fillRect(Math.round(sp.x + sp.lean * y + Math.sin(y * 0.6 + sp.x) * 0.8), base - 1 - y, 1, 1);
            g.fillStyle = '#ffd28a';
            for (let k = 0; k < 3; k++) { const y = Math.round(hh * (0.25 + k * 0.18)); g.fillRect(Math.round(sp.x + sp.lean * y) - 2, base - 1 - y, 1, 1); }
            g.globalAlpha = 1;
            // the cyan gem at the tip, with a soft halo
            if (reach > 0.9) {
              const tx = Math.round(sp.x + sp.lean * hh), ty = base - hh;
              g.globalAlpha = 0.25 * glow;
              g.fillStyle = '#4fe6ff';
              g.fillRect(tx - 2, ty - 3, 4, 5);
              g.globalAlpha = 1;
              g.fillRect(tx - 1, ty - 2, 2, 3);
              g.fillStyle = '#e9fbff';
              g.fillRect(tx - 1, ty - 2, 1, 1);
            }
          }
          // infected trees: cyan crystal leaves in the crown, orange glints in the bark
          // (only on the crown's own leaf pixels, and swaying with it when it's shaken)
          for (const tr of trees) {
            const bx = tr.c * B + 2;
            if (bx < x0 || bx > x1 || !tr.leaves?.length) continue;
            const by = surf[tr.c] * B - camY;
            if (by < -10 || by - tr.hgt - tr.r * 3 > lh) continue;
            const sh = shaking.get(tr), age = sh ? t - sh.t0 : 0;
            const sway = sh ? Math.sin(age * 22) * 3 * (1 - age / 0.9) : 0;
            const off = (up: number) => (sh ? Math.round(sway * ((up + 1) / sh.H) ** 2) : 0);
            const n = tr.leaves.length / 2;
            for (let i = 0; i < 24; i++) {
              const j = Math.floor(hash(tr.c * 3.1 + i * 7.7) * n), dx = tr.leaves[j * 2], dy = tr.leaves[j * 2 + 1];
              g.globalAlpha = 0.55 + 0.45 * Math.max(0, Math.sin(t * 1.6 + i * 2.3 + tr.c));
              g.fillStyle = i % 5 === 0 ? '#e9fbff' : '#4fe6ff';
              g.fillRect(bx + dx + off(-dy), by + dy, 1, 1);
            }
            g.fillStyle = '#ff9a3c';
            for (let i = 0; i < 4; i++) {
              const up = Math.round(tr.hgt * (0.2 + i * 0.2));
              g.globalAlpha = 0.5 + 0.5 * Math.max(0, Math.sin(t * 2.2 + i * 1.9 + tr.c));
              g.fillRect(bx + 1 + (i % 2) + off(up), by - up, 1, 2);
            }
            g.globalAlpha = 1;
          }
          // the leading edge flickers
          g.fillStyle = '#5ff0ff';
          for (const ex of [astral.x - astral.rad, astral.x + astral.rad]) {
            if (ex < 0 || ex > lw) continue;
            for (let i = 0; i < 3; i++) g.fillRect(Math.round(ex + rand(-2, 2)), Math.round(rand(0, lh)), 1, 2);
          }
        }
        if (!astral.want && astral.rad <= 1) {
          // cleansed: the crater's ore stays (it's real ore now)
          astral = null;
        }
      }
      g.save();
      g.translate(0, -camY);
      for (const fn of late) fn();
      if (forever) astralFrame(g, t, dt, mx, my, m.active);
      motes = motes.filter((mo) => {
        mo.y += mo.vy * dt;
        mo.x += Math.sin(t * 2 + mo.y * 0.1) * 0.15;
        mo.life -= dt * 0.35;
        g.globalAlpha = Math.max(0, mo.life);
        g.fillStyle = mo.c;
        g.fillRect(Math.round(mo.x), Math.round(mo.y), 1, 1);
        return mo.life > 0;
      });
      g.globalAlpha = 1;
      g.restore();
      quake = Math.max(0, quake - dt * 1.8);

      // scale the art up with hard edges, then the soft lights on top at full resolution
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lo, Math.round((Math.random() - 0.5) * 10 * quake), Math.round((Math.random() - 0.5) * 8 * quake - camFrac * P), lw * P, (lh + 1) * P);
      ctx.save();
      ctx.translate(0, -(camY + camFrac) * P);
      drawGlow(ctx, lw * 0.8 * P, lh * 0.17 * P + camY * P, 16 * P * 0.55, forever ? '#b48cff' : '#d8e4ff', 0.12);
      if (worm) {
        const hd = worm.segs[0], tl = worm.segs[worm.segs.length - 1];
        if (hd) drawGlow(ctx, (hd.x + Math.cos(hd.a) * 6 * ws) * P, (hd.y + Math.sin(hd.a) * 6 * ws) * P, 9 * ws * P, '#ff8a3c', 0.22);
        if (tl && worm.dying < 0) drawGlow(ctx, (tl.x - Math.cos(tl.a) * 7 * ws) * P, (tl.y - Math.sin(tl.a) * 7 * ws) * P, 6 * ws * P, '#ffb35a', 0.2);
      }
      for (const o of torches) if (o.y > top - 20 && o.y - 30 < bottom) drawGlow(ctx, (o.x + 0.5) * P, (o.y - 10) * P, (o.y > (surf[0] + 6) * B ? 18 : 8) * P * (1 + Math.sin(t * 9 + o.x) * 0.05), '#ffb347', o.y > (surf[0] + 6) * B ? 0.3 : 0.22);
      // underground, the cursor carries a little light of its own
      if (m.active) {
        const mc = clamp(Math.floor(mx / B), 0, cols - 1);
        if (my > (surf[mc] + 3) * B) drawGlow(ctx, m.x, my * P, 30 * P, '#ffcf8a', 0.14);
      }
      // the lava lights up the underworld
      if (bottom > (rows - 12) * B) for (let x = 0; x < lw; x += 60) drawGlow(ctx, (x + 30) * P, (rows - 6) * B * P, 50 * P, '#ff6a2a', 0.2);
      for (const fl of flies) {
        const blink = Math.max(0, Math.sin(t * 1.3 + fl.ph * 4));
        if (blink < 0.1) continue;
        drawGlow(ctx, fl.x * P, fl.y * P, 1.4 * P, '#d8ff7a', blink * 0.32);
        ctx.globalAlpha = blink * 0.9;
        ctx.fillStyle = '#efffb0';
        ctx.fillRect(Math.round(fl.x) * P, Math.round(fl.y) * P, P, P);
      }
      for (const it of items) if (it.star) drawGlow(ctx, (it.x + 1.5) * P, (it.y + 1.5) * P, 2 * P, '#fff0a0', 0.25 + Math.sin(t * 4) * 0.08);
      for (const s of falling) drawGlow(ctx, s.x * P, s.y * P, 2.2 * P, '#fff0a0', 0.35);
      ctx.globalAlpha = 1;
      ctx.restore();
      // "+1 Dirt" pop-ups
      ctx.font = `700 ${Math.round(clamp(P * 3, 11, 14))}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      pops = pops.filter((p) => (p.life -= dt / 1.4) > 0);
      for (const p of pops) {
        ctx.globalAlpha = clamp(p.life * 2, 0, 1);
        const y = p.y - camY * P - (1 - p.life) * 22;
        ctx.fillStyle = 'rgba(8,10,20,.8)';
        ctx.fillText(p.text, p.x + 1, y + 1);
        ctx.fillStyle = '#f4f0d8';
        ctx.fillText(p.text, p.x, y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
