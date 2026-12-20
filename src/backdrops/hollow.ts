/**
 * Hollow: a forgotten underground city in the rain (deep blue, pale white, soul blue).
 * - layers of tall gothic spires and arches in blue silhouette, rain falling through the shafts of light
 * - lantern posts with glowing glass globes; little glowing bugs drift around them (and follow the cursor a bit)
 * - thorny vines curling up from the corners; a small bench on the left with a soft light: a place to rest
 * - click: pale soul wisps rush in to the spot and burst outwards
 */
import { badgeEvent, rand, type Effect } from './kit';

export default function hollow(colors: string[]): Effect {
  const [soul, pale] = colors;
  let w = 0, h = 0;
  let city: HTMLCanvasElement | null = null;
  let rain: { x: number; y: number; l: number; s: number }[] = [];
  let lamps: { x: number; y: number; seed: number }[] = [];
  let bugs: { x: number; y: number; vx: number; vy: number; home: number; seed: number }[] = [];
  let motes: { x: number; y: number; s: number }[] = [];
  let wisps: { x: number; y: number; tx: number; ty: number; vx: number; vy: number; life: number; phase: 'in' | 'out' }[] = [];
  const ground = () => h - Math.max(40, h * 0.07);

  const buildCity = () => {
    city = document.createElement('canvas');
    city.width = w;
    city.height = h;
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
    // spires: far (lighter, hazier) to near (darker); pointed roofs, thin windows, arches
    [['#16263f', 0.35, 0.9], ['#101c31', 0.5, 1.15], ['#0a1222', 0.62, 1.4]].forEach(([c, base, scale]) => {
      let x = rand(-30, 0);
      while (x < w + 30) {
        const bw = rand(26, 60) * (scale as number);
        const bh = h * (1 - (base as number)) * rand(0.5, 1.1);
        const top = ground() - bh;
        g.fillStyle = c as string;
        g.fillRect(x, top, bw, bh + 5);
        g.beginPath(); // pointed roof
        g.moveTo(x - 3, top);
        g.lineTo(x + bw / 2, top - bw * rand(0.9, 1.8));
        g.lineTo(x + bw + 3, top);
        g.fill();
        g.fillStyle = 'rgba(154,215,255,0.12)'; // tall pale windows
        for (let wy = top + 14; wy < ground() - 20; wy += 34) {
          if (Math.random() < 0.6) g.fillRect(x + bw / 2 - 2, wy, 4, 16);
        }
        x += bw + rand(4, 30);
      }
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
    },
    frame({ ctx, t, mouse: m }) {
      if (city) ctx.drawImage(city, 0, 0);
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
        ctx.globalAlpha = 0.4 + blink * 0.6;
        ctx.fillStyle = '#f6fbff';
        ctx.shadowColor = soul;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
      ctx.globalAlpha = 0.8; // a touch dimmer than the lanterns, so it sits in the scene
      bench(ctx, t);
      ctx.globalAlpha = 1;
      vine(ctx, -10, 1, t);
      vine(ctx, w + 10, -1, t + 2);

      // soul wisps: rush in, then burst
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
        ctx.globalAlpha = s.life * 0.9;
        ctx.fillStyle = pale;
        ctx.shadowColor = soul;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    },
  };
}
