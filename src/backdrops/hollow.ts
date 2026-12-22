/**
 * Hollow: a forgotten underground city in the rain (deep blue, pale white, soul blue).
 * - layers of tall gothic spires and arches in blue silhouette, rain falling through the shafts of light
 * - lantern posts with glowing glass globes; little glowing bugs drift around them (and follow the cursor a bit)
 * - thorny vines curling up from the corners; a small bench on the left with a soft light: a place to rest
 * - click: pale soul wisps rush in to the spot and burst outwards
 */
import { badgeEvent, rand, type Effect, drawGlow, drawRing, drawStreak, drawHaze, haze, layer, put, type Layer } from './kit';

export default function hollow(colors: string[]): Effect {
  const [soul, pale] = colors;
  let w = 0, h = 0;
  let city: Layer | null = null, shine: Layer | null = null;
  let fog: HTMLCanvasElement | null = null;
  let rain: { x: number; y: number; l: number; s: number }[] = [];
  let lamps: { x: number; y: number; seed: number }[] = [];
  let bugs: { x: number; y: number; vx: number; vy: number; home: number; seed: number }[] = [];
  let motes: { x: number; y: number; s: number }[] = [];
  let focus: { x: number; y: number; age: number }[] = []; // where a click's wisps are gathering
  let wisps: { x: number; y: number; tx: number; ty: number; vx: number; vy: number; life: number; phase: 'in' | 'out' }[] = [];
  const ground = () => h - Math.max(40, h * 0.07);

  const buildCity = () => {
    city = layer(w, h, () => {});
    const g = city.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#060a16');
    bg.addColorStop(1, '#0d1a2e');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    // shafts of pale light from high up
    for (const fx of [0.25, 0.6, 0.85]) {
      const lg = g.createLinearGradient(w * fx, 0, w * fx + 80, h);
      lg.addColorStop(0, 'rgba(160,200,240,0.09)');
      lg.addColorStop(1, 'rgba(160,200,240,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(w * fx - 30, 0);
      g.lineTo(w * fx + 30, 0);
      g.lineTo(w * fx + 160, h);
      g.lineTo(w * fx + 40, h);
      g.closePath();
      g.fill();
    }
    // the city: four depths of gothic towers, from hazy and pale to near black, with mist lying between them
    const depths: [string, string, number, number, number][] = [ // body, lit edge, share of the height, width, mist after
      ['#22385a', 'rgba(190,220,250,.16)', 0.72, 0.8, 0.3], ['#182a47', 'rgba(180,215,250,.18)', 0.58, 1.05, 0.26], ['#0f1c33', 'rgba(170,210,250,.2)', 0.44, 1.4, 0.2], ['#091220', 'rgba(170,210,250,.16)', 0.3, 1.8, 0.1],
    ];
    depths.forEach(([body, edge, tall, scale, fogA], d) => {
      let x = rand(-40, 0);
      while (x < w + 30) {
        const bw = rand(24, 58) * scale, bh = h * tall * rand(0.45, 1.05), top = ground() - bh, mid = x + bw / 2, roof = bw * rand(1.1, 2.1), kind = rand(0, 1);
        g.fillStyle = body;
        g.fillRect(x, top, bw, bh + 5);
        g.fillRect(x - 3, top, bw + 6, 3 * scale); // cornice
        g.beginPath();
        if (kind < 0.55) { // a concave spire, with little pinnacles at its corners
          g.moveTo(x - 3, top);
          g.quadraticCurveTo(mid - bw * 0.12, top - roof * 0.3, mid, top - roof);
          g.quadraticCurveTo(mid + bw * 0.12, top - roof * 0.3, x + bw + 3, top);
          for (const px of [x, x + bw]) {
            g.moveTo(px - 3 * scale, top + 2);
            g.lineTo(px, top - bw * 0.42);
            g.lineTo(px + 3 * scale, top + 2);
          }
        } else if (kind < 0.8) { // an onion dome
          g.moveTo(x, top);
          g.bezierCurveTo(x - bw * 0.22, top - bw * 0.5, mid - 2, top - bw * 0.55, mid, top - bw * 1.05);
          g.bezierCurveTo(mid + 2, top - bw * 0.55, x + bw * 1.22, top - bw * 0.5, x + bw, top);
        } else { // a gable, broken off on one side
          g.moveTo(x, top);
          g.lineTo(x + bw * 0.38, top - bw * 0.95);
          g.lineTo(x + bw * 0.5, top - bw * 0.6);
          g.lineTo(x + bw * 0.62, top - bw * 0.7);
          g.lineTo(x + bw, top);
        }
        g.fill();
        g.fillRect(mid - 0.8, top - (kind < 0.55 ? roof : bw) - 10 * scale, 1.6, 12 * scale); // finial
        // light from above catches one edge; the far side falls into shadow
        g.fillStyle = edge;
        g.fillRect(x, top, 1.4, bh);
        g.fillRect(x - 3, top, bw + 6, 1.2);
        g.fillStyle = 'rgba(2,5,12,.3)';
        g.fillRect(x + bw * 0.68, top + 3, bw * 0.32, bh);
        // tall pointed windows, a few of them lit
        const cols = bw > 60 ? 2 : 1;
        for (let wy = top + 16 * scale; wy < ground() - 24; wy += 30 * scale) {
          for (let q = 0; q < cols; q++) {
            if (Math.random() < 0.3) continue;
            const wx = x + (bw * (q + 1)) / (cols + 1), ww = 3 * scale, wh = 13 * scale, lit = Math.random() < 0.13;
            if (lit) drawGlow(g, wx, wy + wh / 2, 2.6 * scale, '#cfe8ff', 0.4);
            g.globalAlpha = 1;
            g.fillStyle = lit ? 'rgba(226,242,255,.85)' : 'rgba(150,195,240,.13)';
            g.beginPath();
            g.moveTo(wx - ww, wy + wh);
            g.lineTo(wx - ww, wy + ww);
            g.quadraticCurveTo(wx - ww * 0.6, wy, wx, wy - ww);
            g.quadraticCurveTo(wx + ww * 0.6, wy, wx + ww, wy + ww);
            g.lineTo(wx + ww, wy + wh);
            g.fill();
          }
        }
        // now and then a covered bridge over to the next tower
        if (d > 0 && Math.random() < 0.3) {
          const by = top + bh * rand(0.25, 0.5), len = bw * rand(1, 1.6);
          g.fillStyle = body;
          g.fillRect(x + bw, by, len, 5 * scale);
          g.beginPath();
          for (let a = 0; a < 3; a++) g.arc(x + bw + (len * (a + 0.5)) / 3, by + 12 * scale, len / 6, Math.PI, 0);
          g.lineTo(x + bw + len, by + 4 * scale);
          g.lineTo(x + bw, by + 4 * scale);
          g.fill();
        }
        x += bw + rand(6, 46) * (d === 3 ? 2.4 : 1);
      }
      const m = g.createLinearGradient(0, h * 0.35, 0, ground());
      m.addColorStop(0, 'rgba(96,142,196,0)');
      m.addColorStop(1, `rgba(96,142,196,${fogA})`);
      g.fillStyle = m;
      g.fillRect(0, h * 0.35, w, ground() - h * 0.35);
    });
    // ground and the bench (left): stone floor, a small bench with a light above it
    g.fillStyle = '#060b15';
    g.fillRect(0, ground(), w, h - ground());
    street(g);
  };

  /** The street's foreground (painted once with the city): a worn kerb and flagstones, rain puddles, a
   *  wrought-iron railing with gaps (it parts round the bench), broken pillars, rubble and grass tufts. */
  const street = (g: CanvasRenderingContext2D) => {
    const gy = ground(), s = Math.max(0.7, Math.min(1.15, w / 800));
    const benchX = w * (w > h ? 0.12 : 0.18);
    const dark = '#04070e';
    g.fillStyle = 'rgba(154,190,230,0.08)'; // the kerb's lit edge
    g.fillRect(0, gy, w, 1.5);
    g.fillStyle = 'rgba(0,0,0,0.35)'; // flagstone seams
    for (let x = rand(0, 40); x < w; x += rand(38, 70)) g.fillRect(x, gy + 2, 1.5, h - gy);
    g.fillRect(0, gy + (h - gy) * 0.45, w, 1);
    for (let i = 0; i < Math.round(w / 260); i++) { // puddles catching the light
      const px = rand(0, w), pw = rand(30, 80);
      const pg = g.createRadialGradient(px, gy + 8, 0, px, gy + 8, pw);
      pg.addColorStop(0, 'rgba(170,210,250,0.10)');
      pg.addColorStop(1, 'rgba(170,210,250,0)');
      g.fillStyle = pg;
      g.beginPath();
      g.ellipse(px, gy + 8, pw, 4, 0, 0, Math.PI * 2);
      g.fill();
    }
    // the railing: a top rail, bars with spear tips, a scroll now and then; broken in places
    const rh = 34 * s;
    g.strokeStyle = dark;
    g.fillStyle = dark;
    let x = 0;
    while (x < w) {
      const len = rand(120, 300);
      const end = Math.min(w, x + len);
      const gap = (a: number) => Math.abs(a - benchX) < 110 * s;
      g.lineWidth = 2.5;
      g.beginPath();
      let on = false;
      for (let bx = x; bx <= end; bx += 4) {
        const at = !gap(bx);
        if (at && !on) g.moveTo(bx, gy - rh), (on = true);
        else if (at) g.lineTo(bx, gy - rh + Math.sin(bx * 0.01) * 0.5);
        else on = false;
      }
      g.stroke();
      g.lineWidth = 1.6;
      for (let bx = x; bx <= end; bx += 11 * s) {
        if (gap(bx)) continue;
        g.beginPath();
        g.moveTo(bx, gy);
        g.lineTo(bx, gy - rh - 6 * s);
        g.stroke();
        g.beginPath(); // spear tip
        g.moveTo(bx - 2.5 * s, gy - rh - 5 * s);
        g.lineTo(bx, gy - rh - 11 * s);
        g.lineTo(bx + 2.5 * s, gy - rh - 5 * s);
        g.fill();
      }
      x = end + (Math.random() < 0.5 ? rand(40, 140) : 0); // a missing stretch
    }
    // broken pillars and rubble
    for (let i = 0; i < Math.max(2, Math.round(w / 500)); i++) {
      let px = rand(w * 0.3, w * 0.95);
      if (Math.abs(px - benchX) < 160 * s) px += 220 * s;
      const pw = rand(16, 24) * s, ph = rand(50, 110) * s;
      g.fillStyle = dark;
      g.beginPath();
      g.moveTo(px - pw / 2 - 4 * s, gy);
      g.lineTo(px - pw / 2, gy - ph);
      g.lineTo(px - pw * 0.1, gy - ph - rand(6, 16) * s); // a jagged, snapped top
      g.lineTo(px + pw * 0.15, gy - ph + 5 * s);
      g.lineTo(px + pw / 2, gy - ph - rand(0, 8) * s);
      g.lineTo(px + pw / 2 + 4 * s, gy);
      g.fill();
      g.fillStyle = 'rgba(154,190,230,0.10)'; // rain-lit edge
      g.fillRect(px - pw / 2, gy - ph, 1.5, ph);
    }
    for (let i = 0; i < Math.round(w / 45); i++) {
      const rx = rand(0, w);
      if (Math.abs(rx - benchX) < 80 * s) continue;
      g.fillStyle = dark;
      if (Math.random() < 0.55) { // rubble
        g.beginPath();
        g.ellipse(rx, gy + 1, rand(4, 12) * s, rand(2, 6) * s, 0, Math.PI, 0);
        g.fill();
      } else { // a grass tuft
        g.lineWidth = 1.4;
        g.beginPath();
        for (let k = -2; k <= 2; k++) {
          g.moveTo(rx + k * 2, gy + 1);
          g.quadraticCurveTo(rx + k * 3, gy - 6 * s, rx + k * 5 + rand(-2, 2), gy - rand(8, 14) * s);
        }
        g.strokeStyle = dark;
        g.stroke();
      }
    }
  };

  /** A thorny vine curling up from a corner. */
  const vine = (ctx: CanvasRenderingContext2D, x0: number, dir: number, t: number) => {
    ctx.strokeStyle = '#04070e';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    let x = x0, y = h;
    ctx.moveTo(x, y);
    const pts: [number, number][] = [];
    for (let i = 1; i <= 8; i++) {
      x = x0 + dir * (i * 14 + Math.sin(i * 1.3 + t * 0.4) * 10);
      y = h - i * h * 0.04;
      ctx.lineTo(x, y);
      pts.push([x, y]);
    }
    ctx.stroke();
    ctx.fillStyle = '#04070e';
    for (const [px, py] of pts) {
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + s * 11, py - 4);
        ctx.lineTo(px + s * 2, py + 3);
        ctx.fill();
      }
    }
  };

  /** The bench: pale wrought iron, a slatted seat, an arched back filled with scrolled hearts, curled arms and
   *  curved legs, and a little glowing orb on a post at each end. */
  const bench = (ctx: CanvasRenderingContext2D, t: number) => {
    const bx = w * (w > h ? 0.12 : 0.18), by = ground();
    const s = Math.max(0.7, Math.min(1.15, w / 800));
    const X = (x: number) => bx + x * s, Y = (y: number) => by + y * s;
    const lg = ctx.createRadialGradient(bx, by - 30 * s, 0, bx, by - 30 * s, 130 * s);
    lg.addColorStop(0, `rgba(230,240,255,${0.13 + Math.sin(t * 1.2) * 0.03})`);
    lg.addColorStop(1, 'rgba(230,240,255,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(bx - 140 * s, by - 170 * s, 280 * s, 180 * s);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // posts with their orbs
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#6f7f96';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.moveTo(X(side * 74), Y(0));
      ctx.lineTo(X(side * 74), Y(-70));
      ctx.moveTo(X(side * 70), Y(0));
      ctx.lineTo(X(side * 78), Y(0));
      ctx.stroke();
      const pulse = 0.8 + Math.sin(t * 1.6 + side) * 0.2;
      const og = ctx.createRadialGradient(X(side * 74), Y(-76), 0, X(side * 74), Y(-76), 22 * s);
      og.addColorStop(0, `rgba(235,245,255,${0.55 * pulse})`);
      og.addColorStop(1, 'rgba(235,245,255,0)');
      ctx.fillStyle = og;
      ctx.fillRect(X(side * 74) - 22 * s, Y(-76) - 22 * s, 44 * s, 44 * s);
      ctx.fillStyle = '#eef4ff';
      ctx.beginPath();
      ctx.arc(X(side * 74), Y(-76), 4.5 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#c7d3e3';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    // legs: curving out to the floor, each ending in a little curl
    for (const side of [-1, 1]) {
      ctx.moveTo(X(side * 40), Y(-18));
      ctx.bezierCurveTo(X(side * 44), Y(-10), X(side * 50), Y(-6), X(side * 50), Y(-2));
      ctx.arc(X(side * 47.5), Y(-2), 2.5 * s, side > 0 ? 0 : Math.PI, side > 0 ? Math.PI * 0.9 : Math.PI * 0.1, side < 0);
      ctx.moveTo(X(side * 30), Y(-18));
      ctx.bezierCurveTo(X(side * 30), Y(-10), X(side * 26), Y(-5), X(side * 24), Y(-1));
    }
    // the back: side posts and an arched top rail
    ctx.moveTo(X(-46), Y(-20));
    ctx.lineTo(X(-46), Y(-46));
    ctx.quadraticCurveTo(X(0), Y(-64), X(46), Y(-46));
    ctx.lineTo(X(46), Y(-20));
    ctx.moveTo(X(-46), Y(-25));
    ctx.lineTo(X(46), Y(-25));
    // arms: a scroll from the back post out over the seat end, curling down
    for (const side of [-1, 1]) {
      ctx.moveTo(X(side * 46), Y(-38));
      ctx.bezierCurveTo(X(side * 58), Y(-40), X(side * 62), Y(-30), X(side * 56), Y(-24));
      ctx.arc(X(side * 53.5), Y(-26), 3 * s, side > 0 ? 0.6 : Math.PI - 0.6, side > 0 ? Math.PI * 1.6 : -Math.PI * 0.6, side < 0);
    }
    ctx.stroke();
    // the back: a woven lattice of flat iron strips on the diagonals, each crossing alternately over and under,
    // inside the arched frame
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(X(-45), Y(-26));
    ctx.lineTo(X(-45), Y(-46));
    ctx.quadraticCurveTo(X(0), Y(-63), X(45), Y(-46));
    ctx.lineTo(X(45), Y(-26));
    ctx.closePath();
    ctx.clip();
    const STEP = 7, strip = (x0: number, d: number, from: number, to: number, under: boolean) => {
      // a strip along the diagonal x = x0 + d·(y + 26), between two heights (local units)
      ctx.beginPath();
      ctx.moveTo(X(x0 + d * (from + 26)), Y(from));
      ctx.lineTo(X(x0 + d * (to + 26)), Y(to));
      if (under) return;
      ctx.strokeStyle = '#1a2230'; // a dark edge so the strip on top reads as lying over the other
      ctx.lineWidth = 3.4 * s;
      ctx.stroke();
      ctx.strokeStyle = '#c7d3e3';
      ctx.lineWidth = 1.8 * s;
      ctx.stroke();
    };
    ctx.lineCap = 'butt';
    ctx.strokeStyle = '#a9b7ca';
    ctx.lineWidth = 1.8 * s;
    // all strips first (the "under" layer)...
    for (let x0 = -80; x0 <= 80; x0 += STEP) for (const d of [1, -1]) {
      strip(x0, d, -64, -26, true);
      ctx.stroke();
    }
    // ...then, at every crossing, a short piece of one strip redrawn on top: / over \ and \ over / in turn
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
      // the "/" strip x = a + (y+26) and the "\" strip x = b - (y+26) cross at y+26 = (b-a)/2
      const a = i * STEP, bq = j * STEP, yy = (bq - a) / 2 - 26;
      if (yy > -26 || yy < -64) continue;
      const over = (i + j) % 2 === 0;
      strip(over ? a : bq, over ? 1 : -1, yy - 2.2, yy + 2.2, false);
    }
    ctx.restore();
    ctx.lineCap = 'round';
    // the frame again on top of the weave's ends
    ctx.strokeStyle = '#c7d3e3';
    ctx.lineWidth = 2.2 * s;
    ctx.beginPath();
    ctx.moveTo(X(-46), Y(-20));
    ctx.lineTo(X(-46), Y(-46));
    ctx.quadraticCurveTo(X(0), Y(-64), X(46), Y(-46));
    ctx.lineTo(X(46), Y(-20));
    ctx.moveTo(X(-46), Y(-25));
    ctx.lineTo(X(46), Y(-25));
    ctx.stroke();
    // the seat: slats with a lighter front edge
    ctx.fillStyle = '#8fa0b8';
    ctx.fillRect(X(-50), Y(-21), 100 * s, 5 * s);
    ctx.fillStyle = '#c7d3e3';
    ctx.fillRect(X(-50), Y(-21), 100 * s, 2 * s);
    ctx.fillStyle = '#5d6c82';
    for (let x = -40; x < 50; x += 12) ctx.fillRect(X(x), Y(-19), 1 * s, 3 * s);
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildCity();
      fog = haze(256, 72, 3, '#7fa9d6', 0.44, 0.85);
      shine = layer(140, h - ground(), (g) => {
        for (let y = 2; y < h - ground(); y += 4) {
          const k = y / (h - ground()), W = 16 + k * 40 + rand(-6, 6), gr = g.createLinearGradient(70 - W, 0, 70 + W, 0);
          gr.addColorStop(0, 'rgba(190,225,255,0)');
          gr.addColorStop(0.5, `rgba(214,236,255,${0.55 * (1 - k)})`);
          gr.addColorStop(1, 'rgba(190,225,255,0)');
          g.fillStyle = gr;
          g.fillRect(70 - W, y, W * 2, 2);
        }
      });
      rain = Array.from({ length: Math.min(160, Math.round((w * h) / 8000)) }, () => ({ x: rand(0, w), y: rand(0, h), l: rand(10, 22), s: rand(8, 14) }));
      const n = Math.max(2, Math.round(w / 420));
      lamps = Array.from({ length: n }, (_, i) => ({ x: (w * (i + 0.5)) / n + rand(-30, 30), y: ground() - rand(h * 0.18, h * 0.26), seed: rand(0, 10) }));
      bugs = Array.from({ length: n * 4 }, (_, i) => ({ x: lamps[i % n].x + rand(-30, 30), y: lamps[i % n].y + rand(-30, 30), vx: 0, vy: 0, home: i % n, seed: rand(0, 10) }));
      motes = Array.from({ length: 40 }, () => ({ x: rand(0, w), y: rand(0, h), s: rand(0.2, 0.5) }));
    },
    click(x, y) {
      // sit on the bench
      const bx = w * (w > h ? 0.12 : 0.18), by = ground(), bs = Math.max(0.7, Math.min(1.15, w / 800));
      if (Math.abs(x - bx) < 62 * bs && y > by - 64 * bs && y < by + 6) badgeEvent('rested');
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), r = rand(80, 160);
        wisps.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, tx: x, ty: y, vx: 0, vy: 0, life: 1, phase: 'in' });
      }
      focus.push({ x, y, age: 0 });
    },
    frame({ ctx, t, mouse: m }) {
      put(ctx, city);
      drawHaze(ctx, fog, t * 7, h * 0.52, w * 1.4, h * 0.42, 0.3);
      // the lanterns' light on the wet stones
      for (const l of lamps) {
        ctx.globalAlpha = 0.5 + Math.sin(t * 2 + l.seed) * 0.08;
        put(ctx, shine, l.x - 70, ground());
      }
      ctx.globalAlpha = 1;
      // rain
      ctx.strokeStyle = 'rgba(154,200,240,0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const r of rain) {
        r.y += r.s;
        r.x -= r.s * 0.08;
        if (r.y > ground()) {
          Object.assign(r, { y: rand(-40, 0), x: rand(0, w + 40) });
        }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + r.l * 0.08, r.y - r.l);
      }
      ctx.stroke();
      // pale motes floating up
      ctx.fillStyle = pale;
      for (const mo of motes) {
        mo.y -= mo.s;
        mo.x += Math.sin(t * 0.7 + mo.y * 0.02) * 0.2;
        if (mo.y < -5) Object.assign(mo, { y: h + 5, x: rand(0, w) });
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(mo.x, mo.y, 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // lantern posts
      for (const l of lamps) {
        ctx.fillStyle = '#04070e';
        ctx.fillRect(l.x - 2, l.y, 4, ground() - l.y);
        ctx.beginPath();
        ctx.moveTo(l.x - 10, l.y - 2);
        ctx.lineTo(l.x, l.y - 18);
        ctx.lineTo(l.x + 10, l.y - 2);
        ctx.fill();
        const glow = 0.55 + Math.sin(t * 2 + l.seed) * 0.08;
        const lg = ctx.createRadialGradient(l.x, l.y + 10, 0, l.x, l.y + 10, 70);
        lg.addColorStop(0, `rgba(230,245,255,${glow})`);
        lg.addColorStop(0.2, `rgba(154,215,255,${glow * 0.4})`);
        lg.addColorStop(1, 'rgba(154,215,255,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(l.x - 70, l.y - 60, 140, 140);
        ctx.fillStyle = '#eef6ff';
        ctx.beginPath();
        ctx.arc(l.x, l.y + 10, 8, 0, Math.PI * 2);
        ctx.fill();
      }
      // little glowing bugs: loop around their lantern, drift towards the cursor when it's close
      for (const b of bugs) {
        const home = lamps[b.home];
        let tx = home.x + Math.cos(t * 0.8 + b.seed) * 40, ty = home.y + 10 + Math.sin(t * 1.1 + b.seed * 2) * 30;
        if (m.active && Math.hypot(m.x - b.x, m.y - b.y) < 180) [tx, ty] = [m.x + Math.cos(t * 2 + b.seed) * 30, m.y + Math.sin(t * 2.4 + b.seed) * 30];
        b.vx += (tx - b.x) * 0.002 + rand(-0.05, 0.05);
        b.vy += (ty - b.y) * 0.002 + rand(-0.05, 0.05);
        b.vx *= 0.96;
        b.vy *= 0.96;
        b.x += b.vx;
        b.y += b.vy;
        const blink = 0.5 + Math.sin(t * 5 + b.seed * 3) * 0.5;
        drawGlow(ctx, b.x, b.y, 1.9, '#d8efff', 0.4 + blink * 0.6);
      }
      ctx.globalAlpha = 1;
      ctx.globalAlpha = 0.8; // a touch dimmer than the lanterns, so it sits in the scene
      bench(ctx, t);
      ctx.globalAlpha = 1;
      vine(ctx, -10, 1, t);
      vine(ctx, w + 10, -1, t + 2);

      // soul wisps: rush in, then burst. The spot gathers light while they come, then lets it all go
      for (const f of focus) {
        f.age += 1 / 60;
        const k = f.age / 0.42;
        if (k < 1) {
          drawRing(ctx, f.x, f.y, 20 + (1 - k) ** 2 * 120, soul, k * 0.6);
          drawGlow(ctx, f.x, f.y, 2 + k * 7, soul, k * 0.7);
          drawGlow(ctx, f.x, f.y, 1 + k * 3, '#ffffff', k);
        } else {
          const q = Math.min(1, (f.age - 0.42) / 0.7), l = 1 - q;
          drawGlow(ctx, f.x, f.y, 9 + q * 14, soul, l * l * 0.7);
          drawGlow(ctx, f.x, f.y, 6 * l + 0.5, '#ffffff', l);
          drawRing(ctx, f.x, f.y, 14 + (1 - l * l * l) * 128, pale, l * l * 0.5);
          // a cross of light
          for (const [ux, uy, L] of [[1, 0, 120], [-1, 0, 120], [0, 1, 60], [0, -1, 60]]) drawStreak(ctx, f.x + ux * L * l, f.y + uy * L * l, ux, uy, L * l, 1.5, '#ffffff', l * 0.8);
        }
      }
      focus = focus.filter((f) => f.age < 1.12);
      for (let i = wisps.length - 1; i >= 0; i--) {
        const s = wisps[i];
        if (s.phase === 'in') {
          s.vx += (s.tx - s.x) * 0.02;
          s.vy += (s.ty - s.y) * 0.02;
          s.vx *= 0.85;
          s.vy *= 0.85;
          if (Math.hypot(s.tx - s.x, s.ty - s.y) < 8) {
            s.phase = 'out';
            const a = rand(0, Math.PI * 2), sp = rand(3, 7);
            [s.vx, s.vy] = [Math.cos(a) * sp, Math.sin(a) * sp];
          }
        } else {
          s.vx *= 0.94;
          s.vy *= 0.94;
          s.life -= 0.025;
        }
        s.x += s.vx;
        s.y += s.vy;
        if (s.life <= 0) {
          wisps.splice(i, 1);
          continue;
        }
        const v = Math.hypot(s.vx, s.vy);
        if (v > 0.6) drawStreak(ctx, s.x, s.y, s.vx, s.vy, 8 + v * 6, 2.2, soul, s.life * 0.8);
        drawGlow(ctx, s.x, s.y, 1.9, pale, s.life * 0.95);
      }
      ctx.globalAlpha = 1;
    },
  };
}
