/**
 * Summit: a mountain at night, in deep reds and purples.
 * - stepped (pixel-edged) ridges, a tall peak with a flag snapping in the wind, stars
 * - snow blowing sideways; gusts sweep through now and then, and moving the cursor stirs it
 * - a shadow cursor follows the path your cursor took a second ago, with a faint afterimage trail
 * - click: a dash. Afterimages streak from where the cursor was to where you clicked, pink fading to blue,
 *   with a puff of snow where you land
 * - five strawberries are tucked on the ledges; dash onto all of them and a golden one appears by the flag.
 *   Catch it for the Golden badge.
 */
import { badgeEvent, bit, clamp, drawGlow, rand, stepBits, type Bit, type Effect } from './kit';

/** the classic arrow pointer, tip at 0,0 */
const ARROW: [number, number][] = [[0, 0], [0, 17], [4.2, 13.2], [7, 19.6], [9.8, 18.4], [7.1, 12.1], [12.4, 12.1]];

export default function summit(colors: string[]): Effect {
  const [pink, purple, pale] = colors;
  let w = 0, h = 0, k = 1;
  let back: HTMLCanvasElement | null = null;
  let peak = { x: 0, y: 0 };
  let snow: { x: number; y: number; s: number; v: number }[] = [];
  let wind = 0, gust = 0, nextGust = rand(4, 8);
  let berries: { x: number; y: number; got: boolean; seed: number }[] = [];
  let golden: { x: number; y: number; on: boolean; got: boolean } = { x: 0, y: 0, on: false, got: false };
  let bits: Bit[] = [];
  let dashes: { x0: number; y0: number; x1: number; y1: number; life: number }[] = [];
  let pops: { x: number; y: number; text: string; life: number }[] = [];
  const trail: { x: number; y: number; t: number }[] = [];
  const DELAY = 0.9;

  const ridge = (c: CanvasRenderingContext2D, base: number, amp: number, step: number, col: string, seed: number, peakAt?: number) => {
    // stepped ridge line: blocky like pixel art
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    let y = base;
    for (let x = 0; x <= w + step; x += step) {
      const n = Math.sin(x * 0.006 + seed) * 0.6 + Math.sin(x * 0.017 + seed * 2) * 0.3 + Math.sin(x * 0.041 + seed * 3) * 0.1;
      let target = base - n * amp;
      if (peakAt !== undefined) target -= Math.max(0, 1 - Math.abs(x - peakAt) / (w * 0.22)) ** 1.6 * h * 0.42;
      y = Math.round(target / step) * step;
      c.lineTo(x, y);
      c.lineTo(x + step, y);
    }
    c.lineTo(w, h);
    c.closePath();
    c.fill();
  };

  function paintBack() {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const c = back.getContext('2d')!;
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0c0414');
    sky.addColorStop(0.5, '#2a0d2e');
    sky.addColorStop(0.85, '#5a1a40');
    sky.addColorStop(1, '#7a2448');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    // stars (square, pixel-ish)
    for (let i = 0; i < w * 0.12; i++) {
      const s = Math.random() < 0.15 ? 2 : 1;
      c.fillStyle = `rgba(255,220,240,${rand(0.3, 0.9)})`;
      c.fillRect(Math.round(rand(0, w)), Math.round(rand(0, h * 0.55)), s, s);
    }
    // a pale moon with a soft halo
    const mx = w * 0.18, my = h * 0.16, mr = Math.min(w, h) * 0.045;
    const halo = c.createRadialGradient(mx, my, mr, mx, my, mr * 6);
    halo.addColorStop(0, 'rgba(255,190,220,.25)');
    halo.addColorStop(1, 'rgba(255,190,220,0)');
    c.fillStyle = halo;
    c.fillRect(0, 0, w, h * 0.5);
    c.fillStyle = '#ffd9ea';
    c.beginPath();
    c.arc(mx, my, mr, 0, Math.PI * 2);
    c.fill();
    const step = Math.max(4, Math.round(6 * k));
    peak = { x: w * 0.68, y: 0 };
    ridge(c, h * 0.62, 70 * k, step, '#3a1240', 1.3, peak.x);
    // snow caps on the big ridge: the top few rows a lighter tone
    ridge(c, h * 0.72, 60 * k, step, '#2a0c30', 4.1);
    ridge(c, h * 0.86, 40 * k, step, '#1a0720', 7.7);
    // find the peak's top so the flag sits on it
    const data = c.getImageData(Math.round(peak.x), 0, 1, h).data;
    for (let y = 0; y < h; y++) {
      if (data[y * 4] === 0x3a && data[y * 4 + 2] === 0x40) {
        peak.y = y;
        break;
      }
    }
    if (!peak.y) peak.y = h * 0.25;
    // snow on the peak
    c.fillStyle = 'rgba(255,220,240,.55)';
    for (let i = 0; i < 40; i++) {
      const dx = rand(-1, 1) * w * 0.05 * (i / 40 + 0.2), dy = Math.abs(dx) * 0.9 + rand(0, 10);
      c.fillRect(Math.round(peak.x + dx), Math.round(peak.y + dy), step, step / 2);
    }
  }

  const drawArrow = (c: CanvasRenderingContext2D, x: number, y: number, s: number, fill: string, stroke: string | null, a: number) => {
    c.globalAlpha = a;
    c.beginPath();
    ARROW.forEach(([ax, ay], i) => (i ? c.lineTo(x + ax * s, y + ay * s) : c.moveTo(x + ax * s, y + ay * s)));
    c.closePath();
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = 1.2;
      c.stroke();
    }
    c.globalAlpha = 1;
  };

  const drawBerry = (c: CanvasRenderingContext2D, x: number, y: number, s: number, gold: boolean, t: number) => {
    const bob = Math.sin(t * 2 + x) * 2;
    if (gold) drawGlow(c, x, y + bob, 4 * s, '#ffd76a', 0.8);
    c.fillStyle = gold ? '#ffd24a' : '#e8344a';
    c.beginPath();
    c.moveTo(x, y + 8 * s + bob);
    c.quadraticCurveTo(x - 8 * s, y + 2 * s + bob, x - 6 * s, y - 3 * s + bob);
    c.quadraticCurveTo(x, y - 6 * s + bob, x + 6 * s, y - 3 * s + bob);
    c.quadraticCurveTo(x + 8 * s, y + 2 * s + bob, x, y + 8 * s + bob);
    c.fill();
    c.fillStyle = gold ? '#fff2b0' : '#ffd0d6';
    for (const [dx, dy] of [[-3, 0], [2, -1], [0, 3], [-1, -3], [3, 3]]) c.fillRect(x + dx * s, y + dy * s + bob, 1.2 * s, 1.2 * s);
    c.fillStyle = gold ? '#f2b200' : '#3fbf5a';
    c.beginPath();
    c.moveTo(x - 5 * s, y - 4 * s + bob);
    c.lineTo(x, y - 8 * s + bob);
    c.lineTo(x + 5 * s, y - 4 * s + bob);
    c.lineTo(x, y - 2 * s + bob);
    c.fill();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      k = clamp(h / 800, 0.7, 1.4);
      paintBack();
      snow = Array.from({ length: Math.round(w / 6) }, () => ({ x: rand(0, w), y: rand(0, h), s: Math.random() < 0.2 ? 3 : 2, v: rand(0.4, 1.2) }));
      // strawberries on the ledges, spread across the lower half
      berries = Array.from({ length: 5 }, (_, i) => ({ x: w * (0.08 + i * 0.2 + rand(-0.04, 0.04)), y: h * rand(0.58, 0.84), got: false, seed: rand(0, 10) }));
      golden = { x: peak.x - 30 * k, y: peak.y - 10 * k, on: false, got: false };
    },
    click(x, y) {
      // dash from where the cursor was a moment ago
      const from = trail.length > 8 ? trail[trail.length - 8] : { x: x - 60, y: y + 20 };
      dashes.push({ x0: from.x, y0: from.y, x1: x, y1: y, life: 1 });
      for (let i = 0; i < 16; i++) bits.push(bit({ x, y, vx: rand(-2.5, 2.5), vy: rand(-2.5, 0.5), decay: rand(0.02, 0.04), r: rand(1.5, 3), c: Math.random() < 0.5 ? pale : '#ffffff' }));
      for (const b of berries) {
        if (!b.got && Math.hypot(b.x - x, b.y - y) < 26 * k) {
          b.got = true;
          const n = berries.filter((q) => q.got).length;
          pops.push({ x: b.x, y: b.y - 14, text: n === berries.length ? '5/5 ✦' : `${n}/5`, life: 1 });
          for (let i = 0; i < 14; i++) bits.push(bit({ x: b.x, y: b.y, vx: rand(-3, 3), vy: rand(-3, 1), decay: rand(0.02, 0.035), r: rand(1.5, 2.5), c: '#ff6a7a' }));
          if (n === berries.length) golden.on = true;
        }
      }
      if (golden.on && !golden.got && Math.hypot(golden.x - x, golden.y - y) < 30 * k) {
        golden.got = true;
        pops.push({ x: golden.x, y: golden.y - 18, text: 'Golden!', life: 1.4 });
        for (let i = 0; i < 40; i++) bits.push(bit({ x: golden.x, y: golden.y, vx: rand(-4, 4), vy: rand(-4, 2), decay: rand(0.01, 0.02), r: rand(1.5, 3), c: '#ffd76a' }));
        badgeEvent('golden-berry');
        // the mountain resets a little later
        setTimeout(() => {
          berries.forEach((b) => (b.got = false));
          golden.on = golden.got = false;
        }, 20000);
      }
    },
    frame({ ctx, t, dt, mouse: m }) {
      if (back) ctx.drawImage(back, 0, 0);
      // the flag on the peak, snapping in the wind
      const fx = peak.x, fy = peak.y - 2;
      ctx.strokeStyle = '#d8c0d0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx, fy - 34 * k);
      ctx.stroke();
      ctx.fillStyle = pink;
      ctx.beginPath();
      ctx.moveTo(fx, fy - 34 * k);
      for (let i = 0; i <= 6; i++) {
        const px = fx + (i / 6) * 22 * k, wave = Math.sin(t * (6 + gust * 6) - i * 0.9) * (2 + gust * 3) * (i / 6);
        ctx.lineTo(px, fy - 34 * k + wave);
      }
      for (let i = 6; i >= 0; i--) {
        const px = fx + (i / 6) * 22 * k, wave = Math.sin(t * (6 + gust * 6) - i * 0.9) * (2 + gust * 3) * (i / 6);
        ctx.lineTo(px, fy - 22 * k + wave);
      }
      ctx.fill();

      // wind: a steady breeze, gusts now and then, and the cursor stirs it
      nextGust -= dt;
      if (nextGust <= 0) {
        gust = 1;
        nextGust = rand(5, 10);
      }
      gust = Math.max(0, gust - dt * 0.4);
      wind += ((0.6 + gust * 4 + (m.active ? m.vx * 0.05 : 0)) - wind) * 0.05;
      ctx.fillStyle = 'rgba(255,225,240,.75)';
      for (const f of snow) {
        f.x += wind * f.v * 2;
        f.y += f.v * 0.8 + Math.sin(t + f.x * 0.01) * 0.2;
        if (f.x > w + 4) f.x -= w + 8;
        if (f.x < -4) f.x += w + 8;
        if (f.y > h + 4) f.y = -4;
        ctx.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
      }
      // gust streaks
      if (gust > 0.2) {
        ctx.strokeStyle = `rgba(255,220,240,${gust * 0.25})`;
        ctx.lineWidth = 1;
        for (let i = 0; i < 6; i++) {
          const y = (h * (0.2 + i * 0.12) + t * 20) % h, x = ((t * 600 * (1 + i * 0.1)) % (w + 400)) - 200;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 120, y);
          ctx.stroke();
        }
      }

      // strawberries
      for (const b of berries) if (!b.got) drawBerry(ctx, b.x, b.y, 1.2 * k, false, t + b.seed);
      if (golden.on && !golden.got) drawBerry(ctx, golden.x, golden.y, 1.4 * k, true, t);

      // remember where the cursor has been, and draw the shadow following a second behind
      if (m.active) {
        const last = trail[trail.length - 1];
        if (!last || last.x !== m.x || last.y !== m.y || t - last.t > 0.05) trail.push({ x: m.x, y: m.y, t });
      }
      while (trail.length && trail[0].t < t - DELAY - 0.6) trail.shift();
      const at = (tt: number) => {
        let best = trail[0];
        for (const p of trail) {
          if (p.t > tt) break;
          best = p;
        }
        return best;
      };
      if (m.active && trail.length > 2 && trail[0].t < t - DELAY) {
        const s = 1.25 * clamp(k, 0.9, 1.2);
        for (let i = 4; i >= 1; i--) {
          const p = at(t - DELAY - i * 0.06);
          if (p) drawArrow(ctx, p.x, p.y, s, purple, null, 0.12 * (5 - i));
        }
        const p = at(t - DELAY);
        if (p) {
          drawGlow(ctx, p.x + 5, p.y + 9, 3, '#ff2a5a', 0.35);
          drawArrow(ctx, p.x, p.y, s, '#1a0620', pink, 0.92);
          // two red eyes
          ctx.fillStyle = '#ff3a5c';
          ctx.fillRect(p.x + 2.2 * s, p.y + 8 * s, 1.6 * s, 1.6 * s);
          ctx.fillRect(p.x + 5 * s, p.y + 9.6 * s, 1.6 * s, 1.6 * s);
        }
      }

      // dashes: afterimages from pink to blue
      for (const d of dashes) {
        d.life -= dt * 2.2;
        const n = 6;
        for (let i = 0; i < n; i++) {
          const f = i / (n - 1);
          const x = d.x0 + (d.x1 - d.x0) * f, y = d.y0 + (d.y1 - d.y0) * f;
          const col = f < 0.5 ? pink : '#6ad1ff';
          drawArrow(ctx, x, y, 1.25, col, null, Math.max(0, d.life) * (0.25 + f * 0.55));
        }
      }
      dashes = dashes.filter((d) => d.life > 0);

      bits = stepBits(bits, 0.06, 0.96);
      for (const b of bits) {
        ctx.globalAlpha = clamp(b.life, 0, 1);
        ctx.fillStyle = b.c;
        ctx.fillRect(Math.round(b.x), Math.round(b.y), b.r, b.r);
      }
      ctx.globalAlpha = 1;
      ctx.font = `700 ${Math.round(14 * clamp(k, 0.9, 1.2))}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      for (const p of pops) {
        p.life -= dt * 0.8;
        ctx.globalAlpha = clamp(p.life, 0, 1);
        ctx.fillStyle = '#fff';
        ctx.fillText(p.text, p.x, p.y - (1 - p.life) * 24);
      }
      ctx.globalAlpha = 1;
      pops = pops.filter((p) => p.life > 0);
    },
  };
}
