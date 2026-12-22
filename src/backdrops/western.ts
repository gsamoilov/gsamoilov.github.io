/**
 * Western: golden fields at sundown.
 * - a low orange sun, layered mesas, a windmill pump turning slowly, cactus silhouettes, a hawk circling
 * - a wheat field that waves in the wind and parts around the cursor
 * - a fence with bottles on the posts; tumbleweeds roll through now and then
 * - click: a gunshot: a tracer from the six-shooter, a starburst flash with a brief warm light, a kick of the
 *   screen and the gun, a curl of smoke, then a bullet hole with sparks (sky) or a spray of dirt (field). Hit a bottle and it shatters; hit a tumbleweed and it
 *   bursts. A six-shooter in the corner turns one chamber per shot; after six it swings out and reloads.
 *   Six bottles with one cylinder earns the Sharpshooter badge.
 * - Dead Eye (a nod to the classic open-range westerns): hits charge a meter by the six-shooter (it also fills
 *   by itself in 15 s). Full, press E (tap, on a touch screen) and time slows right down and drains the colour to sepia; each click then paints a red X on a spot
 *   (one on the tumbleweed locks on and follows it; up to the rounds left in the cylinder), and when the time runs out or the marks are all placed, they all
 *   fire in one quick volley.
 */
import { badgeEvent, bit, clamp, drawGlow, pageCovers, pick, rand, stepBits, type Bit, type Effect, drawHaze, haze, layer, put, type Layer } from './kit';

/** One twig of a tumbleweed: a bent stick in a unit ball (start, bend, end), with a depth for shading. */
type Twig = { ax: number; ay: number; bx: number; by: number; cx: number; cy: number; z: number };

/** A tumbleweed: a loose ball of a few hundred crooked, branching twigs (denser near the middle). */
function makeTwigs(): Twig[] {
  const out: Twig[] = [];
  const pt = () => {
    // a random point in the ball, a little biased outward so the outline reads as round but scraggly
    const u = Math.pow(Math.random(), 0.45), a = rand(0, Math.PI * 2), z = rand(-1, 1), q = Math.sqrt(1 - z * z);
    return [Math.cos(a) * q * u, Math.sin(a) * q * u, z * u];
  };
  for (let i = 0; i < 90; i++) {
    let [x, y, z] = pt();
    // each stem forks a couple of times
    for (let j = 0, n = 1 + Math.floor(rand(1, 3.5)); j < n; j++) {
      const a = rand(0, Math.PI * 2), len = rand(0.22, 0.5) * (j ? 0.7 : 1);
      const ex = clamp(x + Math.cos(a) * len, -1.05, 1.05), ey = clamp(y + Math.sin(a) * len, -1.05, 1.05);
      const bend = rand(-0.12, 0.12);
      out.push({ ax: x, ay: y, bx: (x + ex) / 2 - Math.sin(a) * bend, by: (y + ey) / 2 + Math.cos(a) * bend, cx: ex, cy: ey, z });
      x = (x + ex) / 2;
      y = (y + ey) / 2;
    }
  }
  return out.sort((p, q) => p.z - q.z);
}

/** old bottle glass: bottle green, cobalt, oxblood, aqua, sun-purpled (no browns or olives: they sink into the wheat) */
const GLASS = ['#1c5a40', '#1d4776', '#6d1a22', '#5f9791', '#4a3162'];

