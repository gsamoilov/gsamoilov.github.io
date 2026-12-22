/**
 * Alien Sea: sunny alien shallows (bright turquoise water over pale sand).
 * - sunlight shimmering on the surface and swaying light shafts; a wreck far off in the haze
 * - coral everywhere: brain-coral domes, orange table coral, purple tube coral, glowing fans; seagrass that
 *   sways gently
 * - schools of little yellow big-eyed fish (they scatter from the cursor); bubbles rising
 * - now and then a big round fish cruises through, mouth opening and closing (get your cursor in its mouth:
 *   that's the Snack badge)
 * - click: a scanner pulse (ring + grid sweep) and a burst of bubbles; on the wreck, it's mapped in green grid
 */
import { badgeEvent, drawGlow, drawRing, drawStreak, pageCovers, rand, type Effect, layer, put, type Layer } from './kit';

interface Fish { x: number; y: number; vx: number; vy: number; s: number; school: number; face: number }

/**
 * A little reef fish: a tapered body with a darker back and pale belly, a forked tail that wags (the body
 * bends with it), a dorsal and a pectoral fin, and a bright eye near the front. Tilts with its swim direction.
 */
function paintFish(ctx: CanvasRenderingContext2D, s: number, wagPhase: number) {
  const wag = Math.sin(wagPhase) * s * 0.18;
  const t = wagPhase / 12;
  ctx.save();
  // tail fin
  ctx.fillStyle = '#e0a51c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.95, wag * 0.6);
  ctx.lineTo(-s * 1.75, -s * 0.6 + wag);
  ctx.lineTo(-s * 1.5, wag);
  ctx.lineTo(-s * 1.75, s * 0.6 + wag);
  ctx.closePath();
  ctx.fill();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, -s * 0.5);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.95, s * 0.3, -s * 0.55);
  ctx.fill();
  // body: rounded at the head, narrowing to the tail
  ctx.fillStyle = '#ffd23a';
  ctx.beginPath();
  ctx.moveTo(s * 1.05, 0);
  ctx.bezierCurveTo(s * 0.95, -s * 0.72, -s * 0.3, -s * 0.7, -s * 1.0, wag * 0.6 - s * 0.12);
  ctx.lineTo(-s * 1.0, wag * 0.6 + s * 0.12);
  ctx.bezierCurveTo(-s * 0.3, s * 0.7, s * 0.95, s * 0.66, s * 1.05, 0);
  ctx.fill();
  // darker back, lighter belly
  ctx.fillStyle = 'rgba(200,120,10,.35)';
  ctx.beginPath();
  ctx.moveTo(s * 0.9, -s * 0.3);
  ctx.bezierCurveTo(s * 0.6, -s * 0.66, -s * 0.3, -s * 0.62, -s * 0.95, wag * 0.6 - s * 0.1);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.2, s * 0.9, -s * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,250,210,.55)';
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.34, s * 0.6, s * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  // a stripe behind the gills
  ctx.strokeStyle = 'rgba(190,90,10,.5)';
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath();
  ctx.moveTo(s * 0.25, -s * 0.58);
  ctx.quadraticCurveTo(s * 0.05, 0, s * 0.25, s * 0.56);
  ctx.stroke();
  // pectoral fin
  ctx.fillStyle = 'rgba(255,240,170,.85)';
  ctx.beginPath();
  ctx.ellipse(s * 0.05, s * 0.18, s * 0.3, s * 0.12, 0.6 + Math.sin(t * 9 + s) * 0.4, 0, Math.PI * 2);
  ctx.fill();
  // eye: big, near the front, with a glint
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s * 0.58, -s * 0.12, s * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1820';
  ctx.beginPath();
  ctx.arc(s * 0.64, -s * 0.12, s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(s * 0.66, -s * 0.2, Math.max(1, s * 0.07), Math.max(1, s * 0.07));
  ctx.restore();
}

/** The fish drawn once per tail position (8 frames, at 2× for sharpness), so a frame is just a few drawImages. */
const FISH_S = 12, FISH_FRAMES = 8;
let fishSheet: HTMLCanvasElement | null = null;
function fishFrames() {
  if (fishSheet) return fishSheet;
  const cw = FISH_S * 4, ch = FISH_S * 2.4;
  fishSheet = document.createElement('canvas');
  fishSheet.width = cw * 2 * FISH_FRAMES;
  fishSheet.height = ch * 2;
  const g = fishSheet.getContext('2d')!;
  for (let i = 0; i < FISH_FRAMES; i++) {
    g.save();
    g.translate((i * cw + cw * 0.55) * 2, ch);
    g.scale(2, 2);
    paintFish(g, FISH_S, (i / FISH_FRAMES) * Math.PI * 2);
    g.restore();
  }
  return fishSheet;
}
function drawFish(ctx: CanvasRenderingContext2D, f: Fish, t: number) {
  const sheet = fishFrames(), cw = FISH_S * 4, ch = FISH_S * 2.4;
  const fr = Math.floor((((t * 12 + f.s * 3) / (Math.PI * 2)) % 1) * FISH_FRAMES);
  const k = f.s / FISH_S;
  ctx.save();
  ctx.translate(f.x, f.y);
  // turning round: the fish squashes through face-on instead of flipping in one frame
  ctx.scale(f.face * k, k);
  ctx.rotate(Math.atan2(f.vy, Math.abs(f.vx) + 0.3) * 0.5);
  ctx.drawImage(sheet, fr * cw * 2, 0, cw * 2, ch * 2, -cw * 0.55, -ch / 2, cw, ch);
  ctx.restore();
}

/** A far-off giant, facing right with its nose at (0, 0): a long armoured body that thins to a whip, a heavy jaw
 *  with hooked feelers, sail fins with ribs. Drawn solid and small on its own canvas; the caller lays that down
 *  see-through, so overlapping parts stay one even shade and the deep water softens it. */
