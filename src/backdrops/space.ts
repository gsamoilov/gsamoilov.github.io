/**
 * Void: deep space.
 * - a nebula and a band of star dust across the sky, painted once
 * - three layers of stars with parallax that follow the cursor
 * - stars near the cursor link up into a constellation
 * - shooting stars; a ringed planet drifting in the corner
 * - click: a supernova shockwave that shoves stars outward (they drift back)
 * - rarely, far in the background: a small dark UFO wobbling past in a wave, or a spaceship (sometimes a convoy) cruising by
 * - now and then, the strays tumble by: four cores from pictures the owner supplied, each with its own odds. They
 *   knock into each other, can be picked up and thrown (fingers too), and the UFO's beam tows one it passes over
 */
import { badgeEvent, bit, drawGlow, drawRing, drawStreak, haze, layer, put, rand, pick, stepBits, type Bit, type Effect, type Layer } from './kit';

interface Star { x: number; y: number; ox: number; oy: number; z: number; r: number; a: number; seed: number; c: string; px: number; py: number }

export default function space(colors: string[]): Effect {
  let w = 0, h = 0;
  let stars: Star[] = [];
  let sky: Layer | null = null, planet: Layer | null = null;
  const PR = 46; // the planet's radius

  /** The nebula: a diagonal river of violet, blue and rose gas with dark lanes, thick with faint stars. */
  const paintSky = () => layer(w + 40, h + 40, (g) => {
    const W = w + 40, H = h + 40, D = Math.hypot(W, H);
    const band = layer(D, D * 0.5, (b) => {
      b.drawImage(haze(320, 160, 4, '#6a3fd0', 0.36, 0.85, 5), 0, 0, D, D * 0.5);
      b.globalAlpha = 0.8;
      b.drawImage(haze(320, 160, 5, '#2b57c4', 0.48, 0.9, 5), 0, 0, D, D * 0.5);
      b.drawImage(haze(320, 160, 6, '#c04a9c', 0.56, 0.9, 5), 0, D * 0.08, D, D * 0.34);
      b.globalAlpha = 0.9;
      b.drawImage(haze(320, 160, 7, '#07040f', 0.5, 0.75, 5), 0, D * 0.1, D, D * 0.3); // dust lanes
      b.globalAlpha = 1;
      b.globalCompositeOperation = 'destination-in'; // thickest along the middle
      const f = b.createLinearGradient(0, 0, 0, D * 0.5);
      f.addColorStop(0, 'rgba(0,0,0,0)');
      f.addColorStop(0.5, '#000');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      b.fillStyle = f;
      b.fillRect(0, 0, D, D * 0.5);
    }, 0.5);
    g.save();
    g.translate(W / 2, H * 0.52);
    g.rotate(-0.42);
    g.globalAlpha = 0.95;
    g.drawImage(band, -D / 2, -D * 0.25, D, D * 0.5);
    for (let i = 0; i < (W * H) / 550; i++) {
      const off = rand(-1, 1) * rand(0, 1); // crowding towards the middle of the band
      g.globalAlpha = rand(0.12, 0.6) * (1 - Math.abs(off) * 0.6);
      g.fillStyle = pick(colors.slice(0, 2));
      const r = rand(0.5, 1.5);
      g.fillRect(rand(-D / 2, D / 2), off * D * 0.3, r, r);
    }
    g.restore();
    for (let i = 0; i < 7; i++) { // a few bright stars with fine spikes
      const x = rand(0, W), y = rand(0, H), r = rand(5, 11), c = pick(colors);
      drawGlow(g, x, y, r * 0.3, c, 0.55);
      g.globalAlpha = 0.6;
      g.fillStyle = '#fff';
      g.fillRect(x - r, y - 0.35, r * 2, 0.7);
      g.fillRect(x - 0.35, y - r, 0.7, r * 2);
    }
  });

  /** The planet: banded gas giant lit from the upper left, its rings passing behind and in front. */
  const paintPlanet = () => layer(260, 180, (g) => {
    g.translate(130, 90);
    g.rotate(-0.35);
    const rings = (front: boolean) => {
      g.save();
      g.beginPath();
      g.rect(-130, front ? 0 : -90, 260, 90);
      g.clip();
      for (let i = 0; i < 22; i++) {
        const r = 64 + i * 2.1;
        g.globalAlpha = (i === 12 || i === 13 ? 0.06 : rand(0.25, 0.65)) * (front ? 1 : 0.6); // with a gap in them
        g.strokeStyle = i % 3 ? '#b9a2ea' : '#e6d6ff';
        g.lineWidth = 1.7;
        g.beginPath();
        g.ellipse(0, 0, r, r * 0.24, 0, 0, Math.PI * 2);
        g.stroke();
      }
      g.restore();
    };
    rings(false);
    g.save();
    g.beginPath();
    g.arc(0, 0, PR, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = '#5b3f9c';
    g.fillRect(-PR, -PR, PR * 2, PR * 2);
    for (let y = -PR; y < PR; ) {
      const bh = rand(3, 9);
      g.globalAlpha = rand(0.25, 0.6);
      g.fillStyle = pick(['#8a68cf', '#a98be0', '#44307e', '#c9a6e8', '#6b4bb2']);
      g.beginPath();
      g.ellipse(0, y, PR * 1.3, bh, 0, 0, Math.PI * 2);
      g.fill();
      y += bh * 0.9;
    }
    g.globalAlpha = 0.45; // the rings' shadow
    g.strokeStyle = '#0a0518';
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(0, -9, 70, 17, 0, 0, Math.PI);
    g.stroke();
    g.globalAlpha = 1;
    const sh = g.createRadialGradient(-24, -10, 8, -10, -4, PR * 1.5);
    sh.addColorStop(0, 'rgba(255,240,255,.4)');
    sh.addColorStop(0.35, 'rgba(20,8,50,0)');
    sh.addColorStop(0.95, 'rgba(6,3,18,.94)');
    g.fillStyle = sh;
    g.fillRect(-PR, -PR, PR * 2, PR * 2);
    g.restore();
    rings(true);
  });

  let shoot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
  const waves: { x: number; y: number; r: number }[] = [];
  let novae: { x: number; y: number; life: number; rot: number }[] = []; // a click's little star, flaring and gone
  let dust: Bit[] = [];
  // distant visitors: rare, small and dark so they stay part of the background
  let visitor: { kind: 'ufo' | 'ship' | 'convoy'; x: number; y: number; y0: number; dir: number; speed: number; t: number; tilt: number } | null = null;
  let nextVisitor = 10; // the first visitor (always the UFO) comes ten seconds in
  let first = true;

  // both craft are painted once, close up, and drawn small
  const ufo = () => layer(64, 34, (g) => {
    const dome = g.createRadialGradient(28, 8, 1, 32, 13, 12);
    dome.addColorStop(0, '#e8fff6');
    dome.addColorStop(0.35, 'rgba(140,255,214,.75)');
    dome.addColorStop(1, 'rgba(60,140,150,.55)');
    g.fillStyle = dome;
    g.beginPath();
    g.ellipse(32, 15, 11, 11, 0, Math.PI, 0);
    g.fill();
    g.fillStyle = '#123038'; // someone's home: a head and two big eyes
    g.beginPath();
    g.ellipse(32, 11, 3.4, 4, 0, 0, Math.PI * 2);
    g.fill();
    g.fillRect(30.5, 13, 3, 3);
    g.fillStyle = '#c8ffe6';
    g.fillRect(29.8, 10.4, 1.6, 1.2);
    g.fillRect(32.6, 10.4, 1.6, 1.2);
    const hull = g.createLinearGradient(0, 13, 0, 27);
    hull.addColorStop(0, '#aeb6d6');
    hull.addColorStop(0.35, '#5a6390');
    hull.addColorStop(1, '#1c2036');
    g.fillStyle = hull;
    g.beginPath();
    g.ellipse(32, 19, 29, 6.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#141728';
    g.beginPath();
    g.ellipse(32, 23.5, 12, 3, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(230,236,255,.7)';
    g.lineWidth = 0.8;
    g.beginPath();
    g.ellipse(32, 18.4, 28, 5.6, 0, Math.PI * 1.05, Math.PI * 1.95);
    g.stroke();
  }, 3);
  let ufoImg: Layer | null = null, shipImg: Layer | null = null;
  const drawUfo = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number, bolt: boolean, dir: number, tilt: number) => {
    ufoImg ??= ufo();
    // bolting: a streak of light behind it; otherwise its beam sweeps about underneath, looking for something
    if (bolt) drawStreak(ctx, x, y, dir, 0, 260, 2.6, '#9fffd0', 0.8);
    else {
      const sw = Math.sin(t * 0.9) * 26, bg = ctx.createLinearGradient(0, y, 0, y + 74);
      bg.addColorStop(0, 'rgba(159,255,208,.34)');
      bg.addColorStop(1, 'rgba(159,255,208,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 4);
      ctx.lineTo(x + 5, y + 4);
      ctx.lineTo(x + sw + 22, y + 74);
      ctx.lineTo(x + sw - 22, y + 74);
      ctx.fill();
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.globalAlpha = 0.92;
    ctx.drawImage(ufoImg, -20, -11.5, 40, 21.25);
    for (let k = -2; k <= 2; k++) drawGlow(ctx, k * 6.6, 2.2 - k * k * 0.45, 0.75, k % 2 ? '#ff8ad8' : '#9fffd0', 0.25 + 0.75 * Math.max(0, Math.sin(t * 6 + k * 1.3)));
    drawGlow(ctx, 0, 4, 1.7, '#9fffd0', 0.55 + Math.sin(t * 8) * 0.15);
    ctx.restore();
  };
  const ship = () => layer(76, 34, (g) => {
    // a long freighter-ish hull lit from above, swept fins, a glowing bridge
    const hull = g.createLinearGradient(0, 8, 0, 27);
    hull.addColorStop(0, '#b9c2e4');
    hull.addColorStop(0.4, '#5b6594');
    hull.addColorStop(1, '#1b1f36');
    g.fillStyle = '#343b60';
    g.beginPath();
    g.moveTo(34, 14); g.lineTo(10, 2); g.lineTo(5, 3); g.lineTo(14, 15); g.closePath(); g.fill();
    g.fillStyle = hull;
    g.beginPath();
    g.moveTo(75, 18); g.lineTo(52, 11); g.lineTo(18, 10); g.lineTo(6, 13); g.lineTo(6, 23); g.lineTo(18, 26); g.lineTo(54, 23); g.closePath(); g.fill();
    g.fillStyle = '#272d4b';
    g.beginPath();
    g.moveTo(36, 20); g.lineTo(9, 33); g.lineTo(4, 32); g.lineTo(13, 20); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(10,12,28,.5)';
    g.lineWidth = 0.7;
    for (const x of [16, 24, 33, 44]) g.beginPath(), g.moveTo(x, 10.5), g.lineTo(x + 2, 24.5), g.stroke();
    g.fillStyle = '#ffd89a';
    g.fillRect(53, 14.4, 5, 1.6);
    for (let x = 20; x < 48; x += 4) g.fillRect(x, 17.6, 1.5, 1);
    g.fillStyle = 'rgba(240,244,255,.8)';
    g.fillRect(19, 10, 33, 0.8);
  }, 3);
  const drawShip = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, size: number, t: number, tilt: number) => {
    shipImg ??= ship();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * size, size);
    ctx.rotate(tilt);
    for (const k of [-1.6, 2.2]) drawStreak(ctx, -14, k, 1, 0, 30 + Math.sin(t * 30 + k) * 5, 1.1, '#96beff', 0.9);
    ctx.globalAlpha = 0.95;
    ctx.drawImage(shipImg, -16, -7.5, 34, 15.2);
    if (Math.sin(t * 5) > 0.75) drawGlow(ctx, -11, -6.6, 0.9, '#ff5a6a');
    ctx.restore();
  };

  // the strays: one sheet of four square pictures (the owner's files, cut out and tinted for this sky).
  // eye: where its middle is, as a fraction of the square from the centre
  const STRAYS = [
    { eye: [-0.072, 0], glow: '#4f8dff', odds: 0.4, spin: 0.25 },
    { eye: [-0.034, -0.012], glow: '#ffb42e', odds: 0.25, spin: 2.4 },
    { eye: [0.079, 0.053], glow: '#ff8fce', odds: 0.18, spin: 0.12 },
    { eye: [0.014, 0.041], glow: '#58f04a', odds: 0.1, spin: 0.4 },
  ];
  const CELL = 208, SIZE = 84;
  let sheet: HTMLImageElement | null = null; // fetched the first time any turn up
  let strays: { k: number; x: number; y: number; vx: number; vy: number; rot: number; vr: number; s: number; wait: number; awe: number; tow: number }[] = [];
  let nextStrays = rand(1, 2.5), firstStrays = true; // early: people don't stay on the home page long
  /** Each one rolls its own dice; `all`: the debug button, no dice. */
  const sendStrays = (all = false) => {
    // the first time, one is certain to come (which one still goes by the odds), and it comes at once
    let sure = -1;
    if (firstStrays && !all) {
      let r = Math.random() * STRAYS.reduce((n, q) => n + q.odds, 0);
      sure = STRAYS.findIndex((q) => (r -= q.odds) < 0);
    }
    firstStrays = false;
    STRAYS.forEach((q, k) => {
      if (strays.some((v) => v.k === k) || (!all && k !== sure && Math.random() > q.odds)) return;
      const dir = Math.random() < 0.5 ? 1 : -1;
      strays.push({ k, x: dir > 0 ? -60 : w + 60, y: rand(h * 0.12, h * 0.8), vx: dir * rand(0.35, 0.8), vy: rand(-0.12, 0.12), rot: rand(0, 6), vr: q.spin * rand(0.6, 1.2) * (Math.random() < 0.5 ? 1 : -1), s: rand(0.55, 0.95), wait: all || k === sure ? 0 : rand(1, 10), awe: 0, tow: 0 });
    });
  };
  // the one being held: where on it it was picked up, how fast the hand is moving, and how far it has gone
  let held: { v: (typeof strays)[number]; gx: number; gy: number; vx: number; vy: number; far: number } | null = null;
  const size = (v: { s: number }) => 29 * v.s;
  const sparks = (x: number, y: number, n: number, c: string) => {
    for (let i = 0; i < n; i++) dust.push(bit({ x, y, vx: rand(-2.4, 2.4), vy: rand(-2.4, 2.4), decay: rand(0.025, 0.05), r: rand(0.5, 1.1), c: i % 2 ? '#ffffff' : c }));
  };
  /** Holding, throwing, knocking together, and the UFO's beam. */
  const moveStrays = (t: number, m: { x: number; y: number; down: boolean; active: boolean }) => {
    if (held) {
      const g = held, v = g.v;
      if (m.down && m.active) {
        // it follows the hand with a little weight, swinging as it goes
        const nx = v.x + (m.x + g.gx - v.x) * 0.35, ny = v.y + (m.y + g.gy - v.y) * 0.35;
        g.vx += (nx - v.x - g.vx) * 0.4;
        g.vy += (ny - v.y - g.vy) * 0.4;
        g.far += Math.hypot(nx - v.x, ny - v.y);
        [v.x, v.y] = [nx, ny];
        v.vr = v.vr * 0.9 + g.vx * 0.06;
        getSelection()?.removeAllRanges(); // a drag over the page would highlight its text
      } else {
        // let go: thrown at the speed of the hand; only tapped, it gets a nudge
        const still = g.far < 6, a = rand(0, Math.PI * 2), k = Math.min(1, 15 / (Math.hypot(g.vx, g.vy) || 1));
        v.vx = still ? Math.cos(a) * 2.4 : g.vx * k;
        v.vy = still ? Math.sin(a) * 2.4 : g.vy * k;
        v.vr = still ? rand(2, 4) : v.vx * 0.5;
        v.awe = 1;
        held = null;
      }
    }
    const out = strays.filter((v) => v.wait <= 0);
    for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) {
      const a = out[i], b = out[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, lap = size(a) + size(b) - d;
      if (lap <= 0) continue;
      // the bigger one gives way less; one in the hand doesn't at all
      const ia = held?.v === a ? 0 : 1 / a.s ** 2, ib = held?.v === b ? 0 : 1 / b.s ** 2, ux = dx / d, uy = dy / d, sum = ia + ib;
      a.x -= ux * lap * (ia / sum), a.y -= uy * lap * (ia / sum);
      b.x += ux * lap * (ib / sum), b.y += uy * lap * (ib / sum);
      const va = held?.v === a ? held : a, vb = held?.v === b ? held : b;
      const hit = (va.vx - vb.vx) * ux + (va.vy - vb.vy) * uy;
      if (hit <= 0) continue;
      const push = (hit * 1.85) / sum;
      if (ia) a.vx -= push * ia * ux, a.vy -= push * ia * uy;
      if (ib) b.vx += push * ib * ux, b.vy += push * ib * uy;
      a.vr -= hit * 0.7, b.vr += hit * 0.7;
      a.awe = Math.max(a.awe, Math.min(1, 0.4 + hit * 0.2)), b.awe = Math.max(b.awe, Math.min(1, 0.4 + hit * 0.2));
      sparks(a.x + ux * size(a), a.y + uy * size(a), 6 + Math.min(14, Math.round(hit * 4)), STRAYS[a.k].glow);
    }
    const u = visitor?.kind === 'ufo' && visitor.speed < 5 && visitor.x > 40 && visitor.x < w - 40 ? visitor : null;
    let busy = out.some((v) => v.tow > 0);
    for (const v of out) {
      if (held?.v === v) { v.tow = Math.min(v.tow, 0); continue; }
      if (v.tow > 0) {
        // hanging in the beam, swaying with it; dropped when time's up, or the UFO bolts or leaves
        v.tow -= 1 / 60;
        if (!u || v.tow <= 0) {
          v.tow = -12; // seconds before it can be caught again
          v.awe = 1;
          v.vy += 0.8;
          continue;
        }
        v.vx += (u.x + Math.sin(t * 0.9) * 16 - v.x) * 0.012 - v.vx * 0.1 + u.dir * u.speed * 0.1;
        v.vy += (u.y + 56 - v.y) * 0.012 - v.vy * 0.1;
        v.awe = Math.max(v.awe, 0.4);
      } else if (v.tow < 0) v.tow = Math.min(0, v.tow + 1 / 60);
      else if (u && !busy && Math.abs(v.x - u.x) < 48 && v.y > u.y + 14 && v.y < u.y + 135) {
        v.tow = 7;
        busy = true;
        sparks(v.x, v.y, 12, '#9fffd0');
      }
    }
  };
  const coarse = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const NOBODY = { x: -9999, y: -9999, vx: 0, vy: 0, down: false, active: false, nx: 0, ny: 0 };
  const drawStray = (ctx: CanvasRenderingContext2D, v: (typeof strays)[number], t: number) => {
    const q = STRAYS[v.k];
    if (!sheet) (sheet = new Image()).src = '/images/strays.webp';
    if (!sheet.complete || !sheet.naturalWidth) return;
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.rot);
    ctx.scale(v.s, v.s);
    ctx.globalAlpha = 1;
    ctx.drawImage(sheet, v.k * CELL, 0, CELL, CELL, -SIZE / 2, -SIZE / 2, SIZE, SIZE);
    // the eye's light spills out, breathing slowly; it flares when startled
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, q.eye[0] * SIZE, q.eye[1] * SIZE, 3.4 + v.awe * 3, q.glow, 0.2 + Math.sin(t * 1.7 + v.k * 2) * 0.07 + v.awe * 0.4);
    ctx.restore();
    if (v.awe > 0.55 && Math.random() < 0.5) dust.push(bit({ x: v.x + rand(-12, 12), y: v.y + rand(-12, 12), vx: rand(-1, 1), vy: rand(-1, 1), decay: rand(0.02, 0.04), r: rand(0.5, 1), c: Math.random() < 0.5 ? '#ffffff' : q.glow }));
  };

  return {
    touch: true, // to pick up the strays; fingers do nothing else here
    capturing: () => held !== null,
    dev: { Visitor: () => (nextVisitor = 0), Strays: () => sendStrays(true) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      sky = paintSky();
      planet = paintPlanet();
      stars = Array.from({ length: Math.min(220, Math.round((w * h) / 7000)) }, () => {
        const z = Math.random(), x = rand(0, w), y = rand(0, h);
        return { x, y, ox: 0, oy: 0, z, r: rand(0.3, 1.5) * (0.5 + z), a: rand(0.35, 1), seed: rand(0, 100), c: pick(colors), px: x, py: y };
      });
    },
    click(x, y) {
      const ufo = visitor?.kind === 'ufo' && Math.hypot(x - visitor.x, y - visitor.y) < 32;
      const grab = ufo ? undefined : [...strays].reverse().find((v) => v.wait <= 0 && Math.hypot(v.x - x, v.y - y) < size(v) + (coarse ? 16 : 6));
      if (grab) {
        held = { v: grab, gx: grab.x - x, gy: grab.y - y, vx: 0, vy: 0, far: 0 };
        grab.awe = 1;
        return;
      }
      if (coarse) return;
      waves.push({ x, y, r: 0 });
      novae.push({ x, y, life: 1, rot: rand(-0.3, 0.3) });
      for (let i = 0; i < 22; i++) {
        const a = rand(0, Math.PI * 2), v = rand(1.2, 6);
        dust.push(bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, decay: rand(0.012, 0.026), r: rand(0.5, 1.2), c: pick(colors) }));
      }
      // a stray jumps, and goes tumbling off
      for (const v of strays) {
        const dx = v.x - x, dy = v.y - y, d = Math.hypot(dx, dy) || 1;
        if (d > 150) continue;
        const push = (1 - d / 150) * 3;
        v.vx += (dx / d) * push;
        v.vy += (dy / d) * push;
        v.vr += (dx > 0 ? 1 : -1) * push * 1.2;
        v.awe = 1;
      }
      // tag the UFO and it bolts
      if (ufo && visitor) {
        visitor.speed = 9;
        badgeEvent('close-encounter');
      }
    },
    frame({ ctx, t, mouse }) {
      const m = coarse ? { ...(held ? mouse : NOBODY), nx: 0, ny: 0 } : mouse; // a finger only counts while it's holding one
      put(ctx, sky, -20 - m.nx * 14, -20 - m.ny * 10);
      ctx.globalAlpha = 0.9;
      put(ctx, planet, w * 0.86 - 130 - m.nx * 22, h * 0.2 - 90 - m.ny * 18);

      // distant visitors (drawn before the stars, so they pass behind them)
      nextVisitor -= 1 / 60;
      if (!visitor && nextVisitor <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const r = Math.random();
        const kind = first || r < 0.45 ? 'ufo' : r < 0.8 ? 'ship' : 'convoy';
        first = false;
        const y0 = rand(h * 0.12, h * 0.55);
        visitor = { kind, x: dir > 0 ? -40 : w + 40, y: y0, y0, dir, speed: kind === 'ufo' ? rand(0.9, 1.3) : rand(1.4, 2.2), t: 0, tilt: rand(-0.12, 0.12) };
        nextVisitor = rand(45, 90);
      }
      if (visitor) {
        const v = visitor;
        v.t += 1 / 60;
        v.x += v.dir * v.speed;
        if (v.kind === 'ufo') {
          v.y = v.y0 + Math.sin(v.t * 1.6) * 28; // lazy wave
          drawUfo(ctx, v.x, v.y, t, v.speed > 5, v.dir, Math.cos(v.t * 1.6) * 0.18 * v.dir);
        } else {
          v.y = v.y0 + v.tilt * (v.x - (v.dir > 0 ? 0 : w)) * v.dir;
          drawShip(ctx, v.x, v.y, v.dir, 1.15, t, v.tilt);
          if (v.kind === 'convoy') {
            drawShip(ctx, v.x - v.dir * 34, v.y - 14, v.dir, 0.75, t + 1, v.tilt);
            drawShip(ctx, v.x - v.dir * 40, v.y + 12, v.dir, 0.75, t + 2, v.tilt);
          }
        }
        if (v.x < -120 || v.x > w + 120) visitor = null;
      }

      // shockwaves push stars
      for (const wv of waves) wv.r += 9;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].r > Math.max(w, h)) waves.splice(i, 1);

      const near: Star[] = [];
      for (const s of stars) {
        for (const wv of waves) {
          const d = Math.hypot(s.x + s.ox - wv.x, s.y + s.oy - wv.y);
          if (Math.abs(d - wv.r) < 20) {
            const k = (1 - Math.abs(d - wv.r) / 20) * 6 * (0.5 + s.z);
            s.ox += ((s.x + s.ox - wv.x) / (d || 1)) * k;
            s.oy += ((s.y + s.oy - wv.y) / (d || 1)) * k;
          }
        }
        s.ox *= 0.96;
        s.oy *= 0.96;
        s.x += 0.02 + s.z * 0.04;
        if (s.x > w + 5) s.x = -5;
        s.px = s.x + s.ox - m.nx * 40 * s.z;
        s.py = s.y + s.oy - m.ny * 30 * s.z;
        const tw = 0.55 + Math.sin(t * (1 + s.z * 2) + s.seed) * 0.45;
        ctx.globalAlpha = s.a * tw;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.arc(s.px, s.py, s.r, 0, Math.PI * 2);
        ctx.fill();
        if (m.active && Math.hypot(s.px - m.x, s.py - m.y) < 150) near.push(s);
      }
      // constellation around the cursor: its stars light up, joined by fine lines
      for (const s of near) drawGlow(ctx, s.px, s.py, s.r * 0.9, colors[1], (1 - Math.hypot(s.px - m.x, s.py - m.y) / 150) * 0.9);
      if (near.length > 1) {
        ctx.strokeStyle = colors[1];
        ctx.lineWidth = 0.8;
        for (let i = 0; i < near.length; i++) {
          for (let j = i + 1; j < near.length; j++) {
            const d = Math.hypot(near[i].px - near[j].px, near[i].py - near[j].py);
            if (d < 90) {
              ctx.globalAlpha = (1 - d / 90) * 0.6;
              ctx.beginPath();
              ctx.moveTo(near[i].px, near[i].py);
              ctx.lineTo(near[j].px, near[j].py);
              ctx.stroke();
            }
          }
        }
      }
      // the shockwave, bending two colours out of the dark, and the nova at its heart
      for (const wv of waves) {
        const a = Math.max(0, 1 - wv.r / 420) ** 1.6;
        if (a <= 0) continue;
        drawRing(ctx, wv.x, wv.y, wv.r, colors[1], a * 0.55);
        drawRing(ctx, wv.x, wv.y, wv.r * 0.86, colors[2] ?? colors[0], a * 0.3);
      }
      dust = stepBits(dust, 0, 0.955);
      for (const b of dust) {
        const v = Math.hypot(b.vx, b.vy);
        if (v > 0.6) drawStreak(ctx, b.x, b.y, b.vx, b.vy, v * 7, b.r, b.c, b.life);
        else drawGlow(ctx, b.x, b.y, b.r * 0.6, b.c, b.life * (0.6 + Math.sin(t * 14 + b.r * 40) * 0.4));
      }
      for (const n of novae) {
        n.life -= 1 / 42;
        const l = Math.max(0, n.life), e = l * l;
        drawGlow(ctx, n.x, n.y, 10 + (1 - l) * 12, colors[1], e * 0.45);
        drawGlow(ctx, n.x, n.y, 5 * e + 0.5, '#ffffff', l);
        for (let k = 0; k < 4; k++) {
          const a = n.rot + (k * Math.PI) / 2, len = (k % 2 ? 46 : 84) * e;
          drawStreak(ctx, n.x + Math.cos(a) * len, n.y + Math.sin(a) * len, Math.cos(a), Math.sin(a), len, 1.2, '#ffffff', l);
        }
      }
      novae = novae.filter((n) => n.life > 0);

      // the strays, drifting nearer than the stars
      nextStrays -= 1 / 60;
      if (nextStrays <= 0) {
        sendStrays();
        nextStrays = rand(20, 35);
      }
      moveStrays(t, mouse);
      strays = strays.filter((v) => {
        if ((v.wait -= 1 / 60) > 0) return true;
        // a knock wears off: back to an idle drift
        if (Math.abs(v.vx) > 0.8) v.vx *= 0.985;
        if (Math.abs(v.vy) > 0.15) v.vy *= 0.985;
        if (Math.abs(v.vr) > STRAYS[v.k].spin * 1.2) v.vr *= 0.985;
        if (held?.v !== v) {
          if (Math.abs(v.vx) < 0.35 && v.tow <= 0) v.vx += (v.vx < 0 ? -1 : 1) * 0.004; // never left hanging
          v.x += v.vx;
          v.y += v.vy;
        }
        v.rot += v.vr / 60;
        v.awe = Math.max(0, v.awe - 1 / 150);
        drawStray(ctx, v, t);
        return held?.v === v || v.x > -90 && v.x < w + 90 && v.y > -90 && v.y < h + 90;
      });

      // shooting stars
      if (!shoot && Math.random() < 0.006) shoot = { x: rand(0, w * 0.7), y: rand(0, h * 0.4), vx: rand(8, 12), vy: rand(2, 4), life: 1 };
      if (shoot) {
        const s = shoot;
        const a = Math.min(1, s.life * 2, (1 - s.life) * 8);
        drawStreak(ctx, s.x, s.y, s.vx, s.vy, 190, 1.6, colors[1], a * 0.6);
        drawStreak(ctx, s.x, s.y, s.vx, s.vy, 110, 0.9, '#ffffff', a);
        drawGlow(ctx, s.x, s.y, 1.5, '#ffffff', a);
        if (Math.random() < 0.4) dust.push(bit({ x: s.x, y: s.y, vx: s.vx * 0.1, vy: s.vy * 0.1 + 0.2, decay: 0.03, r: 0.7, c: '#ffffff' }));
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.015;
        if (s.life <= 0) shoot = null;
      }

      ctx.globalAlpha = 1;
    },
  };
}