export default function western(colors: string[]): Effect {
  const [gold, orange, rust] = colors;
  let w = 0, h = 0, k = 1;
  let back: Layer | null = null;
  let horizon = 0;
  let wheat: { x: number; y: number; hgt: number; seed: number; bend: number; c: string }[] = [];
  let posts: { x: number; y: number; bottle: { c: string; up: boolean; respawn: number; fall?: number; vy?: number } }[] = [];
  let cacti: { x: number; y: number; s: number }[] = [];
  let motes: { x: number; y: number; s: number }[] = [];
  let bits: Bit[] = [];
  let holes: { x: number; y: number; life: number; r: number; cracks: number[] }[] = [];
  let flashes: { x: number; y: number; life: number; rays: number[]; rot: number }[] = [];
  let tracers: { x0: number; y0: number; x1: number; y1: number; life: number }[] = [];
  let puffs: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  let light = 0; // the shot lighting up the scene for an instant
  let kick = 0; // the gun jumping back
  let weed: { x: number; y: number; vx: number; vy: number; r: number; rot: number; twigs: Twig[]; squash: number } | null = null;
  // a little steam train crossing the far plain now and then
  let train: { x: number; dir: number; smoke: { x: number; y: number; r: number; life: number }[]; puff: number } | null = null;
  let nextTrain = rand(8, 18);
  let fenceAt = { x: 0, y: 0 };
  let nextWeed = rand(4, 9);
  let shake = 0;
  // the six-shooter
  const gun = { loaded: 6, turn: 0, turnTo: 0, reload: -1, hitsThisCylinder: 0, clickT: 0 };
  // a Dead Eye mark; one put on the tumbleweed locks on and rides along with it (lock is that tumbleweed)
  type Mark = { x: number; y: number; lock?: object | null; dx?: number; dy?: number };
  // Dead Eye: meter 0..1; while on, time runs slow and clicks place marks that all fire at the end
  const dead = { meter: 0, on: false, left: 0, marks: [] as Mark[], volley: [] as (Mark & { at: number })[], fade: 0 };
  const DEAD_TIME = 4.5; // real seconds
  let st = 0; // scene time (slows down in Dead Eye)
  let stepAcc = 0;
  let vignette: CanvasGradient | null = null;
  const noKeys = matchMedia('(hover: none)').matches;
  /** E (or a tap on a touch screen) with a full meter: time slows and clicks mark targets */
  const startDeadEye = () => {
    if (dead.on || dead.meter < 1 || gun.reload >= 0 || gun.loaded <= 0) return false;
    dead.on = true;
    dead.left = DEAD_TIME;
    dead.meter = 1;
    dead.marks = [];
    return true;
  };
  const charge = (n: number) => {
    if (!dead.on) dead.meter = Math.min(1, dead.meter + n);
  };

  const field = () => horizon + (h - horizon) * 0.18;

  function placeFence() {
    const n = w < 600 ? 4 : 6;
    const gap = Math.min(70, (w * 0.42) / n) * clamp(k, 0.8, 1.2);
    const old = posts;
    posts = Array.from({ length: n }, (_, i) => ({ x: fenceAt.x + i * gap, y: fenceAt.y + i * 2 * k, bottle: old[i]?.bottle ?? { c: pick(GLASS), up: true, respawn: 0 } }));
  }

  function paintBack() {
    back = layer(w, h, () => {});
    const c = back.getContext('2d')!;
    // sky: dusky brown-violet up top, burning orange at the horizon
    const sky = c.createLinearGradient(0, 0, 0, horizon);
    for (const [q, col] of [[0, '#1c0f1c'], [0.3, '#4a1f28'], [0.58, '#9a3d24'], [0.82, '#dd6f26'], [1, '#ffbe5c']] as [number, string][]) sky.addColorStop(q, col);
    c.fillStyle = sky;
    c.fillRect(0, 0, w, horizon + 2);
    // the sun, half sunk, with a wide glow
    const sx = w * 0.62, sr = Math.min(w, h) * 0.12;
    const g = c.createRadialGradient(sx, horizon, sr * 0.6, sx, horizon, sr * 5);
    g.addColorStop(0, 'rgba(255,200,110,.55)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, horizon);
    c.fillStyle = '#ffd88a';
    c.beginPath();
    c.arc(sx, horizon, sr, Math.PI, 0);
    c.fill();
    // long banks of cloud, burning along their undersides
    for (const [y, H, col, a] of [[0.02, 0.34, '#2a1220', 0.75], [0.2, 0.3, '#6e2822', 0.7], [0.225, 0.29, '#ff8f45', 0.5], [0.5, 0.24, '#7a2c1c', 0.6], [0.52, 0.23, '#ffc36a', 0.6]] as [number, number, string, number][]) drawHaze(c, haze(256, 40, 3, col, 0.4, 0.72), rand(0, w), y * horizon, w * 2.2, H * horizon, a);
    // thin clouds across the sun
    c.fillStyle = 'rgba(120,40,30,.45)';
    for (const [y, x0, len] of [[horizon - sr * 0.55, sx - sr * 1.6, sr * 2.4], [horizon - sr * 0.25, sx - sr * 0.4, sr * 2.2], [horizon * 0.35, w * 0.1, w * 0.3]]) {
      c.beginPath();
      c.ellipse(x0 + len / 2, y, len / 2, 3 * k, 0, 0, Math.PI * 2);
      c.fill();
    }
    // mesas: flat-topped buttes with a cap rock, sheer cliffs and talus slopes flaring out at the foot.
    // The side facing the sun is lit, the far side in shade; faint rock strata run across.
    const sunX = sx;
    const mesa = (x0: number, wd: number, ht: number, lit: string, mid: string, shade: string, cap: string) => {
      const L = x0 * w, R = (x0 + wd) * w, W = R - L, top = horizon - ht;
      const path = new Path2D();
      path.moveTo(L - W * 0.08, horizon + 1);
      path.quadraticCurveTo(L + W * 0.06, horizon - ht * 0.18, L + W * 0.1, horizon - ht * 0.42); // talus
      path.lineTo(L + W * 0.13, top + ht * 0.08); // cliff
      path.lineTo(L + W * 0.15, top);
      // the top: mostly flat, with a step or two worn into it
      path.lineTo(L + W * 0.42, top);
      path.lineTo(L + W * 0.44, top + ht * 0.04);
      path.lineTo(L + W * 0.6, top + ht * 0.04);
      path.lineTo(L + W * 0.62, top);
      path.lineTo(L + W * 0.85, top);
      path.lineTo(L + W * 0.87, top + ht * 0.08);
      path.lineTo(L + W * 0.9, horizon - ht * 0.42);
      path.quadraticCurveTo(L + W * 0.94, horizon - ht * 0.18, R + W * 0.08, horizon + 1);
      path.closePath();
      const sunLeft = sunX < (L + R) / 2;
      const gr = c.createLinearGradient(L, 0, R, 0);
      gr.addColorStop(0, sunLeft ? lit : shade);
      gr.addColorStop(0.5, mid);
      gr.addColorStop(1, sunLeft ? shade : lit);
      c.fillStyle = gr;
      c.fill(path);
      c.save();
      c.clip(path);
      // strata
      c.strokeStyle = 'rgba(40,12,6,.16)';
      c.lineWidth = Math.max(1, ht * 0.025);
      for (let i = 1; i < 6; i++) {
        const y = top + ht * (0.1 + i * 0.12) + Math.sin(i * 3.7) * 2;
        c.beginPath();
        c.moveTo(L - W * 0.1, y);
        c.lineTo(R + W * 0.1, y + Math.sin(i) * 2);
        c.stroke();
      }
      // flutes and cracks down the cliffs, gullies fanning out over the talus
      for (let i = 0; i < Math.max(8, W / 5); i++) {
        const u = rand(0.1, 0.9), x = L + W * u, y0 = top + ht * rand(0.02, 0.2), y1 = horizon - ht * rand(0.36, 0.6);
        c.strokeStyle = i % 3 ? `rgba(38,12,8,${rand(0.12, 0.34)})` : `rgba(255,186,120,${rand(0.08, 0.2)})`;
        c.lineWidth = rand(0.8, 2.4) * k;
        c.beginPath();
        c.moveTo(x, y0);
        c.lineTo(x + rand(-1.5, 1.5) * k, y1);
        c.stroke();
        c.beginPath();
        c.moveTo(x, y1 + ht * 0.08);
        c.lineTo(x + (u - 0.5) * W * 0.3, horizon);
        c.stroke();
      }
      // the cap rock: a darker band along the top
      c.fillStyle = cap;
      c.fillRect(L, top, W, Math.max(2, ht * 0.07));
      // a bright rim down the sunward cliff
      c.fillStyle = 'rgba(255,190,110,.28)';
      if (sunLeft) c.fillRect(L + W * 0.1, top, Math.max(1.5, W * 0.025), ht * 0.6);
      else c.fillRect(L + W * 0.875, top, -Math.max(1.5, W * 0.025), ht * 0.6);
      // talus is lighter, rubbly
      c.fillStyle = 'rgba(255,170,110,.08)';
      c.fillRect(L - W * 0.1, horizon - ht * 0.3, W * 1.2, ht * 0.3);
      c.restore();
    };
    // the far layer, hazy in the sunset
    mesa(0.0, 0.17, 70 * k, '#b85e36', '#a5532f', '#94492b', '#8a4228');
    mesa(0.22, 0.09, 112 * k, '#b85e36', '#a5532f', '#94492b', '#8a4228');
    mesa(0.76, 0.21, 62 * k, '#b85e36', '#a5532f', '#94492b', '#8a4228');
    // a haze line over the far layer
    const hz = c.createLinearGradient(0, horizon - 60 * k, 0, horizon);
    hz.addColorStop(0, 'rgba(242,160,60,0)');
    hz.addColorStop(1, 'rgba(255,176,80,.6)');
    c.fillStyle = hz;
    c.fillRect(0, horizon - 60 * k, w, 60 * k);
    // the near layer, darker
    mesa(0.07, 0.11, 42 * k, '#7a3a20', '#5e2716', '#4a1e10', '#3e180c');
    mesa(0.39, 0.065, 150 * k, '#7a3a20', '#5e2716', '#4a1e10', '#3e180c');
    mesa(0.465, 0.035, 96 * k, '#7a3a20', '#5e2716', '#4a1e10', '#3e180c');
    mesa(0.85, 0.13, 86 * k, '#7a3a20', '#5e2716', '#4a1e10', '#3e180c');
    // a lone hoodoo spire
    c.fillStyle = '#4a1e10';
    c.beginPath();
    c.moveTo(w * 0.7 - 6 * k, horizon + 1);
    c.lineTo(w * 0.7 - 3 * k, horizon - 46 * k);
    c.lineTo(w * 0.7 - 6 * k, horizon - 50 * k);
    c.lineTo(w * 0.7 + 6 * k, horizon - 52 * k);
    c.lineTo(w * 0.7 + 3 * k, horizon - 46 * k);
    c.lineTo(w * 0.7 + 7 * k, horizon + 1);
    c.fill();
    // the field: golden, darker toward the viewer
    const f = c.createLinearGradient(0, horizon, 0, h);
    for (const [q, col] of [[0, '#f0b252'], [0.12, '#d18f38'], [0.45, '#96591f'], [1, '#3a1c0d']] as [number, string][]) f.addColorStop(q, col);
    c.fillStyle = f;
    c.fillRect(0, horizon, w, h - horizon);
    // a dirt road winding off to the horizon
    c.fillStyle = 'rgba(90,45,20,.55)';
    c.beginPath();
    c.moveTo(w * 0.62, horizon);
    c.quadraticCurveTo(w * 0.55, horizon + (h - horizon) * 0.4, w * 0.3, h);
    c.lineTo(w * 0.52, h);
    c.quadraticCurveTo(w * 0.6, horizon + (h - horizon) * 0.4, w * 0.635, horizon);
    c.fill();
    // wagon ruts along it
    c.strokeStyle = 'rgba(60,28,12,.45)';
    c.lineWidth = 1.5;
    for (const f of [0.3, 0.7]) {
      c.beginPath();
      c.moveTo(w * (0.62 + 0.015 * f), horizon);
      c.quadraticCurveTo(w * (0.55 + 0.05 * f), horizon + (h - horizon) * 0.4, w * (0.3 + 0.22 * f), h);
      c.stroke();
    }
    // wheat over the whole field, growing taller towards us, lit from behind; not on the road
    const D = h - horizon, road = (y: number) => {
      const u = (y - horizon) / D; // roughly where the road's curve runs at this depth
      return [w * (0.62 - 0.14 * u - 0.18 * u * u), w * (0.635 - 0.07 * u - 0.045 * u * u)];
    };
    for (let i = 0; i < w * 6; i++) {
      const v = (i / (w * 6)) ** 1.5, y = horizon + 2 + v * D * 1.06, x = rand(0, w), [r0, r1] = road(y);
      if (x > r0 - 3 && x < r1 + 3) continue;
      const l = (3 + v * 44) * k * rand(0.7, 1.2), lean = rand(-0.12, 0.3) * l, glowing = Math.exp(-(((x - w * 0.62) / (w * 0.3)) ** 2));
      c.strokeStyle = Math.random() < 0.3 + glowing * 0.35 ? `rgba(255,214,128,${0.5 - v * 0.2})` : `rgba(${98 - v * 50},${52 - v * 28},18,.5)`;
      c.lineWidth = 0.8 + v * 1.1;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x, y - l * 0.6, x + lean, y - l);
      c.stroke();
      if (v > 0.15) {
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.ellipse(x + lean, y - l, 0.9 + v * 1.5, 2 + v * 5, lean / l, 0, Math.PI * 2);
        c.fill();
      }
    }
    // the low sun raking across it
    const rake = c.createRadialGradient(sx, horizon, 0, sx, horizon, w * 0.45);
    rake.addColorStop(0, 'rgba(255,200,110,.4)');
    rake.addColorStop(1, 'rgba(255,160,70,0)');
    c.save();
    c.beginPath();
    c.rect(0, horizon, w, D);
    c.clip();
    c.translate(0, horizon * 0.65);
    c.scale(1, 0.35);
    c.fillStyle = rake;
    c.fillRect(0, 0, w, h * 3);
    c.restore();
  }

  /** The long shadow of something standing at (x, y), thrown towards us, away from the setting sun. */
  const shadow = (c: CanvasRenderingContext2D, x: number, y: number, wide: number, len: number) => {
    const dx = ((x - w * 0.62) / w) * len * 2.2;
    c.fillStyle = 'rgba(40,16,8,.34)';
    c.beginPath();
    c.moveTo(x - wide / 2, y);
    c.lineTo(x + wide / 2, y);
    c.lineTo(x + dx + wide * 0.8, y + len);
    c.lineTo(x + dx - wide * 0.8, y + len);
    c.fill();
  };

  const drawCactus = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    c.fillStyle = '#2a140a';
    const arm = (dx: number, up: number) => {
      c.beginPath();
      c.roundRect(x + dx * s, y - up * s, 6 * s, up * s * 0.55, 3 * s);
      c.fill();
      c.beginPath();
      c.roundRect(x + Math.min(0, dx) * s + (dx < 0 ? 0 : 4 * s), y - up * s * 0.5, Math.abs(dx) * s, 6 * s, 3 * s);
      c.fill();
    };
    c.beginPath();
    c.roundRect(x - 4 * s, y - 46 * s, 8 * s, 46 * s, 4 * s);
    c.fill();
    arm(-14, 34);
    arm(10, 28);
  };

  const drawWindmill = (c: CanvasRenderingContext2D, x: number, base: number, s: number, t: number) => {
    const top = base - 120 * s;
    c.strokeStyle = '#2a140a';
    c.lineWidth = 2.2 * s;
    c.beginPath();
    c.moveTo(x - 16 * s, base);
    c.lineTo(x - 3 * s, top);
    c.moveTo(x + 16 * s, base);
    c.lineTo(x + 3 * s, top);
    for (let i = 1; i < 5; i++) {
      const y = base - (i * 120 * s) / 5, half = 16 * s - (13 * s * i) / 5;
      c.moveTo(x - half, y);
      c.lineTo(x + half, y);
    }
    c.stroke();
    // tail vane
    c.fillStyle = '#2a140a';
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x + 34 * s, top - 4 * s);
    c.lineTo(x + 34 * s, top + 8 * s);
    c.closePath();
    c.fill();
    // turning blades
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = t * 0.9 + (i / n) * Math.PI * 2;
      c.save();
      c.translate(x - 2 * s, top);
      c.rotate(a);
      c.beginPath();
      c.moveTo(3 * s, -1.5 * s);
      c.lineTo(26 * s, -4 * s);
      c.lineTo(26 * s, 4 * s);
      c.lineTo(3 * s, 1.5 * s);
      c.closePath();
      c.fill();
      c.restore();
    }
  };

  // each colour of bottle is painted once, and each has its own shape. Lit from behind by the low sun, as glass is:
  // nearly black at the edges where it's thick, glowing through the middle, a hard glint down the sun's side
  const bottles = new Map<string, Layer>();
  const drawBottle = (c: CanvasRenderingContext2D, x: number, y: number, col: string, s: number) => {
    let img = bottles.get(col);
    if (!img) {
      const kind = GLASS.indexOf(col) % 3; // whiskey, wine, a squat rum bottle
      const [R, sh, neck, H, nr] = [[4.7, 17, 22, 32, 1.55], [4, 18, 25, 34, 1.35], [5.6, 12, 18, 27, 1.6]][kind];
      img = layer(18, 40, (g) => {
        g.translate(9, 38);
        const shape = () => {
          g.beginPath();
          g.moveTo(-R + 0.8, 0);
          g.quadraticCurveTo(-R, 0, -R, -1);
          g.lineTo(-R, -sh);
          g.bezierCurveTo(-R, -sh - 3.4, -nr, -neck + 2.6, -nr, -neck);
          g.lineTo(-nr * 0.92, -H);
          g.lineTo(nr * 0.92, -H);
          g.lineTo(nr, -neck);
          g.bezierCurveTo(nr, -neck + 2.6, R, -sh - 3.4, R, -sh);
          g.lineTo(R, -1);
          g.quadraticCurveTo(R, 0, R - 0.8, 0);
          g.closePath();
        };
        shape();
        g.save();
        g.clip();
        g.fillStyle = col;
        g.fillRect(-9, -40, 18, 40);
        // sunlight coming through the middle, warmest low down
        const thru = g.createRadialGradient(0.8, -sh * 0.55, 0, 0.8, -sh * 0.55, sh * 0.85);
        thru.addColorStop(0, 'rgba(255,214,140,.5)');
        thru.addColorStop(0.6, 'rgba(255,190,110,.2)');
        thru.addColorStop(1, 'rgba(255,190,110,0)');
        g.fillStyle = thru;
        g.fillRect(-9, -40, 18, 40);
        // what's left in it
        const fill = sh * (0.35 + kind * 0.16);
        g.fillStyle = 'rgba(24,8,4,.42)';
        g.fillRect(-9, -fill, 18, fill);
        g.fillStyle = 'rgba(255,225,170,.35)';
        g.fillRect(-9, -fill - 0.25, 18, 0.35);
        // thick glass at the edges (following the neck in), and in the foot
        shape();
        g.strokeStyle = 'rgba(12,5,6,.5)';
        g.lineWidth = 2.6;
        g.stroke();
        g.strokeStyle = 'rgba(12,5,6,.55)';
        g.lineWidth = 1.1;
        g.stroke();
        g.fillStyle = 'rgba(12,5,6,.5)';
        g.beginPath(), g.ellipse(0, 0, R, 1.5, 0, 0, Math.PI * 2), g.fill();
        // a paper label, sun-bleached and peeling, only on two of them
        if (kind < 2) {
          const ly = -sh * 0.78, lh = sh * 0.42, pg = g.createLinearGradient(-R, 0, R, 0);
          pg.addColorStop(0, '#3d2a1c');
          pg.addColorStop(0.35, '#94795a');
          pg.addColorStop(0.8, '#cdb088');
          pg.addColorStop(1, '#7d6044');
          g.fillStyle = pg;
          g.beginPath();
          g.moveTo(-R, ly), g.lineTo(R - 0.5, ly + 0.2), g.lineTo(R - 0.4, ly + lh - 0.9), g.lineTo(R - 1.6, ly + lh), g.lineTo(-R, ly + lh - 0.2);
          g.fill();
          g.fillStyle = 'rgba(50,26,14,.55)';
          g.fillRect(-R * 0.5, ly + lh * 0.24, R * 1.05, 0.7);
          for (let i = 0; i < 3; i++) g.fillRect(-R * 0.36, ly + lh * (0.46 + i * 0.15), R * (0.78 - i * 0.14), 0.25);
        }
        // the sun's side: one hard glint down the body, a finer one on the neck; cool sky on the other
        g.lineCap = 'round';
        g.strokeStyle = 'rgba(255,236,196,.95)';
        g.lineWidth = 0.5;
        g.beginPath(), g.moveTo(R - 0.75, -1.8), g.lineTo(R - 0.75, -sh + 0.4), g.quadraticCurveTo(R - 0.9, -sh - 2, R - 2.2, -sh - 3), g.stroke();
        g.lineWidth = 0.35;
        g.beginPath(), g.moveTo(nr - 0.45, -neck - 0.8), g.lineTo(nr - 0.5, -H + 1.8), g.stroke();
        g.strokeStyle = 'rgba(220,170,190,.35)';
        g.lineWidth = 0.6;
        g.beginPath(), g.moveTo(-R + 1.3, -3), g.lineTo(-R + 1.3, -sh), g.stroke();
        g.restore();
        // the lip, and a cork pushed back in
        const lip = g.createLinearGradient(-nr - 0.5, 0, nr + 0.5, 0);
        lip.addColorStop(0, '#0e0708');
        lip.addColorStop(0.6, col);
        lip.addColorStop(1, '#ffdca0');
        g.fillStyle = lip;
        g.beginPath(), g.roundRect(-nr - 0.45, -H - 0.2, nr * 2 + 0.9, 1.7, 0.5), g.fill();
        const cork = g.createLinearGradient(-nr, 0, nr, 0);
        cork.addColorStop(0, '#33200f');
        cork.addColorStop(1, '#b98a58');
        g.fillStyle = cork;
        g.beginPath(), g.roundRect(-nr * 0.72, -H - 1.7, nr * 1.44, 1.7, 0.3), g.fill();
      }, 5);
      bottles.set(col, img);
    }
    // where it stands on the post
    c.fillStyle = 'rgba(20,8,4,.5)';
    c.beginPath(), c.ellipse(x - 1.5 * s, y, 6 * s, 1.1 * s, 0, 0, Math.PI * 2), c.fill();
    c.drawImage(img, x - 9 * s, y - 38 * s, 18 * s, 40 * s);
  };

  /** The hawk: broad wings with splayed fingertips, gliding, a few slow beats now and then. face: which way it's circling. */
  const drawHawk = (c: CanvasRenderingContext2D, x: number, y: number, face: number, t: number) => {
    const beat = Math.max(0, Math.sin(t * 0.7)) ** 3 * Math.sin(t * 9), up = 5 + beat * 7;
    c.save();
    c.translate(x, y);
    c.scale(k * 0.95 * (face < 0 ? -1 : 1), k * 0.95);
    c.rotate(-0.12 + Math.abs(face) * 0.1);
    c.fillStyle = '#2a120c';
    for (const [d, reach] of [[-1, 1], [1, 0.82]]) {
      c.beginPath();
      c.moveTo(3 * d + 2, -1.5);
      c.quadraticCurveTo(10 * d, -up - 3, 21 * d * reach, -up);
      // four primaries at the tip
      for (let q = 0; q < 4; q++) {
        c.lineTo((26 - q * 1.6) * d * reach - 2, -up - 1.5 + q * 2.5);
        c.lineTo((20 - q * 2) * d * reach - 2, -up + 1.8 + q * 1.5);
      }
      c.quadraticCurveTo(7 * d, -1, 2 * d - 3, 3);
      c.fill();
    }
    c.beginPath();
    c.ellipse(1, 0.4, 7, 2.2, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath(); // tail fan, head and beak
    c.moveTo(-4, 0); c.lineTo(-13, -2.4); c.lineTo(-12.4, 3.6); c.closePath();
    c.moveTo(6, -1.6); c.lineTo(11, -0.8); c.lineTo(9.6, 1); c.lineTo(6, 2);
    c.fill();
    c.fillStyle = 'rgba(255,190,120,.55)'; // sun on its breast
    c.fillRect(-2, 1.4, 7, 0.9);
    c.restore();
  };

  const drawWeed = (c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number, twigs: Twig[], squash: number) => {
    // its shadow on the ground (further away while it's up in a bounce)
    const ground = field() + 40 * k;
    const lift = clamp((ground - (y + r)) / (r * 3), 0, 1);
    c.fillStyle = `rgba(40,18,6,${0.28 * (1 - lift * 0.7)})`;
    c.beginPath();
    c.ellipse(x, ground, r * (1 - lift * 0.3), r * 0.18, 0, 0, Math.PI * 2);
    c.fill();
    c.save();
    c.translate(x, y + r * squash * 0.5);
    c.scale(1 + squash * 0.5, 1 - squash);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    c.lineCap = 'round';
    // back twigs first, dark and thin; the front ones sunlit
    const shades = ['#2e1606', '#4e2a10', '#74461c', '#c08f52'];
    for (let band = 0; band < shades.length; band++) {
      c.strokeStyle = shades[band];
      c.lineWidth = Math.max(0.9, r * (0.04 + band * 0.012));
      c.beginPath();
      for (const t of twigs) {
        if (Math.min(3, Math.floor(((t.z + 1) / 2) * 4)) !== band) continue;
        c.moveTo((t.ax * cos - t.ay * sin) * r, (t.ax * sin + t.ay * cos) * r);
        c.quadraticCurveTo((t.bx * cos - t.by * sin) * r, (t.bx * sin + t.by * cos) * r, (t.cx * cos - t.cy * sin) * r, (t.cx * sin + t.cy * cos) * r);
      }
      c.stroke();
    }
    c.lineCap = 'butt';
    c.restore();
  };

  // the train, painted once (facing right): an old 4-4-0 with its tender and four lit coaches
  const TW = 236, TH = 34;
  let trainImg: Layer | null = null;
  const paintTrain = () => layer(TW, TH, (g) => {
    const y = 28, dark = '#2a120c', mid = '#4a2214';
    const wheel = (x: number, r: number) => {
      g.fillStyle = '#1a0a06';
      g.beginPath();
      g.arc(x, y + 3 - r, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#a0522a';
      g.lineWidth = 0.8;
      g.beginPath();
      g.arc(x, y + 3 - r, r * 0.68, 0, Math.PI * 2);
      g.stroke();
    };
    for (let i = 0; i < 4; i++) {
      const x = 2 + i * 41;
      g.fillStyle = mid;
      g.fillRect(x, y - 16, 38, 15);
      g.fillStyle = dark;
      g.fillRect(x - 1, y - 18, 40, 2.6);
      g.fillRect(x + 6, y - 20, 26, 2.4); // the raised roof
      g.fillRect(x, y - 5, 38, 4);
      g.fillStyle = '#ffd98a';
      for (let k = 0; k < 5; k++) g.fillRect(x + 4 + k * 6.6, y - 13, 3.8, 5);
      g.fillStyle = 'rgba(255,190,110,.55)'; // the sun along the roof
      g.fillRect(x - 1, y - 18.4, 40, 0.7);
      for (const q of [7, 12, 27, 32]) wheel(x + q, 3);
      g.fillStyle = dark;
      g.fillRect(x + 38, y - 3, 4, 1.4);
    }
    // tender, heaped with wood
    g.fillStyle = dark;
    g.fillRect(166, y - 10, 21, 9);
    g.fillStyle = '#7a4522';
    for (let k = 0; k < 6; k++) g.fillRect(168 + k * 3, y - 12 - (k % 2), 2.6, 3);
    wheel(171, 3), wheel(182, 3);
    g.fillStyle = dark;
    g.fillRect(187, y - 3, 4, 1.4);
    // cab
    g.fillStyle = mid;
    g.fillRect(190, y - 17, 11, 16);
    g.fillStyle = dark;
    g.fillRect(188, y - 19, 15, 2.4);
    g.fillStyle = '#ffb45a';
    g.fillRect(193, y - 14, 5, 5);
    // boiler: round, banded, the sun along its top
    const b = g.createLinearGradient(0, y - 13, 0, y - 3);
    b.addColorStop(0, '#d08048');
    b.addColorStop(0.25, '#5a2a18');
    b.addColorStop(1, '#1e0c08');
    g.fillStyle = b;
    g.fillRect(201, y - 13, 24, 10);
    g.beginPath();
    g.ellipse(225, y - 8, 2, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#e0a03c';
    for (const x of [205, 213, 221]) g.fillRect(x, y - 13, 0.9, 10);
    g.fillStyle = dark;
    g.beginPath(); // the balloon stack, a steam dome, a bell
    g.moveTo(218, y - 13); g.lineTo(217, y - 20); g.lineTo(214.5, y - 25); g.lineTo(224.5, y - 25); g.lineTo(222, y - 20); g.lineTo(221, y - 13);
    g.fill();
    g.beginPath();
    g.arc(209, y - 13, 2.8, Math.PI, 0);
    g.fill();
    g.fillRect(200, y - 3, 27, 2.4);
    g.beginPath(); // cowcatcher
    g.moveTo(226, y - 3); g.lineTo(235, y + 3); g.lineTo(226, y + 3);
    g.fill();
    g.fillStyle = '#fff0b8'; // headlamp
    g.fillRect(225, y - 16, 3.4, 3.4);
    wheel(196, 5), wheel(208, 5), wheel(217, 2.8), wheel(224, 2.8);
  }, 3);
  const drawTrain = (c: CanvasRenderingContext2D, t: number) => {
    if (!train) return;
    const s = 0.62 * k, y = horizon + 4 * k, d = train.dir;
    trainImg ??= paintTrain();
    // smoke first, lit gold underneath by the sun, thinning as it's left behind
    for (const p of train.smoke) {
      const l = Math.max(0, p.life);
      drawGlow(c, p.x, p.y, p.r * 0.42, '#6e4a44', l * 0.55);
      drawGlow(c, p.x + d * p.r * 0.2, p.y - p.r * 0.25, p.r * 0.3, '#f6c896', l * 0.6);
    }
    c.globalAlpha = 1;
    c.save();
    c.translate(train.x, y);
    c.scale(d * s, s);
    c.drawImage(trainImg, -TW + 10, -TH + 3, TW, TH);
    // the coupling rod going round
    c.strokeStyle = '#d9a066';
    c.lineWidth = 1.3;
    const a = (train.x / 5 / s) * d;
    c.beginPath();
    c.moveTo(196 - TW + 10 + Math.cos(a) * 3, -5 + Math.sin(a) * 3 + 0);
    c.lineTo(208 - TW + 10 + Math.cos(a) * 3, -5 + Math.sin(a) * 3 + 0);
    c.stroke();
    c.restore();
    drawGlow(c, train.x + d * 2 * s, y - 16 * s, 2.6 * k, '#ffe9a8', 0.75 + Math.sin(t * 9) * 0.05);
    c.globalAlpha = 1;
  };

  const drawGun = (c: CanvasRenderingContext2D, t: number) => {
    // the revolver's cylinder seen end-on, bottom-right
    const R = 30 * clamp(k, 0.8, 1.2);
    let cx = w - R - 28, cy = h - R - 28;
    let spin = 0;
    let swing = 0;
    if (gun.reload >= 0) {
      const p = gun.reload;
      swing = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
      spin = p * Math.PI * 4;
    }
    cx -= swing * 26 - kick * 6;
    cy -= swing * 8 + kick * 10;
    c.save();
    c.translate(cx, cy);
    c.rotate(gun.turn + spin - kick * 0.25);
    c.fillStyle = '#3a3a3e';
    c.strokeStyle = '#8f8a80';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // flutes between the chambers
    c.fillStyle = '#26262a';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      c.beginPath();
      c.ellipse(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92, R * 0.16, R * 0.08, a, 0, Math.PI * 2);
      c.fill();
    }
    // chambers: a brass round in each loaded one (the top one fires next)
    const loadedNow = gun.reload >= 0 ? Math.min(6, Math.floor(clamp((gun.reload - 0.2) / 0.6, 0, 1) * 6.999)) : gun.loaded;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * R * 0.55, y = Math.sin(a) * R * 0.55;
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(x, y, R * 0.2, 0, Math.PI * 2);
      c.fill();
      if (i < loadedNow) {
        c.fillStyle = '#d9a441';
        c.beginPath();
        c.arc(x, y, R * 0.16, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#f6d27a';
        c.beginPath();
        c.arc(x - R * 0.04, y - R * 0.04, R * 0.06, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = '#8f8a80';
    c.beginPath();
    c.arc(0, 0, R * 0.12, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.font = `600 ${Math.round(11 * clamp(k, 0.9, 1.2))}px ui-monospace, Menlo, monospace`;
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,230,190,.75)';
    const label = gun.reload >= 0 ? 'reloading…' : gun.clickT > t ? '*click*' : `${gun.loaded}/6`;
    c.fillText(label, w - 22, h - R * 2 - 38);
  };

  // a little puff of dust and a wood chip where a falling bottle lands on its post
  const puff = (x: number, y: number) => {
    for (let i = 0; i < 5; i++) bits.push(bit({ x: x + rand(-6, 6), y, vx: rand(-0.8, 0.8), vy: rand(-0.8, -0.2), decay: rand(0.03, 0.05), r: rand(2, 4), c: 'rgba(200,150,90,.4)', kind: 3 }));
  };
  const shatter = (x: number, y: number, col: string) => {
    for (let i = 0; i < 22; i++) {
      bits.push(bit({ x, y: y + rand(-12, 12), vx: rand(-4, 4), vy: rand(-6, -1), decay: rand(0.012, 0.025), r: rand(1.5, 3.8), c: Math.random() < 0.25 ? '#fff' : col, rot: rand(0, 6), vr: rand(-0.3, 0.3), kind: 1 }));
    }
    // what was in it, and a sparkle of fine glass
    for (let i = 0; i < 14; i++) bits.push(bit({ x, y, vx: rand(-2.2, 2.2), vy: rand(-5, -1), decay: rand(0.02, 0.035), r: rand(0.8, 1.6), c: '#ffd9a0', kind: 5 }));
    for (let i = 0; i < 8; i++) bits.push(bit({ x, y, vx: rand(-3, 3), vy: rand(-4, 0), decay: rand(0.02, 0.04), r: 1.1, c: '#fff6dc', rot: rand(0, 6), kind: 6 }));
  };

  function shoot(x: number, y: number) {
    if (gun.reload >= 0) return;
    if (gun.loaded <= 0) {
      gun.clickT = st + 0.4;
      return;
    }
    gun.loaded--;
    gun.turnTo += Math.PI / 3;
    shake = 1;
    kick = 1;
    light = 1;
    flashes.push({ x, y, life: 1, rays: Array.from({ length: 8 }, () => rand(0.55, 1)), rot: rand(0, Math.PI) });
    // the bullet's path, from the six-shooter in the corner
    const R = 30 * clamp(k, 0.8, 1.2);
    tracers.push({ x0: w - R - 28, y0: h - R * 2 - 30, x1: x, y1: y, life: 1 });
    // a curl of gun smoke where it lands
    for (let i = 0; i < 6; i++) puffs.push({ x: x + rand(-5, 5), y: y + rand(-5, 5), vx: rand(-0.3, 0.3), vy: rand(-0.6, -0.2), r: rand(6, 11), life: 1 });
    let hit = false;
    // bottles
    for (const p of posts) {
      const s = k * 1.25;
      if (p.bottle.up && Math.abs(x - p.x) < 10 * s && y > p.y - 34 * s && y < p.y + 2) {
        p.bottle.up = false;
        p.bottle.respawn = 4;
        shatter(p.x, p.y - 12 * s, p.bottle.c);
        hit = true;
        gun.hitsThisCylinder++;
        charge(0.5); // two bottles fill it
        break;
      }
    }
    // tumbleweed
    if (!hit && weed && Math.hypot(x - weed.x, y - (weed.y - weed.r)) < weed.r * 1.3) {
      for (let i = 0; i < 45; i++) bits.push(bit({ x: weed.x + rand(-weed.r, weed.r) * 0.6, y: weed.y - weed.r + rand(-weed.r, weed.r) * 0.6, vx: rand(-4, 4), vy: rand(-5, 1), decay: rand(0.01, 0.02), r: rand(3, 8) * k, c: pick(['#6e4420', '#93642f', '#b98a4a']), vr: rand(-0.3, 0.3), kind: 2 }));
      weed = null;
      nextWeed = rand(3, 7);
      hit = true;
      charge(1); // a tumbleweed fills it outright
    }
    if (!hit) {
      charge(0.08); // even a miss builds it a little
      if (y > horizon) {
        // dust puff in the field, and clods of dirt thrown up
        for (let i = 0; i < 12; i++) bits.push(bit({ x, y, vx: rand(-1.5, 1.5), vy: rand(-2.5, -0.3), decay: rand(0.015, 0.03), r: rand(3, 8), c: 'rgba(190,140,80,.5)', kind: 3 }));
        for (let i = 0; i < 8; i++) bits.push(bit({ x, y, vx: rand(-2.2, 2.2), vy: rand(-5.5, -2.5), decay: rand(0.02, 0.035), r: rand(1.2, 2.4), c: pick(['#5a3418', '#7a4a22', '#3e220e']), vr: rand(-0.3, 0.3), kind: 1 }));
      } else {
        holes.push({ x, y, life: 1, r: rand(2.6, 3.6), cracks: Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2 + rand(-0.35, 0.35)) });
        if (holes.length > 12) holes.shift();
        // ricochet sparks
        for (let i = 0; i < 7; i++) {
          const a = rand(0, Math.PI * 2), v = rand(2, 5);
          bits.push(bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, decay: rand(0.05, 0.09), r: 1, c: pick(['#fff2c0', '#ffc14a', '#ff9a3a']), kind: 5 }));
        }
      }
    }
    if (gun.loaded === 0) {
      if (gun.hitsThisCylinder >= 6) badgeEvent('sharpshooter');
      setTimeout(() => (gun.reload = 0), 260);
    }
  }

  return {
    dev: { Train: () => (nextTrain = 0), Tumbleweed: () => (nextWeed = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      k = clamp(h / 800, 0.7, 1.4);
      vignette = null;
      horizon = h * 0.6;
      paintBack();
      const fy = field();
      wheat = Array.from({ length: Math.round(w / 3.5) }, () => {
        const y = rand(h - 40 * k, h + 6);
        return { x: rand(-10, w + 10), y, hgt: rand(28, 70) * k, seed: rand(0, 10), bend: 0, c: pick(['#e8b04a', '#d99a3a', '#f2c66a', '#c8862e']) };
      }).sort((a, b) => a.y - b.y);
      // fence posts with bottles, along the field on the left
      fenceAt = { x: w < 600 ? w * 0.06 : w * 0.05, y: fy + 30 * k };
      placeFence();
      // once the page has laid out, move the fence to where the page doesn't cover the bottles
      setTimeout(() => {
        const n = posts.length, gap = n > 1 ? posts[1].x - posts[0].x : 0;
        const spots: { x: number; y: number }[] = [];
        for (let y = fy + 20 * k; y < h - 70 * k; y += 16 * k)
          for (let x = 30; x + (n - 1) * gap < w - 30; x += 20) spots.push({ x, y });
        const free = spots.filter((p) => Array.from({ length: n }, (_, i) => i).every((i) => !pageCovers(p.x + i * gap, p.y - 20 * k, w, h, 14) && !pageCovers(p.x + i * gap, p.y + 10 * k, w, h, 4)));
        // the nearest open spot to the usual one (left of the field)
        free.sort((a, b) => Math.hypot(a.x - fenceAt.x, (a.y - fenceAt.y) * 2) - Math.hypot(b.x - fenceAt.x, (b.y - fenceAt.y) * 2));
        if (free[0]) {
          fenceAt = free[0];
          placeFence();
        }
      }, 1500);
      cacti = [{ x: w * 0.9, y: fy + 20 * k, s: 1.1 * k }, { x: w * 0.78, y: horizon + 14 * k, s: 0.55 * k }, { x: w * 0.34, y: horizon + 10 * k, s: 0.45 * k }];
      motes = Array.from({ length: 40 }, () => ({ x: rand(0, w), y: rand(horizon * 0.5, h), s: rand(0, 10) }));
    },
    click(x, y) {
      // in Dead Eye, clicks mark targets
      if (dead.on) {
        if (dead.marks.length < gun.loaded) {
          const onWeed = weed && Math.hypot(x - weed.x, y - (weed.y - weed.r)) < weed.r * 1.5;
          // on the tumbleweed: snap to its middle and follow it
          dead.marks.push(onWeed && weed ? { x: weed.x, y: weed.y - weed.r, lock: weed, dx: 0, dy: -weed.r } : { x, y });
        }
        if (dead.marks.length >= gun.loaded) dead.left = Math.min(dead.left, 0.25);
        return;
      }
      // no keyboard on a touch screen: there, a tap with a full meter starts it
      if (noKeys && startDeadEye()) return;
      shoot(x, y);
    },
    key(k) {
      if (k === 'e') startDeadEye();
    },
    frame({ ctx, t: realT, dt: realDt, mouse: m, home }) {
      // Dead Eye slows the world; the HUD and the volley run in real time
      const slow = dead.on ? 0.25 : 1;
      const dt = realDt * slow;
      st += dt;
      const t = st;
      stepAcc += slow;
      const stepNow = stepAcc >= 1;
      if (stepNow) stepAcc -= 1;
      void realT;
      ctx.save();
      if (shake > 0) {

        // one sharp jolt that settles (a recoil, not a rattle)
        const s = Math.sin((1 - shake) * Math.PI * 3) * shake * shake;
        ctx.translate(0, Math.round(-s * 4)); // whole pixels: a fraction re-filters the whole backdrop
        shake = Math.max(0, shake - dt * 5);
      }
      put(ctx, back);
      // the hawk, circling high up
      const hx = w * 0.3 + Math.cos(t * 0.25) * w * 0.12, hy = h * 0.18 + Math.sin(t * 0.25) * h * 0.04;
      drawHawk(ctx, hx, hy, -Math.sin(t * 0.25), t);
      // bullet holes in the sky (they fade)
      for (const o of holes) {
        o.life -= dt / 5;
        ctx.globalAlpha = clamp(o.life, 0, 1);
        // a scorched ring, the hole, and a few cracks of different lengths
        ctx.fillStyle = 'rgba(40,14,6,.45)';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,170,.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [i, a] of o.cracks.entries()) {
          const len = o.r * (2.4 + ((i * 7) % 4) * 0.6);
          ctx.moveTo(o.x + Math.cos(a) * o.r * 1.2, o.y + Math.sin(a) * o.r * 1.2);
          ctx.lineTo(o.x + Math.cos(a + 0.12) * len * 0.6, o.y + Math.sin(a + 0.12) * len * 0.6);
          ctx.lineTo(o.x + Math.cos(a) * len, o.y + Math.sin(a) * len);
        }
        ctx.stroke();
        ctx.fillStyle = '#120603';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,140,.45)';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 0.8, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      holes = holes.filter((o) => o.life > 0);
      // scenery on the field
      nextTrain -= dt;
      if (!train && nextTrain <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        train = { x: dir > 0 ? -60 * k : w + 60 * k, dir, smoke: [], puff: 0 };
      }
      if (train) {
        train.x += train.dir * 26 * k * dt;
        if ((train.puff -= dt) <= 0) {
          train.puff = 0.22;
          train.smoke.push({ x: train.x - 7 * 0.62 * k * train.dir, y: horizon - 12 * k, r: 3 * k, life: 1 });
        }
        for (const p of train.smoke) {
          p.life -= dt / 3;
          p.r += dt * 5 * k;
          p.y -= dt * 9 * k;
          p.x -= train.dir * dt * 6 * k;
        }
        train.smoke = train.smoke.filter((p) => p.life > 0);
        drawTrain(ctx, t);
        if (train.x < -260 * k || train.x > w + 260 * k) {
          train = null;
          nextTrain = rand(25, 50);
        }
      }
      for (const c of cacti) shadow(ctx, c.x, c.y - 2, 8 * c.s, 70 * c.s);
      for (const p of posts) shadow(ctx, p.x, p.y + 12 * k, 6 * k, 34 * k);
      shadow(ctx, w * 0.2, horizon + 26 * k, 14 * k, 60 * k);
      for (const c of cacti) drawCactus(ctx, c.x, c.y, c.s);
      drawWindmill(ctx, w * 0.2, horizon + 26 * k, 0.75 * k, t);
      // fence + bottles
      if (posts.length) {
        ctx.strokeStyle = '#3a1d0c';
        ctx.lineWidth = 3 * k;
        ctx.beginPath();
        ctx.moveTo(posts[0].x - 20 * k, posts[0].y + 14 * k);
        ctx.lineTo(posts[posts.length - 1].x + 20 * k, posts[posts.length - 1].y + 14 * k);
        ctx.moveTo(posts[0].x - 20 * k, posts[0].y + 30 * k);
        ctx.lineTo(posts[posts.length - 1].x + 20 * k, posts[posts.length - 1].y + 30 * k);
        ctx.stroke();
      }
      for (const p of posts) {
        ctx.fillStyle = '#4a250f';
        ctx.fillRect(p.x - 5 * k, p.y, 10 * k, 46 * k);
        ctx.fillStyle = '#6a3818';
        ctx.fillRect(p.x - 5 * k, p.y, 10 * k, 3 * k);
        const b = p.bottle;
        if (b.up) drawBottle(ctx, p.x, p.y, b.c, k * 1.25);
        else if (b.fall !== undefined) {
          // a new bottle plops down from the sky, bounces once and settles
          b.vy = (b.vy ?? 0) + 2600 * dt;
          b.fall += b.vy * dt;
          if (b.fall >= 0) {
            b.fall = 0;
            if (b.vy > 260) {
              b.vy = -b.vy * 0.28;
              puff(p.x, p.y);
            } else {
              b.up = true;
              b.fall = undefined;
              b.vy = 0;
            }
          }
          if (b.fall !== undefined) drawBottle(ctx, p.x, p.y + b.fall, b.c, k * 1.25);
        } else if ((b.respawn -= dt) <= 0) {
          b.c = pick(GLASS);
          b.fall = -(p.y + 60);
          b.vy = 0;
        }
      }
      // tumbleweed
      nextWeed -= dt;
      if (!weed && nextWeed <= 0) {
        const r = rand(20, 28) * k;
        weed = { x: -r * 2, y: field() + rand(10, 40) * k, vx: rand(70, 120) * k, vy: 0, r, rot: 0, twigs: makeTwigs(), squash: 0 };
      }
      if (weed) {
        const g = field() + 40 * k;
        weed.x += weed.vx * dt;
        weed.vy += 600 * dt * k;
        weed.y += weed.vy * dt;
        if (weed.y > g) {
          weed.y = g;
          weed.vy = -rand(120, 220) * k;
          weed.squash = 0.14; // it flattens a little as it lands, and kicks up dust
          for (let i = 0; i < 4; i++) bits.push(bit({ x: weed.x + rand(-weed.r, weed.r) * 0.6, y: g, vx: rand(-0.6, 0.3), vy: rand(-0.8, -0.2), decay: rand(0.02, 0.035), r: rand(3, 6) * k, c: 'rgba(200,150,90,.35)', kind: 3 }));
        }
        weed.squash = Math.max(0, weed.squash - dt * 1.2);
        weed.rot += (weed.vx / weed.r) * dt;
        drawWeed(ctx, weed.x, weed.y - weed.r, weed.r, weed.rot, weed.twigs, weed.squash);
        if (weed.x > w + weed.r * 2) {
          weed = null;
          nextWeed = rand(6, 12);
        }
      }
      // dust motes in the low sun
      for (const d of motes) {
        d.x += Math.sin(t * 0.3 + d.s) * 0.2 + 0.15;
        d.y += Math.cos(t * 0.4 + d.s) * 0.1;
        if (d.x > w + 5) d.x = -5;
        drawGlow(ctx, d.x, d.y, 0.9, gold, 0.35 + Math.sin(t + d.s) * 0.15);
      }
      ctx.globalAlpha = 1;
      // wheat in front: wind waves roll across it, and it parts around the cursor
      ctx.lineCap = 'round';
      for (const s of wheat) {
        let push = 0;
        if (m.active && m.y > s.y - s.hgt - 50) {
          const dx = s.x - m.x;
          if (Math.abs(dx) < 70) push = Math.sign(dx || 1) * (1 - Math.abs(dx) / 70) * 22 * k;
        }
        s.bend += (push - s.bend) * 0.12;
        const wave = Math.sin(t * 1.4 - s.x * 0.012) * 6 * k + Math.sin(t * 0.7 + s.seed) * 2;
        const tipX = s.x + wave + s.bend, tipY = s.y - s.hgt;
        ctx.strokeStyle = s.c;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + (wave + s.bend) * 0.3, s.y - s.hgt * 0.6, tipX, tipY);
        ctx.stroke();
        // the grain head
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY - 4 * k, 2.2 * k, 6 * k, (wave + s.bend) * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
      // shards, splinters, dust
      if (stepNow) bits = stepBits(bits, 0.18, 0.98);
      for (const b of bits) {
        ctx.globalAlpha = clamp(b.life, 0, 1);
        ctx.fillStyle = b.c;
        if (b.kind === 6) {
          drawGlow(ctx, b.x, b.y, b.r, b.c, b.life * (0.3 + 0.7 * Math.abs(Math.sin(t * 16 + b.rot))));
        } else if (b.kind === 5) {
          // a spark: a short bright streak along its path
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - b.vx * 2.2, b.y - b.vy * 2.2);
          ctx.stroke();
        } else if (b.kind === 3) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * (1.6 - b.life), 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 2) {
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(b.x - Math.cos(b.rot) * b.r, b.y - Math.sin(b.rot) * b.r);
          ctx.lineTo(b.x + Math.cos(b.rot) * b.r, b.y + Math.sin(b.rot) * b.r);
          ctx.stroke();
        } else {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.beginPath();
          ctx.moveTo(-b.r, b.r);
          ctx.lineTo(0, -b.r);
          ctx.lineTo(b.r, b.r * 0.6);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      // gun smoke: soft grey curls that rise, spread and thin out
      for (const p of puffs) {
        p.life -= dt / 1.6;
        p.x += p.vx + Math.sin(t * 2 + p.r) * 0.15;
        p.y += p.vy;
        p.vy *= 0.985;
        p.r += 0.22;
        drawGlow(ctx, p.x, p.y, p.r * 0.42, '#c9a283', Math.max(0, p.life) ** 1.5 * 0.2);
      }
      puffs = puffs.filter((p) => p.life > 0);
      // the tracer: a hot streak from the gun that shrinks toward the target
      ctx.lineCap = 'round';
      for (const tr of tracers) {
        tr.life -= dt * 9;
        const l = Math.max(0, tr.life), from = 1 - l; // the tail catches up with the head
        const ax = tr.x0 + (tr.x1 - tr.x0) * from, ay = tr.y0 + (tr.y1 - tr.y0) * from;
        ctx.globalAlpha = l * 0.85;
        ctx.strokeStyle = '#ffe6a8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      tracers = tracers.filter((tr) => tr.life > 0);
      // the flash where the shot lands: a white-hot core and a starburst of uneven spikes, gone in a blink
      for (const fl of flashes) {
        fl.life -= dt * 6;
        const l = Math.max(0, fl.life);
        drawGlow(ctx, fl.x, fl.y, 5 + 12 * l, '#ff9a3a', l * 0.6);
        drawGlow(ctx, fl.x, fl.y, 4 + 7 * l, '#ffd88a', l * 0.9);
        ctx.globalAlpha = l;
        ctx.fillStyle = l > 0.6 ? '#fffbe8' : '#ffd27a';
        ctx.beginPath();
        const n = fl.rays.length;
        for (let i = 0; i < n * 2; i++) {
          const a = fl.rot + (i / (n * 2)) * Math.PI * 2;
          const r = i % 2 ? 4 + 3 * l : (16 + 30 * fl.rays[i / 2]) * (0.45 + l * 0.65);
          ctx.lineTo(fl.x + Math.cos(a) * r, fl.y + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fff2c0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, 8 + 26 * (1 - l), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      flashes = flashes.filter((f) => f.life > 0);
      // the whole scene lit up for an instant (faint, so it isn't a strobe)
      if (light > 0) {
        ctx.fillStyle = `rgba(255,214,150,${light * 0.09})`;
        ctx.fillRect(-10, -10, w + 20, h + 20);
        light = Math.max(0, light - dt * 9);
      }
      ctx.restore();

      // the six-shooter (not shaken)
      gun.turn += (gun.turnTo - gun.turn) * Math.min(1, dt * 18);
      kick = Math.max(0, kick - dt * 6);
      if (gun.reload >= 0) {
        gun.reload += dt / 1.6;
        if (gun.reload >= 1) {
          gun.reload = -1;
          gun.loaded = 6;
          gun.hitsThisCylinder = 0;
          gun.turn = gun.turnTo = 0;
        }
      }
      // Dead Eye: sepia, a dark vignette that beats like a pulse, red marks; then the volley
      dead.fade += ((dead.on ? 1 : 0) - dead.fade) * Math.min(1, realDt * 8);
      if (dead.fade > 0.01) {
        ctx.save();
        ctx.globalAlpha = dead.fade;
        ctx.globalCompositeOperation = 'saturation';
        ctx.fillStyle = 'hsl(0,0%,50%)';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'color';
        ctx.globalAlpha = dead.fade * 0.75;
        ctx.fillStyle = '#c08a4a';
        ctx.fillRect(0, 0, w, h);
        ctx.globalCompositeOperation = 'source-over';
        if (!vignette) {
          vignette = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
          vignette.addColorStop(0, 'rgba(40,14,4,0)');
          vignette.addColorStop(1, 'rgba(40,14,4,.75)');
        }
        ctx.globalAlpha = dead.fade * (0.75 + Math.max(0, Math.sin(realT * 7)) * 0.25);
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }
      // marks locked on the tumbleweed ride along with it (if it's gone, they stay where it was)
      for (const mk of [...dead.marks, ...dead.volley]) if (mk.lock && mk.lock === weed && weed) (mk.x = weed.x + (mk.dx ?? 0)), (mk.y = weed.y + (mk.dy ?? 0));
      // the marks: a painted red X that pops in
      ctx.lineCap = 'round';
      for (const mk of [...dead.marks, ...dead.volley]) {
        const r = 9;
        ctx.strokeStyle = '#2a0606';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(mk.x - r, mk.y - r);
        ctx.lineTo(mk.x + r, mk.y + r);
        ctx.moveTo(mk.x + r, mk.y - r);
        ctx.lineTo(mk.x - r, mk.y + r);
        ctx.stroke();
        ctx.strokeStyle = '#e0241c';
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      if (dead.on) {
        dead.left -= realDt;
        if (dead.left <= 0) {
          dead.on = false;
          dead.meter = 0;
          // all six on one tumbleweed: the first shot is plenty, the other five are for style
          if (dead.marks.length >= 6 && dead.marks.every((mk) => mk.lock && mk.lock === dead.marks[0].lock)) badgeEvent('over-overkill');
          dead.volley = dead.marks.map((mk, i) => ({ ...mk, at: realT + 0.15 + i * 0.13 }));
          dead.marks = [];
        }
      }
      if (dead.volley.length && realT >= dead.volley[0].at) {
        const mk = dead.volley.shift()!;
        shoot(mk.x, mk.y);
      }
      if (!dead.on && !dead.volley.length) dead.meter = Math.min(1, dead.meter + realDt / 15); // it creeps back up on its own too

      // the gun, the Dead Eye meter and its banner are the home page's game; elsewhere it's just the scene
      if (!home && dead.on) (dead.on = false), (dead.marks = []);
      if (home) drawGun(ctx, t);
      // the Dead Eye meter: a ring of segments round the cylinder, glowing when full
      if (home) {
        const R = 30 * clamp(k, 0.8, 1.2), cx = w - R - 28, cy = h - R - 28;
        const full = dead.meter >= 1 && !dead.on;
        const lit = dead.on ? Math.max(0, dead.left / DEAD_TIME) : dead.meter;
        ctx.lineWidth = 4;
        for (let i = 0; i < 12; i++) {
          const a0 = -Math.PI / 2 + (i / 12) * Math.PI * 2 + 0.06, a1 = a0 + (Math.PI * 2) / 12 - 0.12;
          ctx.strokeStyle = i / 12 < lit ? (dead.on || full ? `rgba(255,${full ? 70 + Math.sin(realT * 6) * 40 : 60},40,1)` : '#e8b04a') : 'rgba(255,230,190,.2)';
          ctx.beginPath();
          ctx.arc(cx, cy, R + 7, a0, a1);
          ctx.stroke();
        }
        if (full || dead.on) {
          // a banner at the top centre: "Press [E] · DEAD EYE" when it's ready, the marks while it's on
          const fs = Math.round(clamp(w / 34, 17, 26));
          const by = (w < 860 ? 100 : 104) + fs * 0.5, pulse = full ? 0.75 + Math.sin(realT * 5) * 0.25 : 1;
          const title = 'DEAD EYE';
          const pre = dead.on ? '' : noKeys ? 'TAP ·' : 'PRESS', post = dead.on ? `${dead.marks.length} / ${gun.loaded}` : '';
          ctx.save();
          ctx.textBaseline = 'middle';
          ctx.font = `700 ${fs}px Rye, 'Rockwell', Georgia, serif`;
          const tw = ctx.measureText(title).width;
          ctx.font = `700 ${Math.round(fs * 0.62)}px ui-monospace, Menlo, monospace`;
          const preW = pre ? ctx.measureText(pre).width + fs * 0.5 : 0, keyW = !dead.on && !noKeys ? fs * 1.5 : 0;
          const postW = post ? ctx.measureText(post).width + fs * 0.7 : 0;
          const total = preW + keyW + (keyW ? fs * 0.5 : 0) + tw + postW;
          let x = w / 2 - total / 2;
          // a dark band behind it, fading at the ends
          const band = ctx.createLinearGradient(x - fs * 2, 0, x + total + fs * 2, 0);
          band.addColorStop(0, 'rgba(20,6,4,0)');
          band.addColorStop(0.2, 'rgba(20,6,4,.62)');
          band.addColorStop(0.8, 'rgba(20,6,4,.62)');
          band.addColorStop(1, 'rgba(20,6,4,0)');
          ctx.fillStyle = band;
          ctx.fillRect(x - fs * 2, by - fs * 1.05, total + fs * 4, fs * 2.1);
          ctx.fillStyle = `rgba(255,236,210,${0.85 * pulse})`;
          if (pre) {
            ctx.textAlign = 'left';
            ctx.fillText(pre, x, by + 1);
            x += preW;
          }
          if (keyW) {
            // the key itself
            const kh = fs * 1.4, ky = by - kh / 2 + (full ? Math.sin(realT * 5) * 1.5 : 0);
            ctx.fillStyle = 'rgba(40,12,8,.9)';
            ctx.strokeStyle = `rgba(255,${90 + pulse * 60},70,${pulse})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x, ky, keyW, kh, fs * 0.25);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#fff1e0';
            ctx.font = `800 ${Math.round(fs * 0.8)}px ui-monospace, Menlo, monospace`;
            ctx.textAlign = 'center';
            ctx.fillText('E', x + keyW / 2, ky + kh / 2 + 1);
            x += keyW + fs * 0.5;
          }
          ctx.font = `700 ${fs}px Rye, 'Rockwell', Georgia, serif`;
          ctx.textAlign = 'left';
          ctx.shadowColor = 'rgba(255,60,40,.8)';
          ctx.shadowBlur = 14 * pulse;
          ctx.fillStyle = dead.on ? '#ff5a48' : `rgba(255,${100 + pulse * 40},80,1)`;
          ctx.fillText(title, x, by + 1);
          ctx.shadowBlur = 0;
          if (post) {
            ctx.font = `700 ${Math.round(fs * 0.62)}px ui-monospace, Menlo, monospace`;
            ctx.fillStyle = '#ffe6d0';
            ctx.fillText(post, x + tw + fs * 0.7, by + 1);
          }
          ctx.restore();
        }
      }
      void orange;
      void rust;
    },
  };
}