function paintLeviathan(g: CanvasRenderingContext2D, len: number, t: number): [number, number, number][] {
  const N = 44, top: [number, number][] = [], bot: [number, number][] = [], mid: [number, number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N; // 0 = nose, 1 = tail tip
    const y = Math.sin(t * 0.6 - f * 5) * len * 0.045 * f + Math.sin(f * 3) * len * 0.02;
    // a wedge of a head, a neck, a deep chest, then a long taper
    const wd = len * (f < 0.1 ? 0.004 + Math.sqrt(f / 0.1) * 0.044 : f < 0.16 ? 0.048 - Math.sin(((f - 0.1) / 0.06) * Math.PI) * 0.007 : 0.05 * Math.sin(Math.min(1, 0.72 + (f - 0.16) * 2) * (Math.PI / 2)) * (1 - Math.max(0, f - 0.3) / 0.7) ** 1.25 + 0.003);
    top.push([-f * len, y - wd]);
    bot.push([-f * len, y + wd * 0.85]);
    mid.push([-f * len, y, wd]);
  }
  const fin = (i: number, up: number, L: number, back: number, ph: number) => {
    // a sail: a leading spine, three ribs behind it, the web scalloped between their tips
    const [x, y] = up > 0 ? top[i] : bot[i], sw = Math.sin(t * 0.9 + ph) * 0.16, tips: [number, number][] = [];
    for (let q = 0; q < 4; q++) {
      const a = 0.95 + q * 0.3 + sw, r = L * (1 - q * 0.17);
      tips.push([x - Math.cos(1.62 - a) * r * back, y - up * Math.abs(Math.sin(1.62 - a + 0.55)) * r]);
    }
    g.beginPath();
    g.moveTo(x + L * 0.12, y + up * len * 0.012);
    g.quadraticCurveTo(x - L * 0.05, y - up * L * 0.5, ...tips[0]);
    for (let q = 1; q < 4; q++) g.quadraticCurveTo((tips[q - 1][0] + tips[q][0]) / 2 + L * 0.1, (tips[q - 1][1] + tips[q][1]) / 2 + up * L * 0.06, ...tips[q]);
    g.quadraticCurveTo(x - L * 0.3, y, x - L * 0.42, y + up * len * 0.012);
    g.fillStyle = '#0a4250';
    g.fill();
    g.strokeStyle = '#1b6f7c';
    g.lineWidth = len * 0.0022;
    g.beginPath();
    for (const [tx, ty] of tips) g.moveTo(x, y), g.quadraticCurveTo((x + tx) / 2 + L * 0.08, (y + ty) / 2, tx, ty);
    g.stroke();
  };
  fin(9, 1, len * 0.12, 1, 0);
  fin(21, 1, len * 0.075, 1, 1.4);
  fin(31, 1, len * 0.045, 1, 2.6);
  // the tail's fluke
  const [tx, ty] = mid[N], fl = Math.sin(t * 0.6 - 5) * len * 0.02;
  g.fillStyle = '#0a4250';
  g.beginPath();
  g.moveTo(tx + len * 0.03, ty);
  g.quadraticCurveTo(tx - len * 0.01, ty - len * 0.012, tx - len * 0.06, ty - len * 0.055 + fl);
  g.quadraticCurveTo(tx - len * 0.028, ty, tx - len * 0.055, ty + len * 0.045 + fl);
  g.quadraticCurveTo(tx - len * 0.01, ty + len * 0.01, tx + len * 0.03, ty);
  g.fill();
  // the lower jaw, working slowly, and the feelers round it
  const jaw = 0.1 + Math.max(0, Math.sin(t * 0.5)) * 0.16, [jx, jy] = bot[4];
  g.save();
  g.translate(jx, jy - len * 0.012);
  g.rotate(jaw);
  g.fillStyle = '#062a34';
  g.beginPath();
  g.moveTo(-len * 0.012, -len * 0.01);
  g.quadraticCurveTo(len * 0.05, len * 0.004, len * 0.088, -len * 0.006);
  g.quadraticCurveTo(len * 0.05, len * 0.024, -len * 0.012, len * 0.016);
  g.fill();
  g.restore();
  g.strokeStyle = '#0a4250';
  g.lineCap = 'round';
  for (const [q, sp] of [[0, 0.055], [1, 0.075], [2, 0.09]]) {
    const wv = Math.sin(t * 1.1 + q) * 0.012;
    g.lineWidth = len * (0.006 - q * 0.0012);
    g.beginPath();
    g.moveTo(-len * 0.055, len * 0.02);
    g.bezierCurveTo(-len * 0.02, len * (0.05 + sp * 0.4), len * 0.02, len * (sp + wv), len * (0.05 - q * 0.018), len * (0.03 + sp * 0.35 + wv));
    g.stroke();
  }
  // the body: dark above, the faint light of the deep along its belly
  g.beginPath();
  g.moveTo(...top[0]);
  for (const p of top) g.lineTo(...p);
  for (let i = N; i >= 0; i--) g.lineTo(...bot[i]);
  g.closePath();
  g.fillStyle = '#062c37';
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = '#12525f';
  g.beginPath();
  g.moveTo(0, len);
  mid.forEach(([x, y, d]) => g.lineTo(x, y + d * 0.42));
  g.lineTo(-len, len);
  g.fill();
  // plates down its flank
  g.strokeStyle = '#02181f';
  g.lineWidth = len * 0.0024;
  g.beginPath();
  for (let i = 6; i < N - 3; i++) g.moveTo(mid[i][0], mid[i][1] - mid[i][2]), g.quadraticCurveTo(mid[i][0] - mid[i][2] * 0.55, mid[i][1], mid[i][0], mid[i][1] + mid[i][2]);
  g.stroke();
  g.restore();
  // the last sunlight, along its back, and a row of spines
  g.fillStyle = '#062c37';
  for (let i = 11; i < N - 6; i++) {
    const [x, y] = top[i], q = len * 0.022 * (1 - i / N);
    g.beginPath();
    g.moveTo(x + q * 0.5, y + 1);
    g.lineTo(x - q * 0.9, y - q);
    g.lineTo(x - q * 0.35, y + 1);
    g.fill();
  }
  g.strokeStyle = '#3d9aa4';
  g.lineWidth = len * 0.003;
  g.beginPath();
  top.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
  g.stroke();
  // the near flipper, over the body
  fin(12, -1, len * 0.13, 1, 0.7);
  return mid;
}

/** The wreck: a crashed starship half buried in the sand, its sleek hull broken in two, a tall fin, big engine
 *  pods at the stern and an orange livery stripe. Drawn once, opaque in hazy water-tinted colours (so nothing in it
 *  double-darkens). `shape` is the ship alone (no sand), for cutting the scan grid to it. */
