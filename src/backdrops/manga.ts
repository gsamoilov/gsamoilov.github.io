/**
 * Manga: a page from a black-and-white comic on warm paper.
 * - screentone (halftone dot) sky that gets denser towards the top, like printed shading
 * - an ink line-art rooftop skyline along the bottom (one joined-up row) with screentone shadows, water tanks and
 *   aerials; a hazy toned city further back, a lattice radio tower and a big screentone sun
 * - utility poles with wires strung between them; crows perch on the wires (they fly off if the cursor comes
 *   close, circle, and come back to land), a few ink birds now and then
 * - a few line-art clouds drifting, a rooftop railing in front
 * - line-art petals drifting down; now and then a gust: long wind strokes sweep across, the petals race along
 *   and the wires swing
 * - moving the cursor fast leaves speed lines behind it
 * - click: focus lines burst around the spot, with a little sound effect in katakana
 */
import { badgeEvent, pick, rand, type Effect } from './kit';

const INK = '#1d1a16';
const SFX = ['ドン', 'バン', 'ゴゴゴ', 'キラッ', 'シュッ', 'パッ'];

interface Cloud { x: number; y: number; s: number; speed: number; puffs: [number, number, number][]; toned: boolean; stretch: number }

export default function manga(_colors: string[]): Effect {
  let w = 0, h = 0;
  let layer: HTMLCanvasElement | null = null; // static paper + screentone + skyline
  let clouds: Cloud[] = [];
  // a click: age 0 → 1; rays [angle, length, width]; spikes = the impact star's radii; debris [angle, speed]
  let bursts: { x: number; y: number; age: number; text: string; tilt: number; rays: [number, number, number][]; spikes: number[]; debris: [number, number][] }[] = [];
  let trail: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let birds: { x: number; y: number; dir: number; flap: number; n: number } | null = null;
  let nextBirds = rand(10, 20);
  let caws: { x: number; y: number; age: number; tilt: number }[] = []; // a startled crow says so, in print
  let feathers: { x: number; y: number; vx: number; vy: number; rot: number; life: number }[] = [];
  // a crow sits on a wire (span between two poles, which of the wires, how far along), or flies
  type Crow = { span: number; wire: number; u: number; state: 'perch' | 'fly' | 'land'; x: number; y: number; vx: number; vy: number; flap: number; back: number; bob: number };
  let crows: Crow[] = [];
  let petals: { x: number; y: number; vx: number; rot: number; vr: number; s: number }[] = [];
  // a gust: its front sweeps across the screen; strokes [y, length, offset behind the front, thickness]
  let gust: { x: number; strokes: [number, number, number, number][]; } | null = null;
  let nextGust = rand(6, 10);
  let swing = 0; // how hard the wires are swinging (a gust sets them going)
  let poles: number[] = []; // x of each pole (the first and last are off screen, so wires run edge to edge)
  let poleTop = 0;
  /** A point on a wire: spans hang between poles, each wire a little lower on the crossarms, sagging in the middle. */
  const wirePt = (span: number, wire: number, u: number, t: number) => {
    const d = WIRE_AT[wire], xa = poles[span] + d, xb = poles[span + 1] + d;
    const y0 = poleTop + 4 + wire * 11; // on top of its insulator
    const sag = (xb - xa) * 0.07 + wire * 3 + Math.sin(t * 2.4 + span) * swing * 6;
    return { x: xa + (xb - xa) * u, y: y0 + sag * 4 * u * (1 - u) };
  };
  const WIRES = 3;
  const WIRE_AT = [-16, 16, -9]; // where on each crossarm its wire hangs (px from the pole)
  /** how strongly the passing gust pushes at x (0 to 1): strongest just behind its front */
  const gustAt = (x: number) => (gust && x < gust.x && x > gust.x - 600 ? 1 - (gust.x - x) / 600 : 0);
  const drawCrow = (ctx: CanvasRenderingContext2D, x: number, y: number, flying: boolean, flap: number, dir: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.85;
    if (flying) {
      // body, wedge tail and beak, with a wing swinging either side of it: fingers spread on the way down
      const f = Math.sin(flap), up = f * 11;
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 2.9, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-5, -1.4), ctx.lineTo(-14, -2.2), ctx.lineTo(-13, 0.4), ctx.lineTo(-14, 2.6), ctx.lineTo(-5, 1.6);
      ctx.moveTo(5.5, -3), ctx.quadraticCurveTo(9.6, -3.6, 10, -1.2), ctx.lineTo(14, -0.4), ctx.lineTo(9.6, 0.8), ctx.lineTo(5, 1.6);
      ctx.fill();
      for (const [k, a] of [[0.82, 0.5], [1, 0.95]]) {
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.moveTo(4, -1);
        ctx.quadraticCurveTo(4 + 2 * k, -up * 0.7 * k, -1, -up * 1.35 * k);
        for (let q = 0; q < 4; q++) ctx.lineTo(-4 - q * 2.6, -up * (1.32 - q * 0.2) * k), ctx.lineTo(-3 - q * 2, -up * (1.02 - q * 0.2) * k);
        ctx.lineTo(-5, 0);
        ctx.fill();
      }
    } else {
      // hunched on the wire: a heavy beak, a ragged tail hanging below, feet on the line
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.moveTo(-10, 5);
      ctx.lineTo(-6.4, 4.4);
      ctx.quadraticCurveTo(1.5, 1, 4.6, -4);
      ctx.quadraticCurveTo(6.6, -8, 6, -11.4);
      ctx.lineTo(11.4, -11.6);
      ctx.quadraticCurveTo(9, -14.6, 5.6, -14.8);
      ctx.quadraticCurveTo(2, -17, -0.8, -14);
      ctx.quadraticCurveTo(-3, -10, -5.4, -4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath(), ctx.moveTo(0, 0), ctx.lineTo(0, 2.4), ctx.moveTo(2.4, -1), ctx.lineTo(2.6, 2), ctx.stroke();
      ctx.fillStyle = '#fbf8f1'; // an eye, and the light on its wing
      ctx.beginPath(), ctx.arc(4, -12.4, 0.9, 0, Math.PI * 2), ctx.fill();
      ctx.strokeStyle = '#fbf8f1';
      ctx.lineWidth = 0.7;
      ctx.beginPath(), ctx.moveTo(-3.6, -3), ctx.quadraticCurveTo(-1.6, -7, 0.4, -9), ctx.moveTo(-1.4, -2.4), ctx.quadraticCurveTo(0.6, -5, 2, -7), ctx.stroke();
    }
    ctx.restore();
  };

  /** A tile of halftone dots; `r` is the dot radius relative to the cell. */
  const tone = (ctx: CanvasRenderingContext2D, cell: number, r: number) => {
    const c = document.createElement('canvas');
    c.width = c.height = cell;
    const t = c.getContext('2d')!;
    t.fillStyle = INK;
    t.beginPath();
    t.arc(cell / 2, cell / 2, Math.max(0.3, r * cell), 0, Math.PI * 2);
    t.fill();
    return ctx.createPattern(c, 'repeat')!;
  };

  const buildLayer = () => {
    layer = document.createElement('canvas');
    layer.width = w;
    layer.height = h;
    const g = layer.getContext('2d')!;
    // screentone sky: bands of dots, bigger towards the top, fading out by mid-screen
    const bands = 14;
    for (let i = 0; i < bands; i++) {
      const y0 = (i / bands) * h * 0.55, y1 = ((i + 1) / bands) * h * 0.55;
      const k = 1 - i / bands;
      g.globalAlpha = 0.16;
      g.fillStyle = tone(g, 7, 0.08 + k * 0.28);
      g.fillRect(0, y0, w, y1 - y0 + 1);
    }
    const shade = tone(g, 5, 0.3);
    const base = h - Math.min(70, h * 0.09) + 6; // buildings stand just behind the rooftop railing
    // a big sun, toned, with faint rays like a manga sunburst
    const sx = w * (w > h ? 0.8 : 0.78), sy = h * 0.2, sr = Math.min(w, h) * 0.11;
    g.globalAlpha = 0.14;
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.beginPath();
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 36) {
      g.moveTo(sx + Math.cos(a) * sr * 1.25, sy + Math.sin(a) * sr * 1.25);
      g.lineTo(sx + Math.cos(a) * sr * (2 + (Math.round(a * 11) % 3) * 0.35), sy + Math.sin(a) * sr * (2 + (Math.round(a * 11) % 3) * 0.35));
    }
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = '#f3eee4';
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.clip();
    g.globalAlpha = 0.3;
    g.fillStyle = tone(g, 6, 0.22);
    g.fillRect(sx - sr, sy, sr * 2, sr);
    g.restore();
    g.globalAlpha = 0.55;
    g.lineWidth = 1.6;
    g.beginPath();
    g.arc(sx, sy, sr, 0, Math.PI * 2);
    g.stroke();
    // towering summer clouds behind the city: white, inked along the top, toned and hatched underneath
    for (const [fx, W0, H0] of [[0.2, 0.46, 0.44], [0.62, 0.34, 0.26], [0.98, 0.36, 0.36]]) {
      const cw = Math.max(260, w * W0), ch = h * H0, cx = w * fx, foot = base - h * 0.1;
      // columns of puffs heaped up, highest in the middle
      const puffs: { x: number; y: number; r: number }[] = [], n = 13;
      for (let i = 0; i <= n; i++) {
        const u = i / n, top = ch * Math.sin(u * Math.PI) ** 1.3 * rand(0.6, 1), r0 = cw * 0.075;
        for (let y = 0; y <= top; y += r0 * 0.9) puffs.push({ x: cx + (u - 0.5) * cw * (1 - (y / ch) * 0.4) + rand(-6, 6), y: foot - y, r: r0 * rand(0.75, 1.25) });
      }
      const all = (grow: number, c: string) => {
        g.fillStyle = c;
        g.beginPath();
        for (const p of puffs) g.moveTo(p.x + p.r, p.y), g.arc(p.x, p.y, p.r + grow, 0, Math.PI * 2);
        g.fill();
      };
      g.globalAlpha = 1;
      all(1.3, '#8d877c'); // the inked outline is what's left showing of a slightly bigger, darker cloud
      all(0, '#f8f4eb');
      g.save();
      g.beginPath();
      for (const p of puffs) g.moveTo(p.x + p.r, p.y), g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = shade; // tone, heavier towards the foot
      for (const [k, a] of [[0.5, 0.1], [0.25, 0.14]]) (g.globalAlpha = a), g.fillRect(cx - cw, foot - ch * k, cw * 2, ch);
      g.strokeStyle = INK;
      g.lineWidth = 1.3;
      for (const p of puffs) { // inner curls, here and there
        if (Math.random() > 0.4) continue;
        g.globalAlpha = 0.38;
        g.beginPath();
        g.arc(p.x, p.y, p.r * 0.95, Math.PI * rand(1, 1.2), Math.PI * rand(1.5, 1.85));
        g.stroke();
      }
      g.restore();
    }
    // the far city: taller blocks in light screentone, no ink lines, so it reads as distance
    const far = tone(g, 4, 0.24);
    let fx = -20;
    while (fx < w + 20) {
      const bw = rand(40, 90), bh = rand(h * 0.16, h * 0.34);
      g.globalAlpha = 1;
      g.fillStyle = '#ebe5d8';
      g.fillRect(fx, base - bh, bw, bh);
      g.globalAlpha = 0.22;
      g.fillStyle = far;
      g.fillRect(fx, base - bh, bw, bh);
      g.globalAlpha = 0.18;
      g.fillStyle = INK;
      for (let wy = base - bh + 8; wy < base - 20; wy += 11) for (let wx = fx + 6; wx < fx + bw - 8; wx += 9) if (Math.random() < 0.35) g.fillRect(wx, wy, 3, 4);
      fx += bw;
    }
    // a lattice radio tower in the distance
    const tx = w * (w > h ? 0.6 : 0.86), tb = base - h * 0.1, th = h * 0.5, tw = Math.max(26, th * 0.09);
    g.globalAlpha = 0.45;
    g.strokeStyle = INK;
    g.lineWidth = 1;
    g.beginPath();
    const leg = (k: number) => tw * (1 - k) ** 1.6 + 2; // half-width at height fraction k
    g.moveTo(tx - leg(0), tb);
    g.lineTo(tx - 2, tb - th);
    g.moveTo(tx + leg(0), tb);
    g.lineTo(tx + 2, tb - th);
    for (let k = 0; k < 0.95; k += 0.07) {
      const y = tb - th * k, y2 = tb - th * (k + 0.07);
      g.moveTo(tx - leg(k), y);
      g.lineTo(tx + leg(k + 0.07), y2);
      g.moveTo(tx + leg(k), y);
      g.lineTo(tx - leg(k + 0.07), y2);
      g.moveTo(tx - leg(k), y);
      g.lineTo(tx + leg(k), y);
    }
    g.moveTo(tx, tb - th);
    g.lineTo(tx, tb - th - 24);
    g.stroke();
    g.strokeRect(tx - leg(0.45) - 4, tb - th * 0.45 - 6, (leg(0.45) + 4) * 2, 6); // a viewing deck
    // the near skyline: one joined-up row of line-art buildings with screentone on their shadow sides
    let x = -10;
    const shadow = tone(g, 5, 0.3);
    while (x < w + 20) {
      const bw = rand(50, 120);
      const bh = rand(h * 0.06, h * 0.17);
      const top = base - bh;
      g.globalAlpha = 1;
      g.fillStyle = '#efe9dd';
      g.fillRect(x, top, bw, bh);
      // shadow side: dots plus diagonal hatching
      g.globalAlpha = 0.35;
      g.fillStyle = shadow;
      g.fillRect(x + bw * 0.7, top, bw * 0.3, bh);
      g.save();
      g.beginPath();
      g.rect(x + bw * 0.7, top, bw * 0.3, bh);
      g.clip();
      g.globalAlpha = 0.28;
      g.strokeStyle = INK;
      g.lineWidth = 0.8;
      g.beginPath();
      for (let k = -bh; k < bw; k += 5) {
        g.moveTo(x + bw * 0.7 + k, top);
        g.lineTo(x + bw * 0.7 + k + bh, top + bh);
      }
      g.stroke();
      g.restore();
      g.globalAlpha = 0.6;
      g.strokeStyle = INK;
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(x, base);
      g.lineTo(x, top);
      g.lineTo(x + bw, top);
      g.lineTo(x + bw, base);
      g.stroke();
      if (Math.random() < 0.4) { // spot blacks: a side wall deep in shadow
        g.globalAlpha = 0.8;
        g.fillStyle = INK;
        g.fillRect(x + bw * 0.86, top, bw * 0.14, bh);
        g.globalAlpha = 0.6;
      }
      // a parapet along the roof
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x, top + 4);
      g.lineTo(x + bw, top + 4);
      g.stroke();
      // windows as simple ink rectangles
      for (let wy = top + 12; wy < base - 14; wy += 18) {
        for (let wx = x + 8; wx < x + bw * 0.66 - 8; wx += 16) if (Math.random() < 0.45) {
          if (Math.random() < 0.4) (g.fillStyle = INK), g.fillRect(wx, wy, 8, 10); // a dark room
          else g.strokeRect(wx + 0.5, wy + 0.5, 7, 9);
        }
      }
      // rooftop details: a water tank on legs, an aerial, or a stairwell hut with its door
      const r = Math.random();
      g.beginPath();
      if (r < 0.25) {
        const qx = x + bw * 0.3;
        g.strokeRect(qx, top - 20, 18, 13);
        g.moveTo(qx - 1, top - 20);
        g.quadraticCurveTo(qx + 9, top - 27, qx + 19, top - 20);
        g.moveTo(qx + 3, top - 7);
        g.lineTo(qx + 1, top);
        g.moveTo(qx + 15, top - 7);
        g.lineTo(qx + 17, top);
        g.moveTo(qx + 2, top - 3);
        g.lineTo(qx + 16, top - 3);
      } else if (r < 0.45) {
        g.moveTo(x + bw * 0.5, top);
        g.lineTo(x + bw * 0.5, top - 26);
        g.moveTo(x + bw * 0.5 - 7, top - 18);
        g.lineTo(x + bw * 0.5 + 7, top - 18);
        g.moveTo(x + bw * 0.5 - 4, top - 23);
        g.lineTo(x + bw * 0.5 + 4, top - 23);
      } else if (r < 0.65) {
        const qx = x + bw * 0.15;
        g.rect(qx, top - 14, 22, 14);
        g.rect(qx + 13, top - 10, 5, 10);
      }
      g.stroke();
      x += bw;
    }
    // utility poles behind the railing, every so often; the wires between them are drawn each frame (they swing)
    const gap = Math.max(260, Math.min(420, w / 3));
    const first = rand(-gap * 0.4, gap * 0.2);
    poles = [];
    for (let px = first - gap; px < w + gap; px += gap) poles.push(px + rand(-20, 20));
    poleTop = base - h * 0.42;
    g.globalAlpha = 0.85;
    g.strokeStyle = INK;
    for (const px of poles) {
      g.fillStyle = '#efe9dd';
      g.fillRect(px - 3.5, poleTop, 7, base - poleTop);
      g.globalAlpha = 0.3;
      g.fillStyle = shadow;
      g.fillRect(px + 0.5, poleTop, 3, base - poleTop);
      g.globalAlpha = 0.85;
      g.lineWidth = 1.4;
      g.strokeRect(px - 3.5, poleTop, 7, base - poleTop);
      // crossarms (one per wire) with insulators, and climbing pegs lower down
      g.lineWidth = 1.2;
      for (let k = 0; k < WIRES; k++) {
        const y = poleTop + 10 + k * 11;
        g.strokeRect(px - 20, y - 3, 40, 3);
        g.fillStyle = INK;
        g.fillRect(px + WIRE_AT[k] - 1.5, y - 6, 3, 3);
      }
      g.beginPath();
      for (let y = poleTop + 60; y < base - 30; y += 16) {
        g.moveTo(px - 3.5, y);
        g.lineTo(px - 8, y + 1);
        g.moveTo(px + 3.5, y + 8);
        g.lineTo(px + 8, y + 9);
      }
      g.stroke();
    }
    // a transformer drum on one of them
    const tp = poles.find((px) => px > w * 0.15) ?? poles[1];
    g.fillStyle = '#efe9dd';
    g.fillRect(tp + 4, poleTop + 44, 13, 20);
    g.strokeRect(tp + 4, poleTop + 44, 13, 20);
    g.beginPath();
    g.moveTo(tp + 4, poleTop + 49);
    g.lineTo(tp + 17, poleTop + 49);
    g.stroke();
    // rooftop railing in the foreground
    const ry = h - Math.min(70, h * 0.09);
    g.globalAlpha = 0.85;
    g.fillStyle = '#efe9dd';
    g.fillRect(0, ry, w, h - ry);
    g.globalAlpha = 0.7;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, ry);
    g.lineTo(w, ry);
    g.moveTo(0, ry + 22);
    g.lineTo(w, ry + 22);
    g.stroke();
    g.lineWidth = 1.2;
    g.beginPath();
    for (let px = 12; px < w; px += 26) {
      g.moveTo(px, ry);
      g.lineTo(px, h);
    }
    g.stroke();
    g.globalAlpha = 0.18;
    g.fillStyle = tone(g, 4, 0.3);
    g.fillRect(0, ry + 22, w, h - ry - 22);
  };

  let cloudTone: CanvasPattern | null = null;
  const drawCloud = (ctx: CanvasRenderingContext2D, c: Cloud) => {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, c.stretch); // streaks are squashed flat
    ctx.translate(-c.x, -c.y);
    // fill with paper so the tone behind is hidden, then ink the outline
    ctx.beginPath();
    for (const [dx, dy, r] of c.puffs) {
      ctx.moveTo(c.x + dx * c.s + r * c.s, c.y + dy * c.s);
      ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, Math.PI * 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#efe9dd';
    ctx.fill();
    if (c.toned) {
      // screentone shading on the underside
      cloudTone ??= tone(ctx, 5, 0.3);
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = cloudTone;
      ctx.fillRect(c.x - 200 * c.s, c.y + 2 * c.s, 400 * c.s, 60 * c.s);
      ctx.restore();
    }
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    for (const [dx, dy, r] of c.puffs) {
      ctx.beginPath();
      ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
    }
    // a flat inked base line under the heaps
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    const xs = c.puffs.map(([dx]) => c.x + dx * c.s);
    ctx.moveTo(Math.min(...xs) - 10 * c.s, c.y + 14 * c.s);
    ctx.lineTo(Math.max(...xs) + 10 * c.s, c.y + 14 * c.s);
    ctx.stroke();
    ctx.restore();
  };

  return {
    dev: { Crows: () => (nextBirds = 0), Gust: () => (nextGust = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildLayer();
      // clouds: big cumulus, long flat streaks and small puffs, some shaded with screentone
      const kinds = ['heap', 'streak', 'puff', 'streak'];
      clouds = kinds.map((kind, i) => {
        const n = kind === 'heap' ? 7 : kind === 'streak' ? 6 : 3;
        const puffs: [number, number, number][] = Array.from({ length: n }, (_, k) => {
          const mid = 1 - Math.abs(k - (n - 1) / 2) / ((n + 1) / 2);
          return kind === 'streak'
            ? [(k - (n - 1) / 2) * 30 + rand(-6, 6), rand(-4, 4), rand(10, 16)]
            : [(k - (n - 1) / 2) * 24 + rand(-6, 6), -mid * (kind === 'heap' ? 26 : 8) + rand(-6, 4), rand(14, 22) + mid * (kind === 'heap' ? 14 : 4)];
        });
        return {
          x: (i / kinds.length) * w + rand(-40, 40), y: rand(h * 0.08, h * 0.32), s: kind === 'puff' ? rand(0.6, 0.9) : rand(0.9, 1.5),
          speed: rand(0.03, 0.09), puffs, toned: Math.random() < 0.4, stretch: kind === 'streak' ? 0.55 : 1,
        };
      });
      // crows along the wires (only on spans you can see)
      const seen = poles.slice(0, -1).map((_, i) => i).filter((i) => poles[i + 1] > 30 && poles[i] < w - 30);
      crows = Array.from({ length: w < 700 ? 4 : 7 }, () => {
        const c: Crow = { span: pick(seen), wire: Math.floor(rand(0, WIRES)), u: rand(0.15, 0.85), state: 'perch', x: 0, y: 0, vx: 0, vy: 0, flap: 0, back: 0, bob: 0 };
        const p = wirePt(c.span, c.wire, c.u, 0);
        return Object.assign(c, p);
      });
      petals = Array.from({ length: Math.min(18, Math.round(w / 80)) }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(0.2, 0.6), rot: rand(0, 6.28), vr: rand(-0.03, 0.03), s: rand(3, 5) }));
    },
    click(x, y) {
      bursts.push({
        x, y, age: 0, text: pick(SFX), tilt: rand(-0.22, 0.08),
        rays: Array.from({ length: 44 }, (_, i) => [(i / 44) * Math.PI * 2 + rand(-0.04, 0.04), rand(50, 110), rand(1, 3.4)]),
        spikes: Array.from({ length: 14 }, (_, i) => (i % 2 ? rand(0.45, 0.6) : rand(0.9, 1.1))),
        debris: Array.from({ length: 6 }, () => [rand(0, Math.PI * 2), rand(0.7, 1.3)]),
      });
    },
    frame({ ctx, t, mouse: m, home }) {
      if (layer) {
        ctx.globalAlpha = 1;
        ctx.drawImage(layer, 0, 0, w, h);
      }
      for (const c of clouds) {
        c.x += c.speed;
        if (c.x - 120 * c.s > w) c.x = -120 * c.s;
        drawCloud(ctx, c);
      }

      // ink birds
      nextBirds -= 1 / 60;
      if (!birds && nextBirds <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        birds = { x: dir > 0 ? -40 : w + 40, y: rand(h * 0.12, h * 0.4), dir, flap: 0, n: 2 + Math.floor(rand(0, 3)) };
        nextBirds = rand(25, 45);
      }
      if (birds) {
        const b = birds;
        b.x += b.dir * 1.2;
        b.flap += 0.14;
        for (let i = 0; i < b.n; i++) drawCrow(ctx, b.x - b.dir * i * 38, b.y + (i % 2) * 18 + i * 5 + Math.sin(b.flap * 0.5 + i) * 3, true, b.flap + i * 1.3, b.dir);
        if (b.x < -200 || b.x > w + 200) birds = null;
      }

      // the wires, swinging a little after a gust
      swing *= 0.995;
      ctx.globalAlpha = 0.6;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let sp = 0; sp < poles.length - 1; sp++) {
        for (let k = 0; k < WIRES; k++) {
          for (let n = 0; n <= 8; n++) {
            const p = wirePt(sp, k, n / 8, t);
            if (n) ctx.lineTo(p.x, p.y);
            else ctx.moveTo(p.x, p.y);
          }
        }
      }
      ctx.stroke();

      // crows on the wires: get close and they take off, circle round, and later glide back down to land
      for (const c of crows) {
        if (c.state === 'perch') {
          const p = wirePt(c.span, c.wire, c.u, t);
          c.x = p.x;
          c.y = p.y;
          c.bob = Math.max(0, c.bob - 1 / 30);
          if (m.active && Math.hypot(m.x - c.x, m.y - c.y) < 90) {
            c.state = 'fly';
            c.vx = (c.x < m.x ? -1 : 1) * rand(2, 3);
            c.vy = -rand(1.8, 2.6);
            c.back = rand(5, 10);
            if (caws.length < 4) caws.push({ x: c.x + rand(-6, 6), y: c.y - 24, age: 0, tilt: rand(-0.3, 0.3) });
            for (let q = 0; q < 2; q++) feathers.push({ x: c.x, y: c.y - 6, vx: rand(-1, 1), vy: rand(-0.6, 0.2), rot: rand(0, 6), life: 1 });
          }
          drawCrow(ctx, c.x, c.y + Math.sin(c.bob * 9) * c.bob * 3, false, 0, c.u > 0.5 ? -1 : 1);
          continue;
        }
        c.flap += c.state === 'land' ? 0.12 : 0.3;
        if (c.state === 'fly') {
          c.back -= 1 / 60;
          c.x += c.vx;
          c.y += c.vy;
          c.vy = Math.max(-2.5, c.vy - 0.01);
          if (c.back <= 0) {
            // pick a free spot on a wire you can see and head for it
            const seen = poles.slice(0, -1).map((_, i) => i).filter((i) => poles[i + 1] > 30 && poles[i] < w - 30);
            Object.assign(c, { state: 'land', span: pick(seen), wire: Math.floor(rand(0, WIRES)), u: rand(0.15, 0.85) });
            if (c.x < -30 || c.x > w + 30 || c.y < -30) Object.assign(c, { x: c.x < w / 2 ? -20 : w + 20, y: rand(h * 0.1, h * 0.3) });
          }
        } else {
          const p = wirePt(c.span, c.wire, c.u, t);
          const dx = p.x - c.x, dy = p.y - c.y, d = Math.hypot(dx, dy);
          const sp = Math.min(3, 0.6 + d * 0.02); // slows as it comes in
          c.vx += ((dx / (d || 1)) * sp - c.vx) * 0.08;
          c.vy += ((dy / (d || 1)) * sp - c.vy) * 0.08;
          c.x += c.vx;
          c.y += c.vy;
          if (d < 3) Object.assign(c, { state: 'perch', bob: 1 }); // a little bounce on the wire as it lands
        }
        if (c.x > -30 && c.x < w + 30 && c.y > -30) drawCrow(ctx, c.x, c.y, true, c.flap, Math.sign(c.vx) || 1);
      }

      ctx.fillStyle = INK;
      for (const f of feathers) {
        f.life -= 1 / 170;
        f.x += f.vx + Math.sin(t * 2.6 + f.rot) * 0.9;
        f.y += f.vy;
        f.vy = Math.min(0.8, f.vy + 0.03);
        f.vx = f.vx * 0.97 + gustAt(f.x) * 0.6;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot + Math.sin(t * 2.6 + f.rot) * 0.7);
        ctx.globalAlpha = Math.min(1, f.life * 4) * 0.85;
        ctx.beginPath();
        ctx.ellipse(0, 0, 5, 1.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      feathers = feathers.filter((f) => f.life > 0);
      ctx.font = '900 17px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      for (const k of caws) {
        k.age += 1 / 60;
        const p = Math.min(1, k.age * 9);
        ctx.save();
        ctx.translate(k.x, k.y - k.age * 14);
        ctx.rotate(k.tilt);
        ctx.scale(0.5 + p * 0.5, 0.5 + p * 0.5);
        ctx.globalAlpha = Math.min(1, (1 - k.age) * 4);
        ctx.strokeStyle = '#fbf8f1';
        ctx.lineWidth = 5;
        ctx.strokeText('カァ', 0, 0);
        ctx.fillStyle = INK;
        ctx.fillText('カァ', 0, 0);
        ctx.restore();
      }
      caws = caws.filter((k) => k.age < 1);
      ctx.globalAlpha = 1;

      // every crow up in the air at once
      if (home && crows.length >= 3 && crows.every((c) => c.state === 'fly')) badgeEvent('scatter');

      // line-art petals
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      for (const pt of petals) {
        pt.x += pt.vx + gustAt(pt.x) * 7 + Math.sin(t + pt.s) * 0.2;
        pt.y += 0.4 - gustAt(pt.x) * 0.6;
        pt.rot += pt.vr;
        if (pt.y > h + 10 || pt.x > w + 10) {
          pt.x = rand(-20, w * 0.8);
          pt.y = -10;
        }
        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        ctx.scale(1, Math.abs(Math.sin(t * 1.5 + pt.s)) * 0.6 + 0.4);
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#fbf8f1';
        ctx.beginPath();
        ctx.moveTo(0, -pt.s);
        ctx.quadraticCurveTo(pt.s * 0.9, 0, 0, pt.s);
        ctx.quadraticCurveTo(-pt.s * 0.9, 0, 0, -pt.s);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // a gust of wind now and then: long tapered strokes sweep across with curls at their heads
      nextGust -= 1 / 60;
      if (!gust && nextGust <= 0) {
        const y0 = rand(h * 0.15, h * 0.5);
        gust = { x: -100, strokes: Array.from({ length: 7 }, (_, i) => [y0 + i * rand(12, 22), rand(180, 420), rand(0, 160), rand(1.2, 2.6)]) };
        nextGust = rand(14, 24);
        swing = 1;
      }
      if (gust) {
        gust.x += 14;
        ctx.fillStyle = INK;
        ctx.strokeStyle = INK;
        for (const [y, len, off, th] of gust.strokes) {
          const hx = gust.x - off, tx = hx - len;
          const wave = (x: number) => y + Math.sin(x * 0.012 + y) * 10;
          ctx.globalAlpha = 0.5;
          // a tapered ribbon: thin at the tail, thickest near the head
          ctx.beginPath();
          for (let x = tx; x <= hx; x += 12) ctx.lineTo(x, wave(x) - th * ((x - tx) / len));
          for (let x = hx; x >= tx; x -= 12) ctx.lineTo(x, wave(x) + th * ((x - tx) / len) * 0.4);
          ctx.closePath();
          ctx.fill();
          // the curl at its head
          ctx.lineWidth = th * 0.8;
          ctx.beginPath();
          ctx.arc(hx + 6, wave(hx) - 8, 8, Math.PI * 0.5, Math.PI * 2.1);
          ctx.stroke();
        }
        if (gust.x - 600 > w) gust = null;
      }

      // speed lines behind a fast cursor
      const sp = Math.hypot(m.vx, m.vy);
      if (m.active && sp > 6 && Math.random() < 0.5) trail.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy, life: 1 });
      ctx.strokeStyle = INK;
      for (let i = trail.length - 1; i >= 0; i--) {
        const s = trail[i];
        s.life -= 0.06;
        if (s.life <= 0) {
          trail.splice(i, 1);
          continue;
        }
        const len = Math.min(80, Math.hypot(s.vx, s.vy) * 4);
        const nx = s.vx / (Math.hypot(s.vx, s.vy) || 1), ny = s.vy / (Math.hypot(s.vx, s.vy) || 1);
        ctx.globalAlpha = s.life * 0.5;
        ctx.lineWidth = 1.2;
        for (const off of [-8, 0, 8]) {
          const ox = -ny * off, oy = nx * off;
          const l = len * (1 - Math.abs(off) / 24); // outer lines a bit shorter
          ctx.beginPath();
          ctx.moveTo(s.x + ox - nx * 10, s.y + oy - ny * 10);
          ctx.lineTo(s.x + ox - nx * (10 + l), s.y + oy - ny * (10 + l));
          ctx.stroke();
        }
      }

      // click: focus lines snap in towards the spot, a white impact star pops, the sound effect bounces in, ink
      // flecks fly out, then it all fades
      const outQ = (p: number) => 1 - (1 - p) ** 3;
      const backOut = (p: number) => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.age += 1 / 54; // about 0.9 s
        if (b.age >= 1) {
          bursts.splice(i, 1);
          continue;
        }
        const fade = b.age < 0.7 ? 1 : 1 - (b.age - 0.7) / 0.3;
        const inP = outQ(Math.min(1, b.age / 0.28));
        // focus lines: long tapered strokes that close in from outside, the gap round the spot opening a little
        ctx.globalAlpha = fade * 0.8;
        ctx.fillStyle = INK;
        for (const [a, len, wid] of b.rays) {
          const r0 = 34 + outQ(b.age) * 26, r1 = r0 + len * (0.35 + 0.65 * inP) + 60 * (1 - inP);
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(a - 0.006 * wid) * r1, b.y + Math.sin(a - 0.006 * wid) * r1);
          ctx.lineTo(b.x + Math.cos(a + 0.006 * wid) * r1, b.y + Math.sin(a + 0.006 * wid) * r1);
          ctx.lineTo(b.x + Math.cos(a) * r0, b.y + Math.sin(a) * r0);
          ctx.fill();
        }
        // ink flecks
        ctx.strokeStyle = INK;
        ctx.lineCap = 'round';
        ctx.lineWidth = 2.4;
        for (const [a, sp] of b.debris) {
          const d = 30 + outQ(b.age) * 70 * sp;
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d);
          ctx.lineTo(b.x + Math.cos(a) * (d + 7), b.y + Math.sin(a) * (d + 7));
          ctx.stroke();
        }
        // the impact star: white, ink-edged, popping past full size and settling
        ctx.globalAlpha = fade;
        const pop = backOut(Math.min(1, b.age / 0.22));
        const R = 46 * pop;
        ctx.beginPath();
        b.spikes.forEach((k, n) => {
          const a = (n / b.spikes.length) * Math.PI * 2 + b.tilt;
          const px = b.x + Math.cos(a) * R * k * 1.35, py = b.y - 4 + Math.sin(a) * R * k;
          if (n) ctx.lineTo(px, py);
          else ctx.moveTo(px, py);
        });
        ctx.closePath();
        ctx.fillStyle = '#fbf8f1';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'miter';
        ctx.stroke();
        // SFX lettering: bounces in with a little shake, a hard ink shadow, then white with a thick ink outline
        ctx.save();
        const shake = b.age < 0.18 ? (1 - b.age / 0.18) * 3 : 0;
        ctx.translate(b.x + rand(-shake, shake), b.y - 4 + rand(-shake, shake));
        ctx.rotate(b.tilt);
        const sc = 0.4 + 0.75 * backOut(Math.min(1, b.age / 0.2));
        ctx.scale(sc, sc);
        ctx.font = '900 32px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 7;
        ctx.strokeStyle = INK;
        ctx.fillStyle = INK;
        ctx.strokeText(b.text, 3, 3);
        ctx.fillText(b.text, 3, 3);
        ctx.strokeText(b.text, 0, 0);
        ctx.fillStyle = '#fbf8f1';
        ctx.fillText(b.text, 0, 0);
        ctx.restore();
      }
      ctx.lineCap = 'butt';
      ctx.globalAlpha = 1;
      void t;
    },
  };
}
