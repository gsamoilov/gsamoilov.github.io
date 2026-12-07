/**
 * Overworld: a pixel sandbox world at dusk (drawn small, scaled up with hard edges).
 * - a dusky sky with a big moon and a few stars, slow clouds, three layers of forest hills that shift a little
 *   with the cursor
 * - a strip of ground along the bottom made of blocks: grass, dirt, stone, the odd glinting ore, a couple of
 *   trees and a torch; it gets darker the deeper it goes
 * - fireflies drift about and shy away from the cursor; grass bends as the cursor passes
 * - click a block to dig it (a few hits for stone and ore); it drops a little block that floats to your cursor.
 *   Dug holes grow back after a while. Click the sky and a star falls to the ground for you to pick up.
 * - now and then a slime hops across; click it and it pops
 * Calm on purpose: dim colours, slow movement, nothing flashes.
 */
import { bit, clamp, drawGlow, rand, stepBits, type Bit, type Effect } from './kit';

const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

const B = 8; // art pixels per block

// block kinds
const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, COPPER = 4, GOLD = 5, GEM = 6;
const HARD = [0, 2, 2, 3, 4, 4, 4];
const NAME = ['', 'Dirt', 'Dirt', 'Stone', 'Copper', 'Gold', 'Amethyst'];
const ITEM_KIND = [0, DIRT, DIRT, STONE, COPPER, GOLD, GEM];

const DIRT_C = { base: '#7a5232', dark: '#5e3e24', light: '#94683f' };
const STONE_C = { base: '#666a73', dark: '#4d5058', light: '#80848d' };
const ORE: Record<number, [string, string]> = { [COPPER]: ['#c8763a', '#f0a565'], [GOLD]: ['#d9b23e', '#fff0a0'], [GEM]: ['#9a62d8', '#e2c0ff'] };

const SLIME = [
  '...XXX...',
  '..XhhoX..',
  '.XhooooX.',
  'XooeooeoX',
  'XoooooooX',
  'XoooooooX',
  '.XXXXXXX.',
];