function wreckSprite(ws: number) {
  const W = Math.ceil(ws), H = Math.ceil(ws * 0.62);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const P = (u: number, v: number): [number, number] => [u * W, v * H];
  const poly = (pts: [number, number][]) => {
    g.beginPath();
    pts.forEach(([u, v], i) => (i ? g.lineTo(...P(u, v)) : g.moveTo(...P(u, v))));
    g.closePath();
  };
  g.translate(W / 2, H / 2);
  g.rotate(-0.06);
  g.translate(-W / 2, -H / 2);
  const bow: [number, number][] = [[0.02, 0.64], [0.1, 0.5], [0.36, 0.45], [0.41, 0.49], [0.39, 0.57], [0.44, 0.65], [0.39, 0.72], [0.43, 0.8], [0.37, 0.9], [0.1, 0.88], [0.03, 0.76]];
  const stern: [number, number][] = [[0.5, 0.48], [0.47, 0.57], [0.52, 0.65], [0.48, 0.74], [0.51, 0.9], [0.91, 0.9], [0.96, 0.82], [0.96, 0.5], [0.89, 0.43], [0.56, 0.43]];
  const fin: [number, number][] = [[0.6, 0.44], [0.69, 0.12], [0.77, 0.1], [0.8, 0.14], [0.84, 0.44]];
  // girders bared across the break
  g.strokeStyle = '#2e5f6a';
  g.lineWidth = Math.max(1, ws * 0.008);
  g.beginPath();
  for (const v of [0.55, 0.63, 0.71, 0.79]) {
    g.moveTo(...P(0.4, v));
    g.lineTo(...P(0.5, v + 0.02));
  }
  g.moveTo(...P(0.4, 0.55));
  g.lineTo(...P(0.49, 0.79));
  g.stroke();
  // the fin behind, then both halves of the hull
  poly(fin);
  g.fillStyle = '#7fadb5';
  g.fill();
  for (const part of [bow, stern]) {
    poly(part);
    g.fillStyle = '#9cc5cb';
    g.fill();
  }
  // shading, panel seams, the stripe and lit ports, kept inside the hull
  for (const part of [bow, stern, fin]) {
    g.save();
    poly(part);
    g.clip();
    const sh = g.createLinearGradient(0, H * 0.4, 0, H * 0.92);
    sh.addColorStop(0, 'rgba(255,255,255,.18)');
    sh.addColorStop(0.45, 'rgba(40,90,100,0)');
    sh.addColorStop(1, 'rgba(30,70,82,.55)');
    g.fillStyle = sh;
    g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(50,95,105,.55)';
    g.lineWidth = 1;
    g.beginPath();
    for (let u = 0.06; u < 1; u += 0.055) {
      g.moveTo(...P(u, 0.1));
      g.lineTo(...P(u + 0.02, 0.95));
    }
    g.moveTo(...P(0, 0.7));
    g.lineTo(...P(1, 0.68));
    g.stroke();
    g.fillStyle = '#d9915e'; // the livery stripe
    g.fillRect(0, H * 0.55, W, H * 0.035);
    g.fillStyle = '#3d6f7a';
    for (let u = 0.12; u < 0.92; u += 0.045) g.fillRect(...P(u, 0.6), ws * 0.018, H * 0.03); // ports
    g.restore();
  }
  // engine pods at the stern, their rings and a dim glow left in one
  for (const [v, r] of [[0.58, 0.075], [0.77, 0.065]]) {
    g.fillStyle = '#6f9ea8';
    g.beginPath();
    g.ellipse(...P(0.965, v), r * W * 0.35, r * W, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3d6f7a';
    g.lineWidth = Math.max(1, ws * 0.01);
    g.beginPath();
    g.ellipse(...P(0.97, v), r * W * 0.22, r * W * 0.7, 0, 0, Math.PI * 2);
    g.stroke();
  }
  g.fillStyle = 'rgba(190,250,255,.8)';
  g.beginPath();
  g.ellipse(...P(0.972, 0.58), ws * 0.008, ws * 0.025, 0, 0, Math.PI * 2);
  g.fill();
  // the fin's beacon and a couple of lit windows on the bridge
  g.fillStyle = '#d9915e';
  g.fillRect(...P(0.72, 0.13), ws * 0.025, H * 0.02);
  g.fillStyle = 'rgba(190,250,255,.75)';
  for (const u of [0.66, 0.7, 0.74]) g.fillRect(...P(u, 0.3), ws * 0.02, H * 0.025);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const shape = document.createElement('canvas');
  shape.width = W;
  shape.height = H;
  shape.getContext('2d')!.drawImage(c, 0, 0);
  // half-buried: the sand drifts up over its lower side
  g.fillStyle = '#d8c99c';
  g.beginPath();
  g.moveTo(0, H);
  g.quadraticCurveTo(W * 0.2, H * 0.8, W * 0.5, H * 0.86);
  g.quadraticCurveTo(W * 0.8, H * 0.92, W, H * 0.84);
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  return { img: c, shape };
}

/** One 14 px tile of the scanner pulse's vertical lines. */
function stripeTile(c: string) {
  const t = document.createElement('canvas');
  t.width = 14;
  t.height = 1;
  const q = t.getContext('2d')!;
  q.fillStyle = c;
  q.fillRect(0, 0, 1, 1);
  return t;
}

/** The scan's "graph paper" over the wreck, at the screen's own pixel scale so every line is exactly 1 px. */
function scanGrid(shape: HTMLCanvasElement, sc: number) {
  const W = Math.round(shape.width * sc), H = Math.round(shape.height * sc);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const q = c.getContext('2d')!;
  q.fillStyle = 'rgba(93,255,154,.16)';
  q.fillRect(0, 0, W, H);
  q.fillStyle = 'rgba(93,255,154,.8)';
  const step = Math.max(6, Math.round((shape.width / 26) * sc));
  for (let x = 0; x < W; x += step) q.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += step) q.fillRect(0, y, W, 1);
  q.globalCompositeOperation = 'destination-in';
  q.drawImage(shape, 0, 0, W, H);
  return c;
}

export default function subsea(colors: string[]): Effect {
  let wreckScans = 0;
  // the wreck: where it lies (clear of the save point and the page's text), its picture, and the scan's fade
  let wreck: { x: number; y: number; ws: number; img: HTMLCanvasElement; shape: HTMLCanvasElement; grid?: HTMLCanvasElement; gridAt?: number } | null = null;
  let wreckGrid = 0, wreckCheck = 1;
  const [teal, glow, coralPink] = colors;
  let w = 0, h = 0;
  let back: Layer | null = null, rays: Layer | null = null;
  let net: HTMLCanvasElement | null = null; // caustics: the light's net
  let far: { x: number; y: number; ph: number }[] = []; // a distant shoal
  let grass: { x: number; hgt: number; seed: number }[] = [];
  let fans: { x: number; s: number; seed: number }[] = [];
  let fish: Fish[] = [];
  let bubbles: { x: number; y: number; r: number; vy: number }[] = [];
  let scans: { x: number; y: number; r: number }[] = [];
  let stripes: CanvasPattern | null = null;
  let big: { x: number; y: number; dir: number; t: number; lunge: number; seen: number } | null = null;
  let nextBig = rand(12, 22);
  let giant: { x: number; y: number; dir: number; len: number } | null = null;
  let giantLayer: Layer | null = null, bubbleImg: Layer | null = null;
  let nextGiant = rand(15, 30);
  let fanSprites: HTMLCanvasElement[] = [];
  const bed = () => h - Math.max(50, h * 0.11);
  /** the sand's surface at x (the dunes rise and dip around bed()) */
  const sandY = (x: number) => bed() - Math.sin(x * 0.008) * 14 - Math.sin(x * 0.021) * 5;

  /** The light's net: a small tile of bright threads where wavy bands cross. */
  const netTile = () => {
    const S = 160, c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!, im = g.createImageData(S, S), T = (Math.PI * 2) / S;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const a = x * T * 3 + Math.sin(y * T * 2 + 1) * 1.3 + Math.sin(y * T * 5) * 0.4, b = y * T * 4 + Math.sin(x * T * 3) * 1.2 + Math.sin(x * T * 5 + 2) * 0.5, d = (x + y) * T * 2 + Math.sin(x * T * 2) * 1.1;
      const v = Math.max(1 - Math.abs(Math.sin(a)), 1 - Math.abs(Math.sin(b)), 1 - Math.abs(Math.sin(d))) ** 7;
      im.data.set([255, 255, 240, v * 210], (y * S + x) * 4);
    }
    g.putImageData(im, 0, 0);
    return c;
  };

  /** Water, the reefs behind, the far wreck, sand and the coral (static). */
  const buildBack = () => {
    back = layer(w, h, () => {});
    const g = back.getContext('2d')!;
    const sea = g.createLinearGradient(0, 0, 0, h);
    for (const [k, c] of [[0, '#a4fbf2'], [0.14, '#56dcdf'], [0.42, '#27aac2'], [0.78, '#12728f'], [1, '#0d5a78']] as [number, string][]) sea.addColorStop(k, c);
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    // the light pouring in from above
    const top = g.createRadialGradient(w * 0.55, -h * 0.1, 0, w * 0.55, -h * 0.1, h * 0.8);
    top.addColorStop(0, 'rgba(240,255,240,.6)');
    top.addColorStop(1, 'rgba(200,255,240,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, w, h);
    // reefs fading off into the blue: cliffs, arches of rock, tall kelp and coral heads
    for (const [d, c, rise] of [[0, '#2a9db6', 0.34], [1, '#1b86a2', 0.24], [2, '#11708c', 0.15]] as [number, string, number][]) {
      const s = rand(0, 99), yAt = (x: number) => bed() - h * rise * (0.25 + 0.75 * Math.max(0, Math.sin(x * 0.0045 + s) * 0.6 + Math.sin(x * 0.011 + s * 2) * 0.35 + 0.15)) - Math.abs(Math.sin(x * 0.05 + s)) * 7 - Math.abs(Math.sin(x * 0.13 + s)) * 4;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w + 4; x += 4) g.lineTo(x, yAt(x));
      g.lineTo(w, h);
      g.fill();
      for (let i = 0; i < w / (34 - d * 6); i++) {
        const x = rand(0, w), y = yAt(x) + 4, r = rand(5, 13) * (0.7 + d * 0.35), type = rand(0, 1);
        g.beginPath();
        if (type < 0.3) g.ellipse(x, y, r * 1.5, r, 0, Math.PI, 0);
        else if (type < 0.5) for (const q of [0, 0.7]) g.ellipse(x + q * r, y - r * (1.6 - q), r * (1.5 - q * 0.5), r * 0.28, 0, 0, Math.PI * 2), g.rect(x - 1.5, y - r * 1.5, 3, r * 1.6);
        else if (type < 0.75) for (let q = -3; q <= 3; q++) g.moveTo(x - 1, y), g.quadraticCurveTo(x + q * r * 0.25, y - r, x + q * r * 0.5, y - r * rand(1.4, 2.2)), g.lineTo(x + q * r * 0.5 + 2, y - r * 1.5), g.quadraticCurveTo(x + q * r * 0.2 + 2, y - r * 0.9, x + 1.5, y);
        else { // kelp
          const H = r * rand(5, 9);
          for (let q = 0; q < H; q += 5) g.ellipse(x + Math.sin(q * 0.05 + x) * 5 + (q % 10 ? 3 : -3), y - q, 4 + d, 1.6, q % 10 ? -0.5 : 0.5, 0, Math.PI * 2), g.closePath();
        }
        g.fill();
      }
      const m = g.createLinearGradient(0, bed() - h * rise, 0, bed());
      m.addColorStop(0, 'rgba(60,190,205,0)');
      m.addColorStop(1, 'rgba(60,190,205,.42)');
      g.fillStyle = m;
      g.fillRect(0, bed() - h * rise, w, h * rise + 20);
    }
    // sand dunes: sunlit along the crests, blue-green in the shade of the water
    const sg = g.createLinearGradient(0, bed() - 20, 0, h);
    sg.addColorStop(0, '#efe2b4');
    sg.addColorStop(0.35, '#cdbf92');
    sg.addColorStop(1, '#7d9a8c');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 10) g.lineTo(x, sandY(x));
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(120,100,60,0.18)';
    for (let i = 0; i < w / 6; i++) {
      const x = rand(0, w);
      g.fillRect(x, rand(sandY(x) + 2, h), 2, 1); // grains
    }
    // the wreck, lying on the sand somewhere the save point and the page's text don't cover
    const ws = Math.min(w, h) * (w > 700 ? 0.34 : 0.4);
    const clear = (x: number) => {
      const y = sandY(x) - ws * 0.2;
      return [[0, 0], [-0.42, 0.05], [0.42, 0.05], [0, -0.25], [-0.25, -0.1], [0.25, -0.1]].every(([dx, dy]) => !pageCovers(x + dx * ws, y + dy * ws, w, h, 6));
    };
    const wx = [0.8, 0.88, 0.7, 0.6, 0.5, 0.25, 0.15, 0.4].map((f) => w * f).find(clear) ?? w * 0.8;
    wreck = { x: wx, y: sandY(wx) + ws * 0.06, ws, ...wreckSprite(ws) };
    g.drawImage(wreck.img, wx - ws / 2, wreck.y - wreck.img.height);
    // the bare sand: ripples, pebbles, shells and the odd starfish (drawn first, the coral sits over them)
    g.strokeStyle = 'rgba(150,125,80,.28)';
    g.lineWidth = 1.2;
    for (let i = 0; i < w / 40; i++) {
      const x = rand(0, w), y = rand(sandY(x) + 8, h - 6), len = rand(16, 40);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
      g.stroke();
    }
    for (let i = 0; i < w / 70; i++) {
      const x = rand(0, w), y = rand(sandY(x) + 6, h - 4);
      for (let j = 0; j < 3; j++) {
        g.fillStyle = ['#a99f8c', '#8d8576', '#bdb3a0'][j];
        g.beginPath();
        g.ellipse(x + rand(-9, 9), y + rand(-2, 3), rand(2, 4.5), rand(1.5, 3), 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    for (let i = 0; i < w / 160; i++) {
      const x = rand(0, w), y = rand(sandY(x) + 10, h - 8), r = rand(4, 7);
      if (i % 3 === 0) {
        // a starfish
        g.fillStyle = '#e8875f';
        g.beginPath();
        for (let a = 0; a < 10; a++) {
          const ang = (a / 10) * Math.PI * 2 - Math.PI / 2, rr = a % 2 ? r * 0.4 : r;
          g.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr * 0.7);
        }
        g.closePath();
        g.fill();
      } else {
        // a scallop shell
        g.fillStyle = '#f2e3d0';
        g.beginPath();
        g.moveTo(x, y + r * 0.5);
        g.arc(x, y, r * 0.8, Math.PI * 1.05, Math.PI * 1.95);
        g.closePath();
        g.fill();
        g.strokeStyle = 'rgba(160,120,90,.5)';
        g.lineWidth = 0.8;
        for (const a of [1.25, 1.5, 1.75]) {
          g.beginPath();
          g.moveTo(x, y + r * 0.5);
          g.lineTo(x + Math.cos(a * Math.PI) * r * 0.8, y + Math.sin(a * Math.PI) * r * 0.8);
          g.stroke();
        }
      }
    }
    const round = (x: number, y: number, r: number, lit: string, dark: string) => {
      const q = g.createRadialGradient(x - r * 0.35, y - r * 0.4, 0, x, y, r);
      q.addColorStop(0, lit);
      q.addColorStop(1, dark);
      return q;
    };
    // coral: brain domes, table coral, tube coral (stay put; the glowing fans are animated); fewer and spaced
    // out so the clumps don't pile into each other, and none in front of the wreck
    const k = Math.max(0.8, Math.min(1.4, w / 900));
    const placed: number[] = [];
    for (let i = 0; i < Math.round(w / 110); i++) {
      const x = rand(0, w), y = sandY(x) + rand(3, 8); // sitting in the sand, not floating over a dip
      if (placed.some((p) => Math.abs(p - x) < 58 * k) || Math.abs(x - wx) < ws * 0.5) continue;
      placed.push(x);
      const type = i % 3;
      if (type === 0) {
        // brain coral: a bumpy dome with ridges
        const r = rand(18, 30) * k;
        g.fillStyle = round(x, y - r * 0.4, r * 1.2, ['#ff9cc4', '#cf9cf4', '#ffbf9a'][i % 3], ['#a83f78', '#7040a8', '#c8583c'][i % 3]);
        g.beginPath();
        g.ellipse(x, y, r, r * 0.75, 0, Math.PI, 0);
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 1.5;
        for (let j = 1; j < 4; j++) {
          g.beginPath();
          g.ellipse(x, y, r * (j / 4), r * 0.75 * (j / 4), 0, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
        }
      } else if (type === 1) {
        // table coral: a stalk and flat plates
        g.fillStyle = round(x, y - 26 * k, 36 * k, '#ffc878', '#c06a2a');
        g.fillRect(x - 3 * k, y - 26 * k, 6 * k, 26 * k);
        for (const [dy, pw] of [[-26, 34], [-16, 24]]) {
          g.beginPath();
          g.ellipse(x, y + dy * k, pw * k, 5 * k, 0, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // tube coral: a bunch of purple tubes with lighter rims
        for (let j = 0; j < 5; j++) {
          const tx = x + (j - 2) * 7 * k, th = rand(18, 40) * k;
          g.fillStyle = round(tx - 2 * k, y - th, 26 * k, '#a87aee', '#5a34a0');
          g.fillRect(tx - 3 * k, y - th, 6 * k, th);
          g.fillStyle = '#c9a6ff';
          g.beginPath();
          g.ellipse(tx, y - th, 3.5 * k, 1.8 * k, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  };

  return {
    dev: { 'Big fish': () => (nextBig = 0), Leviathan: () => (nextGiant = 0) },
    maxDpr: 1.25,
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildBack();
      grass = Array.from({ length: Math.round(w / 9) }, () => ({ x: rand(0, w), hgt: rand(14, 58), seed: rand(0, 10) }));
      fans = Array.from({ length: Math.round(w / 220) }, () => ({ x: rand(0, w), s: rand(0.7, 1.2), seed: rand(0, 10) })).filter((f) => !wreck || Math.abs(f.x - wreck.x) > wreck.ws * 0.6); // not in front of the wreck
      fish = [];
      for (let sc = 0; sc < 3; sc++) {
        const cx = rand(w * 0.1, w * 0.9), cy = rand(h * 0.25, h * 0.7);
        for (let i = 0; i < 6; i++) fish.push({ x: cx + rand(-40, 40), y: cy + rand(-25, 25), vx: rand(0.5, 1) * (sc % 2 ? -1 : 1), vy: 0, s: rand(7, 11), school: sc, face: sc % 2 ? -1 : 1 });
      }
      net ??= netTile();
      far = Array.from({ length: 34 }, () => ({ x: rand(-70, 70), y: rand(-24, 24), ph: rand(0, 6) }));
      // soft-edged light shafts, one picture, small (it's a blur anyway) and swayed
      rays = layer(w * 1.3, h * 0.92, (g) => {
        for (let i = 0; i < 15; i++) {
          const x = rand(0, w * 1.3), W = rand(14, 70), out = (x - w * 0.65) * 0.35;
          for (let q = 4; q > 0; q--) {
            g.fillStyle = `rgba(255,255,240,${rand(0.03, 0.055)})`;
            g.beginPath();
            g.moveTo(x - (W * q) / 8, 0);
            g.lineTo(x + (W * q) / 8, 0);
            g.lineTo(x + out + (W * q) / 2.6, h);
            g.lineTo(x + out - (W * q) / 2.6, h);
            g.fill();
          }
        }
        g.globalCompositeOperation = 'destination-in';
        const f = g.createLinearGradient(0, 0, 0, h * 0.92);
        f.addColorStop(0, '#000');
        f.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = f;
        g.fillRect(0, 0, w * 1.3, h);
      }, 0.3);
      // sea fans are drawn once with their glow baked in (shadowBlur every frame was slow)
      fanSprites = [glow, coralPink].map((c) => {
        const R = 22 * Math.max(0.8, w / 900) * 1.2, pad = 14;
        const cv = document.createElement('canvas');
        cv.width = Math.ceil(R * 2 + pad * 2);
        cv.height = Math.ceil(R + pad * 2);
        const g = cv.getContext('2d')!;
        g.fillStyle = c;
        g.shadowColor = c;
        g.shadowBlur = 12;
        g.beginPath();
        g.moveTo(cv.width / 2, R + pad);
        g.arc(cv.width / 2, R + pad, R, Math.PI * 1.1, Math.PI * 1.9);
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255,255,255,.35)';
        g.lineWidth = 1;
        for (let a = 1.15; a < 1.9; a += 0.12) {
          g.beginPath();
          g.moveTo(cv.width / 2, R + pad);
          g.lineTo(cv.width / 2 + Math.cos(a * Math.PI) * R * 0.92, R + pad + Math.sin(a * Math.PI) * R * 0.92);
          g.stroke();
        }
        return cv;
      });
      bubbles = Array.from({ length: 25 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 4), vy: rand(0.4, 1.2) }));
    },
    click(x, y) {
      scans.push({ x, y, r: 0 });
      // scan the far wreck five times: the scanner has it all mapped
      if (wreck && Math.abs(x - wreck.x) < wreck.ws * 0.5 && y < wreck.y && y > wreck.y - wreck.img.height) {
        wreckGrid = 1; // mapped: a green grid over it, fading out
        if (++wreckScans === 5) badgeEvent('salvager');
      }
      for (let i = 0; i < 12; i++) bubbles.push({ x: x + rand(-14, 14), y: y + rand(-10, 10), r: rand(1.5, 6), vy: rand(0.6, 1.8) });
    },
    frame({ ctx, t, mouse: m, paint }) {
      put(ctx, back);
      // a shoal so far off it's only shadows, wheeling about
      const fx = w * (0.5 + Math.sin(t * 0.05) * 0.42), fy = h * (0.42 + Math.sin(t * 0.11) * 0.08), dir = Math.cos(t * 0.05) > 0 ? 1 : -1;
      ctx.fillStyle = 'rgba(12,96,120,.5)';
      ctx.beginPath();
      for (const f of far) {
        const x = fx + f.x + Math.sin(t * 0.6 + f.ph) * 14, y = fy + f.y + Math.sin(t * 0.8 + f.x * 0.05) * 9;
        ctx.moveTo(x + dir * 5, y);
        ctx.quadraticCurveTo(x, y - 3, x - dir * 4, y);
        ctx.lineTo(x - dir * 7, y - 2.4);
        ctx.lineTo(x - dir * 7, y + 2.4);
        ctx.lineTo(x - dir * 4, y);
        ctx.quadraticCurveTo(x, y + 3, x + dir * 5, y);
      }
      ctx.fill();
      // the page may not have been laid out when the wreck was placed: check once more, a moment in
      if (wreckCheck && t > wreckCheck) {
        wreckCheck = 0;
        if (wreck && pageCovers(wreck.x, wreck.y - wreck.ws * 0.2, w, h, 6)) buildBack();
      }
      if (wreck && wreckGrid > 0) {
        wreckGrid = Math.max(0, wreckGrid - 1 / 45); // about 0.75 s
        const sc = ctx.getTransform().a; // device px per css px
        if (!wreck.grid || wreck.gridAt !== sc) (wreck.grid = scanGrid(wreck.shape, sc)), (wreck.gridAt = sc);
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0); // whole device pixels, so the lines stay crisp and even
        ctx.globalAlpha = Math.min(1, wreckGrid * 1.5);
        ctx.drawImage(wreck.grid, Math.round((wreck.x - wreck.ws / 2) * sc), Math.round((wreck.y - wreck.img.height) * sc));
        ctx.restore();
      }
      // the light's net: rippling under the surface, and playing over the sand
      if (net) {
        const N = 220;
        for (const [y, H, a] of [[0, 26, 0.55], [26, 18, 0.28], [44, 12, 0.13], [bed() - 6, 30, 0.2], [bed() + 24, h - bed() - 24, 0.14]]) {
          ctx.globalAlpha = a;
          for (let x = -(((t * 9 + y * 3) % N) + N) % N; x < w; x += N) ctx.drawImage(net, 0, (y * 1.7 + Math.sin(t * 0.3) * 12 + 14) % 80, 160, 78, x, y, N, H);
        }
        ctx.globalAlpha = 1;
      }
      // the giant in the deep: every couple of minutes, a dark shape a screen long drifts across, far off
      nextGiant -= 1 / 60;
      if (!giant && nextGiant <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1, len = Math.max(w, h) * rand(0.7, 0.95);
        giant = { x: dir > 0 ? -60 : w + 60, y: rand(h * 0.3, h * 0.5), dir, len };
      }
      if (giant) {
        giant.x += giant.dir * 0.45;
        // drawn small and solid on its own canvas, then laid down large and see-through
        const L = giant.len, GW = L * 1.2, GH = L * 0.46, d = giant.dir;
        giantLayer ??= layer(GW, GH, () => {}, 0.6);
        if (paint) {
          const gg = giantLayer.getContext('2d')!;
          gg.clearRect(0, 0, GW, GH);
          gg.save();
          gg.translate(L * 1.08, GH / 2);
          const spine = paintLeviathan(gg, L, t);
          gg.restore();
          ctx.save();
          ctx.translate(giant.x, giant.y);
          ctx.scale(d, 1);
          ctx.globalAlpha = 0.5;
          put(ctx, giantLayer, -L * 1.08, -GH / 2);
          // lights along its flank: a pulse of glow runs from its head to its tail
          for (let i = 5; i < spine.length - 4; i += 2) {
            const [px, py, wd] = spine[i], beat = Math.max(0, Math.sin(t * 1.5 - i * 0.22)) ** 4;
            drawGlow(ctx, px, py + wd * 0.18, (0.0016 + wd / L * 0.024) * L, '#5ff5dc', 0.16 + beat * 0.6);
          }
          drawGlow(ctx, -L * 0.047, -L * 0.004, L * 0.0034, '#d8fff4', 0.75 + Math.sin(t * 0.8) * 0.15);
          ctx.restore();
          ctx.globalAlpha = 1;
        }
        if ((giant.dir > 0 && giant.x - giant.len > w + 60) || (giant.dir < 0 && giant.x + giant.len < -60)) {
          giant = null;
          giantLayer = null;
          nextGiant = rand(90, 150);
        }
      }
      // light shafts, swaying
      ctx.globalAlpha = 0.85 + Math.sin(t * 0.5) * 0.15;
      put(ctx, rays, -w * 0.15 + Math.sin(t * 0.22) * w * 0.05, 0);
      ctx.globalAlpha = 1;

      // the big round fish: cruises through now and then, gulping
      nextBig -= 1 / 60;
      if (!big && nextBig <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        big = { x: dir > 0 ? -120 : w + 120, y: rand(h * 0.3, h * 0.6), dir, t: 0, lunge: 0, seen: 0 };
        nextBig = rand(25, 45);
      }
      if (big) {
        const B = big, s = Math.max(0.9, Math.min(1.6, w / 800));
        B.t += 1 / 60;
        // it only sees what's ahead: the cursor inside a 30° cone in front of its head (and not too far)
        const hx = B.x + B.dir * 40 * s, hy = B.y + Math.sin(B.t * 0.9) * 10 * s;
        const fdx = (m.x - hx) * B.dir, fdy = m.y - hy;
        const sees = m.active && fdx > 0 && fdx < 420 * s && Math.abs(Math.atan2(fdy, fdx)) < Math.PI / 12;
        // spotted: it lunges, mouth wide, steering at the cursor; lose it and it slows back to a cruise
        B.lunge = sees ? Math.min(1, B.lunge + (1 / 60) * 3) : Math.max(0, B.lunge - (1 / 60) * 1.2);
        if (sees) B.y += Math.sign(fdy) * Math.min(Math.abs(fdy), 1.6 * s);
        B.x += B.dir * (1.1 + B.lunge * 4.5);
        const gulp = Math.max(B.lunge, Math.sin(B.t * 2.2), 0); // mouth opening
        const by = hy; // a slow bob as it swims
        const mx = B.x + B.dir * 48 * s, my = by + 6 * s;
        if (m.active && gulp > 0.4 && Math.hypot(m.x - mx, m.y - my) < 26 * s) badgeEvent('snack');
        // a few bubbles out of the mouth as it shuts
        if (gulp > 0 && gulp < 0.2 && Math.cos(B.t * 2.2) < 0 && Math.random() < 0.3) bubbles.push({ x: mx, y: my - 4 * s, r: rand(1.5, 3.5), vy: rand(0.6, 1.3) });
        ctx.save();
        ctx.translate(B.x, by);
        ctx.scale(B.dir * s, s);
        // lunging: it tears the water into streaks behind it
        if (B.lunge > 0.25) for (let q = 0; q < 5; q++) drawStreak(ctx, -60 - ((t * 420 + q * 37) % 90), -26 + q * 13, 1, 0, 60, 0.7, '#e8fffb', B.lunge * 0.45);
        ctx.globalAlpha = 1;
        const wag = Math.sin(B.t * (5 + B.lunge * 9));
        const finFill = (c1: string, c2: string, x0: number, y0: number, x1: number, y1: number) => {
          const gr = ctx.createLinearGradient(x0, y0, x1, y1);
          gr.addColorStop(0, c1);
          gr.addColorStop(1, c2);
          return gr;
        };
        // tail: a broad forked fin that sways, see-through at its tips, with rays
        ctx.fillStyle = finFill('#e8742a', 'rgba(255,160,80,.55)', -42, 0, -86, 0);
        ctx.beginPath();
        ctx.moveTo(-40, 0);
        ctx.quadraticCurveTo(-60, -8 + wag * 3, -86, -32 + wag * 7);
        ctx.quadraticCurveTo(-74, -4 + wag * 4, -78, 0 + wag * 5);
        ctx.quadraticCurveTo(-74, 4 + wag * 4, -86, 32 + wag * 7);
        ctx.quadraticCurveTo(-60, 8 + wag * 3, -40, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(160,60,10,.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const k of [-0.8, -0.45, -0.15, 0.15, 0.45, 0.8]) {
          ctx.moveTo(-44, k * 4);
          ctx.quadraticCurveTo(-62, k * 14 + wag * 3, -80, k * 30 + wag * 6);
        }
        ctx.stroke();
        // dorsal and lower fins, rippling
        ctx.fillStyle = finFill('#e8742a', 'rgba(255,170,90,.6)', 0, -30, 0, -58);
        ctx.beginPath();
        ctx.moveTo(-28, -18);
        ctx.lineTo(-26, -26);
        ctx.quadraticCurveTo(-10, -58 + wag * 2, 6, -52 + wag * 3);
        ctx.quadraticCurveTo(14, -44, 16, -32);
        ctx.lineTo(16, -24); // the fin's root, hidden under the body
        ctx.fill();
        ctx.fillStyle = finFill('#f08a3a', 'rgba(255,190,110,.55)', 0, 28, 0, 48);
        ctx.beginPath();
        ctx.moveTo(-28, 20);
        ctx.lineTo(-28, 26);
        ctx.quadraticCurveTo(-24, 46 - wag * 2, -10, 44 - wag * 2);
        ctx.quadraticCurveTo(-6, 36, -2, 33);
        ctx.lineTo(-2, 26);
        ctx.fill();
        // body: round, shaded from a darker back to a pale belly
        const body = ctx.createLinearGradient(0, -38, 0, 36);
        body.addColorStop(0, '#d9631f');
        body.addColorStop(0.4, '#ff9a3c');
        body.addColorStop(0.8, '#ffc96e');
        body.addColorStop(1, '#ffe3a8');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(-46, 0);
        ctx.bezierCurveTo(-40, -40, 34, -44, 52, -2);
        ctx.bezierCurveTo(54, 26, 20, 40, -6, 36);
        ctx.bezierCurveTo(-30, 32, -46, 18, -46, 0);
        ctx.fill();
        ctx.save();
        ctx.clip();
        // scales: rows of little arcs, fading out towards the belly
        ctx.strokeStyle = 'rgba(170,70,15,.28)';
        ctx.lineWidth = 1.2;
        for (let row = 0; row < 6; row++) {
          ctx.globalAlpha = 1 - row / 6;
          for (let x = -40 + (row % 2) * 5; x < 22; x += 10) {
            ctx.beginPath();
            ctx.arc(x, -30 + row * 9, 5.5, Math.PI * 0.3, Math.PI * 1.7, true);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
        // sunlight along its back, a soft shadow along the belly
        ctx.strokeStyle = 'rgba(255,240,200,.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-36, -22);
        ctx.bezierCurveTo(-20, -38, 20, -40, 40, -18);
        ctx.stroke();
        const under = ctx.createLinearGradient(0, 8, 0, 38);
        under.addColorStop(0, 'rgba(120,40,0,0)');
        under.addColorStop(1, 'rgba(120,40,0,.3)');
        ctx.fillStyle = under;
        ctx.fillRect(-50, 8, 110, 32);
        ctx.restore();
        // its markings: three soft bars, a dark saddle under the fin
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(-46, 0);
        ctx.bezierCurveTo(-40, -40, 34, -44, 52, -2);
        ctx.bezierCurveTo(54, 26, 20, 40, -6, 36);
        ctx.bezierCurveTo(-30, 32, -46, 18, -46, 0);
        ctx.clip();
        ctx.fillStyle = 'rgba(150,44,16,.3)';
        for (const [bx, bw] of [[-32, 9], [-12, 12], [9, 8]]) {
          ctx.beginPath();
          ctx.moveTo(bx - bw / 2, -46);
          ctx.quadraticCurveTo(bx - bw * 1.1, -4, bx - bw * 0.2, 22);
          ctx.quadraticCurveTo(bx + bw * 0.7, -4, bx + bw / 2, -46);
          ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,255,255,.22)'; // light rippling over its back
        for (let q = 0; q < 4; q++) {
          const rx = ((q * 27 + t * 22) % 108) - 52;
          ctx.beginPath();
          ctx.ellipse(rx, -23 + Math.sin(q * 2.2) * 5, 11, 1.7, 0.12, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        // gill curve
        ctx.strokeStyle = 'rgba(150,60,10,.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(30, 2, 20, Math.PI * 0.6, Math.PI * 1.35);
        ctx.stroke();
        // pectoral fin, paddling, with rays
        ctx.save();
        ctx.translate(12, 10);
        ctx.rotate(0.5 + Math.sin(B.t * 7) * 0.35);
        ctx.fillStyle = 'rgba(255,200,130,.85)';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-10, -8, -22, -2);
        ctx.quadraticCurveTo(-12, 6, 0, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,100,40,.4)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        for (const k of [-4, -1, 2]) {
          ctx.moveTo(0, 0);
          ctx.lineTo(-20, k);
        }
        ctx.stroke();
        ctx.restore();
        // mouth: thick lips that open wide on a dark gullet
        ctx.fillStyle = '#3a1406';
        ctx.beginPath();
        ctx.ellipse(48, 6, 6.5, 1 + gulp * 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#c4501c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(48, 6, 7.5, 2 + gulp * 11, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,190,140,.6)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(48, 6, 8.5, 3 + gulp * 12, 0, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        // eye, with a highlight; the pupil follows your cursor
        const ex = 26, ey = -12;
        let lx = 2, ly = 0;
        if (sees) {
          const dx = (m.x - (B.x + B.dir * ex * s)) * B.dir, dy = m.y - (by + ey * s), d = Math.hypot(dx, dy) || 1;
          lx = (dx / d) * 3;
          ly = (dy / d) * 3;
        }
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath();
        ctx.arc(ex, ey, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(150,60,10,.5)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#0b1820';
        ctx.beginPath();
        ctx.arc(ex + lx, ey + ly, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ex + lx + 1.5, ey + ly - 2, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (B.x < -260 || B.x > w + 260) big = null;
      }

      // little yellow big-eyed fish, in schools; they scatter from the cursor
      const top = h * 0.14, floor = bed() - 60;
      const centres = [0, 1, 2].map((sc) => {
        const mates = fish.filter((o) => o.school === sc);
        return { x: mates.reduce((a, o) => a + o.x, 0) / mates.length, y: mates.reduce((a, o) => a + o.y, 0) / mates.length, vx: mates.reduce((a, o) => a + o.vx, 0) / mates.length };
      });
      for (const f of fish) {
        const c = centres[f.school];
        // stay together and swim the same way
        f.vx += (c.x - f.x) * 0.0006 + (c.vx - f.vx) * 0.02;
        f.vy += (c.y - f.y) * 0.0006 + Math.sin(t + f.s) * 0.005;
        if (m.active) {
          const dx = f.x - m.x, dy = f.y - m.y, d = Math.hypot(dx, dy);
          if (d < 110 && d > 0.1) {
            // dart away mostly sideways (a frightened fish turns and flees, it doesn't dive)
            const k = (1 - d / 110) * 0.35;
            f.vx += (dx / d) * k;
            f.vy += (dy / d) * k * 0.45;
          }
        }
        // keep off the sand and out of the surface: a soft push back that grows near the edge
        if (f.y > floor) f.vy -= (f.y - floor) * 0.004 + 0.02;
        if (f.y < top) f.vy += (top - f.y) * 0.004 + 0.02;
        f.vy *= 0.97;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > 2.4) [f.vx, f.vy] = [(f.vx / sp) * 2.4, (f.vy / sp) * 2.4];
        if (Math.abs(f.vx) < 0.4) f.vx += Math.sign(f.vx || f.face) * 0.04;
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < -40) f.x = w + 40;
        if (f.x > w + 40) f.x = -40;
        f.y = Math.max(h * 0.08, Math.min(bed() - 20, f.y));
        f.face += ((f.vx >= 0 ? 1 : -1) - f.face) * 0.15;
        drawFish(ctx, f, t);
      }

      // seagrass: short blades swaying gently in the current (no cursor physics)
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      for (const [i, c] of ['#1f6f66', '#3f9a72', '#8fd08a'].entries()) {
        ctx.strokeStyle = c;
        ctx.beginPath();
        for (const gr of grass) {
          const base = sandY(gr.x) + 6, dx = (i - 1) * 3.5, H = gr.hgt * (1 - i * 0.2), sway = Math.sin(t * 1.1 + gr.seed + dx * 0.3) * H * 0.2 + dx;
          ctx.moveTo(gr.x + dx, base);
          ctx.bezierCurveTo(gr.x + dx - sway * 0.3, base - H * 0.4, gr.x + dx + sway * 0.6, base - H * 0.7, gr.x + dx + sway, base - H);
        }
        ctx.stroke();
      }
      // glowing sea fans (pre-drawn with their glow; they pulse in brightness)
      for (const f of fans) {
        const spr = fanSprites[f.seed > 5 ? 0 : 1];
        if (!spr) break;
        const pulse = 0.5 + Math.sin(t * 1.5 + f.seed) * 0.3;
        ctx.globalAlpha = 0.55 + pulse * 0.35;
        const sw = spr.width * f.s, sh = spr.height * f.s;
        ctx.drawImage(spr, f.x - sw / 2, sandY(f.x) + 10 - sh + 14 * f.s, sw, sh);
      }
      ctx.globalAlpha = 1;

      // bubbles
      if (Math.random() < 0.08) bubbles.push({ x: rand(0, w), y: bed(), r: rand(1, 3.5), vy: rand(0.5, 1.4) });
      bubbleImg ??= layer(24, 24, (g) => {
        const b = g.createRadialGradient(12, 12, 4, 12, 12, 11);
        b.addColorStop(0, 'rgba(210,255,250,.05)');
        b.addColorStop(0.75, 'rgba(210,255,250,.22)');
        b.addColorStop(0.95, 'rgba(240,255,252,.95)');
        b.addColorStop(1, 'rgba(240,255,252,0)');
        g.fillStyle = b;
        g.fillRect(0, 0, 24, 24);
        g.fillStyle = '#fff';
        g.beginPath();
        g.ellipse(8.4, 7.6, 2.6, 1.6, -0.7, 0, Math.PI * 2);
        g.fill();
      }, 3);
      ctx.globalAlpha = 0.9;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.vy;
        b.vy = Math.min(2.6, b.vy + 0.006); // they gather speed as they rise
        b.x += Math.sin(t * 2 + b.r * 3) * 0.3;
        if (b.y < -10) {
          bubbles.splice(i, 1);
          continue;
        }
        // big ones wobble as they go
        const q = Math.sin(t * 7 + b.r * 9) * 0.09 * Math.min(1, b.r / 3), R = b.r * 1.15;
        ctx.drawImage(bubbleImg, b.x - R * (1 + q), b.y - R * (1 - q), R * 2 * (1 + q), R * 2 * (1 - q));
      }
      ctx.globalAlpha = 1;
      if (bubbles.length > 140) bubbles.splice(0, bubbles.length - 140);

      // the big fish, once scanned: corner brackets close in on it and hold a moment
      if (big && big.seen > 0) {
        big.seen -= 1 / 110;
        const sz = Math.max(0.9, Math.min(1.6, w / 800)), q = Math.min(1, (1 - big.seen) * 6), X = 98 * sz * (1.5 - q * 0.5), Y = 66 * sz * (1.5 - q * 0.5), c = 16;
        ctx.globalAlpha = Math.min(1, big.seen * 4) * q;
        ctx.strokeStyle = teal;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (const [ux, uy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const px = big.x - big.dir * 14 * sz + ux * X, py = big.y + uy * Y;
          ctx.moveTo(px - ux * c, py);
          ctx.lineTo(px, py);
          ctx.lineTo(px, py - uy * c);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // scanner pulses
      for (let i = scans.length - 1; i >= 0; i--) {
        const s = scans[i];
        s.r += 7 - (s.r / 300) * 3.5;
        const a = Math.max(0, 1 - s.r / 260);
        drawRing(ctx, s.x, s.y, s.r, '#eafffb', a * 0.75);
        drawRing(ctx, s.x, s.y, s.r * 0.72, teal, a * 0.3);
        // the scanner's cross at its heart, ticks round its edge
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#eafffb';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let q = 0; q < 24; q++) {
          const an = (q / 24) * Math.PI * 2 + s.r * 0.004, r1 = s.r + 5, r2 = s.r + (q % 6 ? 9 : 16);
          ctx.moveTo(s.x + Math.cos(an) * r1, s.y + Math.sin(an) * r1);
          ctx.lineTo(s.x + Math.cos(an) * r2, s.y + Math.sin(an) * r2);
        }
        for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) ctx.moveTo(s.x + ux * 5, s.y + uy * 5), ctx.lineTo(s.x + ux * 13, s.y + uy * 13);
        ctx.stroke();
        // whatever the pulse sweeps over answers with a glint
        for (const f of fish) if (Math.abs(Math.hypot(f.x - s.x, f.y - s.y) - s.r) < 16) drawGlow(ctx, f.x, f.y, f.s * 0.5, '#d8fff4', a * 0.8);
        if (big && Math.hypot(big.x - s.x, big.y - s.y) < s.r + 60) big.seen = 1;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        // the lines inside: one fill with a cached stripe pattern (it used to clip and stroke ~40 lines per pulse)
        stripes ??= ctx.createPattern(stripeTile(teal), 'repeat');
        ctx.globalAlpha = a * 0.5;
        ctx.fillStyle = stripes!;
        ctx.fill();
        ctx.globalAlpha = 1;
        if (s.r > 260) scans.splice(i, 1);
      }
    },
  };
}