function makeTile(kind: number, v: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = B;
  const g = c.getContext('2d')!;
  const pal = kind === STONE || kind >= COPPER ? STONE_C : DIRT_C;
  for (let y = 0; y < B; y++)
    for (let x = 0; x < B; x++) {
      const n = hash(kind * 97 + v * 13.7 + x * 7.1 + y * 31.3);
      g.fillStyle = n < 0.17 ? pal.dark : n > 0.86 ? pal.light : pal.base;
      g.fillRect(x, y, 1, 1);
    }
  if (kind === GRASS) {
    // a green cap that drips a little into the dirt
    for (let x = 0; x < B; x++) {
      const d = 2 + (hash(v * 5 + x * 3.3) > 0.6 ? 1 : 0);
      for (let y = 0; y < d; y++) {
        g.fillStyle = y === 0 ? (hash(x + v) > 0.5 ? '#6fcf4a' : '#5fbf3a') : y === d - 1 ? '#3a8a2c' : '#4fae3a';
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

function makeWall(stone: boolean, v: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = B;
  const g = c.getContext('2d')!;
  for (let y = 0; y < B; y++)
    for (let x = 0; x < B; x++) {
      const n = hash(v * 17 + x * 5.3 + y * 11.9 + (stone ? 50 : 0));
      g.fillStyle = stone ? (n < 0.3 ? '#1e2026' : '#26282f') : n < 0.3 ? '#2a1b11' : '#342216';
      g.fillRect(x, y, 1, 1);
    }
  return c;
}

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

export default function sandbox(_colors: string[]): Effect {
  let w = 0, h = 0, P = 4, lw = 0, lh = 0;
  let lo: HTMLCanvasElement | null = null;
  let sky: HTMLCanvasElement | null = null;
  let hills: HTMLCanvasElement[] = [];
  let ground: HTMLCanvasElement | null = null;
  let dirty = true;
  let cols = 0, rows = 0;
  let grid: number[][] = [], orig: number[][] = [];
  let surf: number[] = [];
  const dmg = new Map<string, { hits: number; at: number }>();
  let mined: { r: number; c: number; at: number }[] = [];
  let trees: { c: number; hgt: number; r: number }[] = [];
  let treeCols = new Set<number>();
  let torches: { x: number; y: number }[] = [];
  let tufts: { x: number; h: number; c: string; flower: string | null; bend: number }[] = [];
  let flies: { x: number; y: number; vx: number; vy: number; ph: number }[] = [];
  let clouds: { x: number; y: number; w: number }[] = [];
  let twinkles: { x: number; y: number; ph: number }[] = [];
  let items: { x: number; y: number; vx: number; vy: number; kind: number; star: boolean; age: number; landed: boolean }[] = [];
  let falling: { x: number; y: number; vx: number; vy: number; trail: { x: number; y: number }[] }[] = [];
  let pops: { x: number; y: number; text: string; life: number }[] = [];
  let bits: Bit[] = [];
  const tally: Record<string, number> = {};
  let par = 0; // smoothed parallax
  let slime: { x: number; y: number; vx: number; vy: number; dir: number; air: boolean; wait: number; squash: number } | null = null;
  let nextSlime = rand(12, 25);
  let shakeBlock: { r: number; c: number; until: number } | null = null;

  const tiles: Record<number, HTMLCanvasElement[]> = {};
  for (const k of [GRASS, DIRT, STONE, COPPER, GOLD, GEM]) tiles[k] = [0, 1, 2].map((v) => makeTile(k, v));
  const walls = { dirt: [0, 1].map((v) => makeWall(false, v)), stone: [0, 1].map((v) => makeWall(true, v)) };
  const slimeSprite = sprite(SLIME, { X: '#2a5a9a', o: '#4f9ae8', h: '#bfe2ff', e: '#10243f' });

  const solid = (r: number, c: number) => (grid[r]?.[c] ?? AIR) !== AIR;
  /** top of the ground (art px) at an x (art px) */
  const groundY = (x: number) => {
    const c = clamp(Math.floor(x / B), 0, cols - 1);
    for (let r = 0; r < rows; r++) if (solid(r, c)) return r * B;
    return lh + 4;
  };

  // ---------- building the world ----------

  function paintSky() {
    sky = document.createElement('canvas');
    sky.width = lw;
    sky.height = lh;
    const g = sky.getContext('2d')!;
    const bands = ['#0a1228', '#0d172f', '#111d37', '#15233f', '#1a2a47', '#20314e', '#283953', '#324157', '#3e4a5b', '#4d525e', '#5e5a62'];
    const horizon = lh * 0.82;
    for (let y = 0; y < lh; y++) {
      const f = clamp(y / horizon, 0, 0.999) * (bands.length - 1);
      const i = Math.floor(f), frac = f - i;
      for (let x = 0; x < lw; x++) {
        const d = ((x + y * 2) % 4) / 4;
        g.fillStyle = bands[Math.min(bands.length - 1, frac > 0.75 + d * 0.25 ? i + 1 : i)];
        g.fillRect(x, y, 1, 1);
      }
    }
    // stars, mostly up top
    for (let i = 0; i < (lw * lh) / 260; i++) {
      const x = Math.floor(hash(i * 3.1) * lw), y = Math.floor(hash(i * 7.7) ** 1.6 * lh * 0.6);
      g.fillStyle = hash(i * 1.3) > 0.7 ? 'rgba(255,250,230,.75)' : 'rgba(200,215,255,.4)';
      g.fillRect(x, y, 1, 1);
    }
    // the moon
    const mx = Math.round(lw * 0.8), my = Math.round(lh * 0.16), R = 9;
    for (let y = -R; y <= R; y++)
      for (let x = -R; x <= R; x++) {
        const d = x * x + y * y;
        if (d > R * R) continue;
        const shade = x + y > 7 ? '#c9c3ac' : d > (R - 1) * (R - 1) ? '#d8d2bc' : '#ebe6d2';
        g.fillStyle = shade;
        g.fillRect(mx + x, my + y, 1, 1);
      }
    g.fillStyle = '#cfc8b0';
    for (const [cx, cy, r] of [[-3, -2, 2], [3, 2, 1], [1, -5, 1], [-1, 4, 1]] as const) g.fillRect(mx + cx - r + 1, my + cy - r + 1, r * 2 - 1 || 1, r * 2 - 1 || 1);
  }

  /** a strip of hills with pixel trees on top (transparent around it), a little wider than the screen for parallax */
  function hillLayer(base: number, amp: number, hill: string, tree: string, seed: number, treeEvery: number) {
    const c = document.createElement('canvas');
    c.width = lw + 24;
    c.height = lh;
    const g = c.getContext('2d')!;
    const top: number[] = [];
    for (let x = 0; x < c.width; x++) {
      const y = Math.round(base + Math.sin(x * 0.021 + seed) * amp + Math.sin(x * 0.057 + seed * 2) * amp * 0.45);
      top.push(y);
      g.fillStyle = hill;
      g.fillRect(x, y, 1, lh - y);
    }
    g.fillStyle = tree;
    for (let x = 4; x < c.width - 4; x += treeEvery + Math.floor(hash(x + seed) * treeEvery)) {
      const y = top[x], th = 7 + Math.floor(hash(x * 3 + seed) * 8);
      if (hash(x * 1.7 + seed) > 0.45) {
        // a pine: stepped triangle
        for (let i = 0; i < th; i++) {
          const half = Math.floor((i / th) * 4) + (i % 3 === 0 ? 0 : 1);
          g.fillRect(x - half, y - th + i, half * 2 + 1, 1);
        }
      } else {
        // a round tree
        const r = 3 + Math.floor(hash(x + seed * 5) * 2);
        g.fillRect(x, y - th + r, 1, th - r);
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 1) g.fillRect(x + dx, y - th + dy, 1, 1);
      }
    }
    return c;
  }

  function buildWorld() {
    cols = Math.ceil(lw / B) + 1;
    rows = Math.ceil(lh / B) + 1;
    const baseRow = Math.floor((lh * (w < 700 ? 0.8 : 0.78)) / B);
    const s1 = rand(0, 10), s2 = rand(0, 10);
    surf = Array.from({ length: cols }, (_, c) => baseRow + Math.round(Math.sin(c * 0.33 + s1) * 0.9 + Math.sin(c * 0.11 + s2) * 1.4));
    grid = Array.from({ length: rows }, (_, r) =>
      Array.from({ length: cols }, (_, c) => {
        const d = r - surf[c];
        if (d < 0) return AIR;
        if (d === 0) return GRASS;
        const dirtDepth = 2 + Math.round(hash(c * 1.9 + s1) * 2);
        const n = hash(r * 13.1 + c * 7.3 + s2);
        if (d <= dirtDepth) return n > 0.93 ? STONE : DIRT;
        if (n > 0.955) return GEM;
        if (n > 0.92) return GOLD;
        if (n > 0.86) return COPPER;
        return n < 0.07 ? DIRT : STONE;
      }),
    );
    orig = grid.map((row) => row.slice());
    dmg.clear();
    mined = [];
    // trees and a torch on the surface, away from the edges
    trees = [];
    treeCols = new Set();
    const want = w < 700 ? 2 : 3;
    for (let i = 0; i < 40 && trees.length < want; i++) {
      const c = 2 + Math.floor(rand(0, cols - 4));
      if (trees.every((t) => Math.abs(t.c - c) > 7)) trees.push({ c, hgt: 22 + Math.floor(rand(0, 12)), r: 6 + Math.floor(rand(0, 3)) });
    }
    trees.forEach((t) => treeCols.add(t.c));
    torches = [];
    for (let i = 0; i < 30 && torches.length < (w < 700 ? 1 : 2); i++) {
      const c = 1 + Math.floor(rand(0, cols - 2));
      if (!treeCols.has(c) && trees.every((t) => Math.abs(t.c - c) > 2) && torches.every((o) => Math.abs(o.x / B - c) > 10)) torches.push({ x: c * B + 4, y: surf[c] * B });
    }
    // grass tufts and the odd flower
    tufts = [];
    for (let x = 0; x < lw; x += 2) {
      if (hash(x * 0.7) < 0.35) continue;
      const flower = hash(x * 2.3) > 0.94 ? (hash(x) > 0.5 ? '#e86a8a' : '#f2d36a') : null;
      tufts.push({ x, h: flower ? 3 : 1 + Math.floor(hash(x * 1.1) * 3), c: hash(x * 3.7) > 0.5 ? '#5fbf3a' : '#4fae3a', flower, bend: 0 });
    }
    dirty = true;
  }

  function paintGround() {
    if (!ground) {
      ground = document.createElement('canvas');
    }
    ground.width = lw;
    ground.height = lh;
    const g = ground.getContext('2d')!;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const k = grid[r][c], x = c * B, y = r * B;
        const depth = r - surf[c];
        if (k === AIR) {
          if (depth > 0) g.drawImage(orig[r][c] >= STONE ? walls.stone[(r + c) % 2] : walls.dirt[(r + c) % 2], x, y);
        } else {
          g.drawImage(tiles[k][Math.floor(hash(r * 31 + c * 17) * 3)], x, y);
          // soft dark edge where a block meets open air
          g.fillStyle = 'rgba(15,10,8,.55)';
          if (!solid(r, c - 1)) g.fillRect(x, y, 1, B);
          if (!solid(r, c + 1)) g.fillRect(x + B - 1, y, 1, B);
          if (!solid(r + 1, c) && r + 1 < rows) g.fillRect(x, y + B - 1, B, 1);
          if (!solid(r - 1, c) && k !== GRASS) {
            g.fillStyle = 'rgba(255,240,210,.12)';
            g.fillRect(x, y, B, 1);
          }
        }
        // it gets darker the deeper you go
        if (depth > 0) {
          g.fillStyle = `rgba(6,8,16,${Math.min(0.88, 0.08 + depth * 0.17)})`;
          g.fillRect(x, y, B, B);
        }
      }
    // trees: a trunk with a couple of roots, and a round leafy top
    for (const t of trees) {
      const bx = t.c * B + 3, by = surf[t.c] * B;
      g.fillStyle = '#4a2f1c';
      g.fillRect(bx, by - t.hgt, 3, t.hgt);
      g.fillStyle = '#5e3c24';
      g.fillRect(bx, by - t.hgt, 1, t.hgt);
      g.fillStyle = '#4a2f1c';
      g.fillRect(bx - 1, by - 1, 1, 1);
      g.fillRect(bx + 3, by - 1, 1, 1);
      // a stubby branch
      g.fillRect(bx + 3, by - Math.round(t.hgt * 0.55), 2, 1);
      const cx = bx + 1, cy = by - t.hgt - 2;
      for (let dy = -t.r; dy <= t.r; dy++)
        for (let dx = -t.r - 1; dx <= t.r + 1; dx++) {
          const d = (dx * dx) / 1.2 + dy * dy;
          if (d > t.r * t.r + hash(dx * 3 + dy * 7 + t.c) * 4) continue;
          const lit = dx + dy < -t.r * 0.6, shade = dx + dy > t.r * 0.7;
          const n = hash(dx * 5.1 + dy * 9.3 + t.c);
          g.fillStyle = lit ? (n > 0.5 ? '#5ab84a' : '#4aa63f') : shade ? '#245f2b' : n > 0.8 ? '#3f9a3f' : '#2f7d35';
          g.fillRect(cx + dx, cy + dy, 1, 1);
        }
    }
    // torch posts
    for (const o of torches) {
      g.fillStyle = '#5e3c24';
      g.fillRect(o.x, o.y - 6, 1, 6);
    }
    // dusk over everything on the ground
    g.fillStyle = 'rgba(14,22,48,.38)';
    g.fillRect(0, 0, lw, lh);
    dirty = false;
  }

  // ---------- digging ----------

  function chips(x: number, y: number, kind: number, n: number) {
    const pal = kind === STONE || kind >= COPPER ? STONE_C : DIRT_C;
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
    dirty = true;
    mined.push({ r, c, at: t });
    chips(c * B + 4, r * B + 4, k, 10);
    items.push({ x: c * B + 2, y: r * B + 2, vx: rand(-0.4, 0.4), vy: -1.4, kind: ITEM_KIND[k], star: false, age: 0, landed: false });
  }

  function collect(it: (typeof items)[number]) {
    const name = it.star ? 'Star' : NAME[it.kind];
    tally[name] = (tally[name] ?? 0) + 1;
    pops.push({ x: it.x * P, y: it.y * P - 10, text: `+1 ${name}${tally[name] > 1 ? `  (${tally[name]})` : ''}`, life: 1 });
    for (let i = 0; i < 5; i++) bits.push(bit({ x: it.x + 2, y: it.y + 2, vx: rand(-0.5, 0.5), vy: rand(-0.8, -0.1), decay: 0.05, r: 1, c: it.star ? '#fff0a0' : '#ffffff' }));
  }

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      P = clamp(Math.round(Math.min(w, h * 1.3) / 260), 3, 5);
      lw = Math.ceil(w / P);
      lh = Math.ceil(h / P);
      lo = document.createElement('canvas');
      lo.width = lw;
      lo.height = lh;
      paintSky();
      buildWorld();
      hills = [
        hillLayer(lh * 0.6, 7, '#203252', '#1d2e4c', rand(0, 9), 9),
        hillLayer(lh * 0.67, 6, '#182a42', '#15263d', rand(0, 9), 7),
        hillLayer(lh * 0.73, 5, '#122236', '#10232a', rand(0, 9), 6),
      ];
      flies = Array.from({ length: Math.round(clamp((lw * lh) / 3200, 6, 16)) }, () => ({ x: rand(0, lw), y: rand(lh * 0.45, lh * 0.75), vx: 0, vy: 0, ph: rand(0, 9) }));
      clouds = Array.from({ length: 4 }, (_, i) => ({ x: rand(0, lw), y: lh * (0.12 + i * 0.09) + rand(-4, 4), w: 18 + Math.floor(rand(0, 22)) }));
      twinkles = Array.from({ length: 7 }, () => ({ x: Math.floor(rand(0, lw)), y: Math.floor(rand(0, lh * 0.45)), ph: rand(0, 9) }));
      items = [];
      falling = [];
      slime = null;
    },
    click(x, y, f) {
      if (!lo) return;
      const ax = x / P, ay = y / P;
      // the slime?
      if (slime && Math.abs(ax - slime.x) < 7 && ay > slime.y - 9 && ay < slime.y + 2) {
        for (let i = 0; i < 16; i++) bits.push(bit({ x: slime.x, y: slime.y - 3, vx: rand(-1.2, 1.2), vy: rand(-1.8, -0.3), decay: rand(0.02, 0.035), r: 1, c: Math.random() < 0.3 ? '#bfe2ff' : '#4f9ae8' }));
        tally.Goo = (tally.Goo ?? 0) + 1;
        pops.push({ x, y: y - 18, text: `pop! +1 Goo${tally.Goo > 1 ? `  (${tally.Goo})` : ''}`, life: 1.2 });
        slime = null;
        nextSlime = rand(25, 50);
        return;
      }
      const c = Math.floor(ax / B), r = Math.floor(ay / B);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return;
      if (solid(r, c)) return dig(r, c, f.t);
      // open sky: a star falls to the ground near here
      if (r < surf[c] && falling.length + items.filter((i) => i.star).length < 3) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        const sx = ax - dir * rand(40, 70);
        falling.push({ x: sx, y: -6, vx: dir * 1.1, vy: 0, trail: [] });
        // aim: it lands roughly under the click
        const fl = falling[falling.length - 1];
        const steps = Math.max(30, (ax - sx) / fl.vx);
        fl.vy = (groundY(ax) - 3 + 6) / steps;
      }
    },
    frame({ ctx, t, dt, mouse: m }) {
      if (!lo || !sky) return;
      if (dirty) paintGround();
      const g = lo.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      const mx = m.active ? m.x / P : -999, my = m.active ? m.y / P : -999;

      g.drawImage(sky, 0, 0);
      for (const s of twinkles) {
        const a = Math.max(0, Math.sin(t * 0.8 + s.ph));
        if (a > 0.3) {
          g.fillStyle = `rgba(255,250,220,${(a - 0.3) * 0.9})`;
          g.fillRect(s.x, s.y, 1, 1);
          if (a > 0.85) g.fillRect(s.x - 1, s.y, 3, 1), g.fillRect(s.x, s.y - 1, 1, 3);
        }
      }
      // slow clouds
      for (const cl of clouds) {
        cl.x += dt * 1.4;
        if (cl.x > lw + 4) cl.x = -cl.w - 4;
        const x = Math.round(cl.x), y = Math.round(cl.y);
        g.fillStyle = '#26365a';
        g.fillRect(x, y, cl.w, 3);
        g.fillRect(x + 3, y - 2, cl.w - 8, 2);
        g.fillRect(x + Math.floor(cl.w * 0.3), y - 4, Math.floor(cl.w * 0.35), 2);
        g.fillStyle = '#2f4166';
        g.fillRect(x + 4, y - 2, cl.w - 12, 1);
      }
      // hills, shifting a touch with the cursor
      par += ((m.active ? m.nx : 0) - par) * (1 - Math.exp(-dt * 2));
      hills.forEach((layer, i) => g.drawImage(layer, Math.round(-12 - par * (3 + i * 4)), 0));

      g.drawImage(ground!, 0, 0);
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
        dirty = true;
        for (let i = 0; i < 4; i++) bits.push(bit({ x: o.c * B + rand(0, B), y: o.r * B + rand(0, B), vx: 0, vy: -0.2, decay: 0.03, r: 1, c: '#c8f0a0' }));
        return false;
      });

      // grass tufts bend away from the cursor
      for (const tf of tufts) {
        const gy = groundY(tf.x);
        if (gy >= lh || grid[Math.floor(gy / B)]?.[Math.floor(tf.x / B)] !== GRASS) continue;
        const dx = tf.x - mx, dy = gy - my;
        const near = Math.abs(dx) < 9 && dy > -4 && dy < 14 ? (dx >= 0 ? 1 : -1) * (1 - Math.abs(dx) / 9) * 2.2 : 0;
        tf.bend += (near + Math.sin(t * 0.9 + tf.x * 0.15) * 0.35 - tf.bend) * (1 - Math.exp(-dt * 8));
        for (let i = 1; i <= tf.h; i++) {
          g.fillStyle = tf.flower && i === tf.h ? tf.flower : tf.c;
          g.fillRect(tf.x + Math.round((tf.bend * i) / tf.h), gy - i, 1, 1);
        }
      }
      // torch flames
      for (const o of torches) {
        const fl = Math.sin(t * 11 + o.x) + Math.sin(t * 7.3) > 0.4;
        g.fillStyle = '#ffb347';
        g.fillRect(o.x, o.y - 8, 1, 2);
        g.fillStyle = fl ? '#fff2b0' : '#ffd27a';
        g.fillRect(o.x, o.y - 9 + (fl ? 0 : 1), 1, 1);
      }

      // the slime: waits, squishes, hops across
      nextSlime -= dt;
      if (!slime && nextSlime <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const x = dir > 0 ? -8 : lw + 8;
        slime = { x, y: groundY(x), vx: 0, vy: 0, dir, air: false, wait: 0.6, squash: 0 };
      }
      if (slime) {
        const s = slime;
        if (s.air) {
          s.vy += 0.09;
          s.x += s.vx;
          s.y += s.vy;
          const gy = groundY(s.x);
          if (s.vy > 0 && s.y >= gy) {
            s.y = gy;
            s.air = false;
            s.wait = rand(0.7, 1.6);
            s.squash = 0.35;
          }
        } else {
          s.y = groundY(s.x);
          s.wait -= dt;
          if (s.wait <= 0) {
            s.air = true;
            s.vx = s.dir * rand(0.55, 0.85);
            s.vy = -rand(1.7, 2.3);
            s.squash = -0.25;
          }
        }
        s.squash *= Math.exp(-dt * 6);
        const breathe = s.air ? 0 : Math.sin(t * 3) * 0.06;
        const sw = Math.round(9 * (1 + s.squash + breathe)), shh = Math.round(7 * (1 - s.squash - breathe));
        g.globalAlpha = 0.92;
        g.drawImage(slimeSprite, Math.round(s.x - sw / 2), Math.round(s.y - shh), sw, shh);
        g.globalAlpha = 1;
        if (s.x < -14 || s.x > lw + 14) (slime = null), (nextSlime = rand(30, 60));
      }

      // falling stars and their trails
      falling = falling.filter((s) => {
        s.trail.push({ x: s.x, y: s.y });
        if (s.trail.length > 12) s.trail.shift();
        s.x += s.vx;
        s.y += s.vy;
        s.trail.forEach((p, i) => {
          g.fillStyle = i > 8 ? '#fff0a0' : i > 4 ? 'rgba(255,190,140,.7)' : 'rgba(255,140,190,.35)';
          g.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
        });
        if (s.y >= groundY(s.x) - 3) {
          items.push({ x: s.x - 1, y: groundY(s.x) - 4, vx: 0, vy: -1, kind: 0, star: true, age: 0, landed: false });
          for (let i = 0; i < 10; i++) bits.push(bit({ x: s.x, y: s.y, vx: rand(-1, 1), vy: rand(-1.4, -0.2), decay: rand(0.03, 0.05), r: 1, c: i % 2 ? '#fff0a0' : '#ffb0d0' }));
          return false;
        }
        return s.x > -20 && s.x < lw + 20;
      });

      // dropped blocks and stars: bounce, then float to the cursor
      items = items.filter((it) => {
        it.age += dt;
        const dx = mx + 1 - (it.x + 2), dy = my + 1 - (it.y + 2), d = Math.hypot(dx, dy);
        if (m.active && it.age > 0.35 && d < 34) {
          const pull = 0.12 + (1 - d / 34) * 0.3;
          it.vx = it.vx * 0.86 + (dx / (d || 1)) * pull * 3;
          it.vy = it.vy * 0.86 + (dy / (d || 1)) * pull * 3;
          it.landed = false;
          if (d < 3) return collect(it), false;
        } else if (!it.landed) {
          it.vy += 0.1;
          it.vx *= 0.97;
        }
        it.x += it.vx;
        it.y += it.vy;
        const gy = groundY(it.x + 2) - 4;
        if (!it.landed && it.y >= gy && it.vy >= 0) {
          it.y = gy;
          if (it.vy > 0.6) it.vy *= -0.35;
          else (it.vy = 0), (it.vx = 0), (it.landed = true);
        }
        if (it.landed) it.y = groundY(it.x + 2) - 4;
        // no cursor (a tap, or it wandered off): picked up by itself after a while
        if (it.age > (m.active ? 25 : 2.5)) return collect(it), false;
        const bob = it.landed ? Math.round(Math.sin(t * 2.2 + it.x) * 0.6) : 0;
        if (it.star) {
          g.fillStyle = '#fff0a0';
          g.fillRect(Math.round(it.x) + 1, Math.round(it.y) + bob, 1, 3);
          g.fillRect(Math.round(it.x), Math.round(it.y) + 1 + bob, 3, 1);
        } else {
          g.drawImage(tiles[it.kind][0], 0, 0, B, B, Math.round(it.x), Math.round(it.y) + bob, 4, 4);
        }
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
        fl.vx += Math.sin(t * 0.7 + fl.ph * 3) * 0.004 + (Math.random() - 0.5) * 0.01;
        fl.vy += Math.cos(t * 0.5 + fl.ph * 2) * 0.004 + (Math.random() - 0.5) * 0.01;
        const dx = fl.x - mx, dy = fl.y - my, d = Math.hypot(dx, dy);
        if (d < 22) {
          fl.vx += (dx / (d || 1)) * 0.035;
          fl.vy += (dy / (d || 1)) * 0.035;
        }
        fl.vx *= 0.97;
        fl.vy *= 0.97;
        fl.x += fl.vx;
        fl.y += fl.vy;
        if (fl.x < -4) fl.x = lw + 4;
        if (fl.x > lw + 4) fl.x = -4;
        fl.y = clamp(fl.y, lh * 0.3, groundY(fl.x) - 3);
      }

      // scale the art up with hard edges, then the soft lights on top at full resolution
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(lo, 0, 0, lw * P, lh * P);
      drawGlow(ctx, lw * 0.8 * P, lh * 0.16 * P, 9 * P * 0.55, '#d8e4ff', 0.12);
      for (const o of torches) drawGlow(ctx, (o.x + 0.5) * P, (o.y - 8) * P, 4.5 * P * (1 + Math.sin(t * 9 + o.x) * 0.05), '#ffb347', 0.22);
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
      // "+1 Dirt" pop-ups
      ctx.font = `700 ${Math.round(clamp(P * 3, 11, 14))}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      pops = pops.filter((p) => (p.life -= dt / 1.4) > 0);
      for (const p of pops) {
        ctx.globalAlpha = clamp(p.life * 2, 0, 1);
        const y = p.y - (1 - p.life) * 22;
        ctx.fillStyle = 'rgba(8,10,20,.8)';
        ctx.fillText(p.text, p.x + 1, y + 1);
        ctx.fillStyle = '#f4f0d8';
        ctx.fillText(p.text, p.x, y);
      }
      ctx.globalAlpha = 1;
    },
  };
}
