/**
 * Sunlit Realm: the /go page's theme. Golden-hour meadows in a mythic land (dusk blue sky, warm gold light, green).
 * - a big sky going from deep blue to gold, a low sun with soft rays, drifting clouds
 * - snowy mountains far away with a tall waterfall; two small floating islands that bob slowly
 * - rolling meadow hills (with parallax), broken stone pillars and rubble stuck in the ground at angles
 * - long grass in front that sways and parts around your finger/cursor
 * - golden motes drifting in the air (they're drawn towards you); birds gliding past now and then
 * - tap: a burst of golden light, and birds lift out of the grass
 * Works with touch.
 */
import { rand, type Effect } from './kit';

interface Bird { x: number; y: number; vx: number; vy: number; flap: number }

export default function realm(colors: string[]): Effect {
  const [gold, green] = colors;
  let w = 0, h = 0, k = 1;
  let sky: HTMLCanvasElement | null = null;
  let layers: { c: HTMLCanvasElement; depth: number }[] = [];
  let clouds: { x: number; y: number; s: number; v: number }[] = [];
  let grass: { x: number; hgt: number; seed: number; bend: number; c: string }[] = [];
  let motes: { x: number; y: number; vx: number; vy: number; s: number; life: number }[] = [];
  let birds: Bird[] = [];
  let rings: { x: number; y: number; r: number }[] = [];
  let nextFlock = rand(4, 9);
  const PAD = 40; // parallax margin each side
  const horizon = () => h * 0.58;

  const canvas = () => {
    const c = document.createElement('canvas');
    c.width = w + PAD * 2;
    c.height = h;
    return [c, c.getContext('2d')!] as const;
  };

  /** A broken stone column stuck in the ground at an angle, with a mound of earth round its foot. */
  const pillar = (g: CanvasRenderingContext2D, x: number, base: number, hgt: number, wid: number, lean: number, ground: string, seed: number) => {
    g.save();
    g.translate(x, base);
    g.rotate(lean);
    // shaft: lit face and shadowed side
    const top = -hgt;
    g.fillStyle = '#cfc6b0';
    g.beginPath();
    g.moveTo(-wid / 2, 8);
    g.lineTo(-wid / 2, top + wid * 0.3);
    // a jagged snapped-off top
    const n = 5;
    for (let i = 0; i <= n; i++) g.lineTo(-wid / 2 + (wid * i) / n, top + (Math.sin(seed * 7 + i * 2.3) * 0.5 + 0.5) * wid * 0.7);
    g.lineTo(wid / 2, 8);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(70,60,80,0.35)';
    g.fillRect(wid * 0.15, top + wid * 0.6, wid * 0.35, hgt - wid * 0.6 + 8);
    // flutes
    g.strokeStyle = 'rgba(90,80,70,0.35)';
    g.lineWidth = Math.max(1, wid * 0.05);
    for (const f of [-0.28, -0.05, 0.18]) {
      g.beginPath();
      g.moveTo(wid * f, 8);
      g.lineTo(wid * f, top + wid * 0.9);
      g.stroke();
    }
    // a band near the bottom, cracks, moss
    g.fillStyle = '#b8ae96';
    g.fillRect(-wid / 2 - 2, -hgt * 0.18, wid + 4, Math.max(3, wid * 0.14));
    g.strokeStyle = 'rgba(60,50,45,0.5)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-wid * 0.1, top + wid);
    g.lineTo(wid * 0.05, top + wid * 1.6);
    g.lineTo(-wid * 0.08, top + wid * 2.2);
    g.stroke();
    g.fillStyle = 'rgba(110,150,70,0.75)';
    g.beginPath();
    g.ellipse(-wid * 0.2, -hgt * 0.35, wid * 0.28, wid * 0.5, 0.3, 0, Math.PI * 2);
    g.fill();
    // warm rim light on the sun side
    g.fillStyle = 'rgba(255,220,150,0.35)';
    g.fillRect(-wid / 2, top + wid * 0.6, wid * 0.12, hgt - wid * 0.6);
    g.restore();
    // the ground heaped round its foot
    g.fillStyle = ground;
    g.beginPath();
    g.ellipse(x, base + 4, wid * 1.3, wid * 0.4, 0, 0, Math.PI * 2);
    g.fill();
  };

  /** A tumbled block of stone. */
  const rubble = (g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = '#bdb39c';
    g.fillRect(-s, -s * 0.6, s * 2, s * 1.2);
    g.fillStyle = 'rgba(70,60,80,0.35)';
    g.fillRect(-s, s * 0.15, s * 2, s * 0.45);
    g.fillStyle = 'rgba(110,150,70,0.6)';
    g.fillRect(-s, -s * 0.6, s * 0.9, s * 0.25);
    g.restore();
  };

  /** A rolling hill line across the layer. */
  const hill = (g: CanvasRenderingContext2D, y0: number, amp: number, f: number, ph: number, top: string, bot: string) => {
    const gr = g.createLinearGradient(0, y0 - amp, 0, h);
    gr.addColorStop(0, top);
    gr.addColorStop(1, bot);
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + PAD * 2 + 10; x += 10) g.lineTo(x, y0 - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.7 + ph * 2) * amp * 0.3);
    g.lineTo(w + PAD * 2, h);
    g.closePath();
    g.fill();
  };
  const hillY = (x: number, y0: number, amp: number, f: number, ph: number) => y0 - Math.sin(x * f + ph) * amp - Math.sin(x * f * 2.7 + ph * 2) * amp * 0.3;

  const build = () => {
    k = Math.max(0.6, Math.min(1.3, Math.min(w, h) / 800));
    // sky
    sky = document.createElement('canvas');
    sky.width = w;
    sky.height = h;
    const s = sky.getContext('2d')!;
    const grd = s.createLinearGradient(0, 0, 0, horizon());
    grd.addColorStop(0, '#16304f');
    grd.addColorStop(0.45, '#4f7fa6');
    grd.addColorStop(0.8, '#e9c690');
    grd.addColorStop(1, '#ffd98a');
    s.fillStyle = grd;
    s.fillRect(0, 0, w, h);
    const sx = w * 0.3, sy = horizon() - h * 0.06;
    const sun = s.createRadialGradient(sx, sy, 0, sx, sy, Math.max(w, h) * 0.5);
    sun.addColorStop(0, 'rgba(255,240,200,0.95)');
    sun.addColorStop(0.06, 'rgba(255,225,160,0.7)');
    sun.addColorStop(0.3, 'rgba(255,200,120,0.18)');
    sun.addColorStop(1, 'rgba(255,200,120,0)');
    s.fillStyle = sun;
    s.fillRect(0, 0, w, h);

    layers = [];
    // far: snowy mountains and a tall waterfall
    {
      const [c, g] = canvas();
      const peaks = Math.max(4, Math.round(w / 260));
      for (let i = -1; i <= peaks + 1; i++) {
        const px = ((i + 0.5) / peaks) * (w + PAD * 2), ph = h * (0.12 + ((i * 37) % 10) / 90), base = horizon() + 10;
        const pw = (w / peaks) * 0.9;
        g.fillStyle = '#8aa0be';
        g.beginPath();
        g.moveTo(px - pw, h);
        g.lineTo(px - pw, base);
        g.lineTo(px, base - ph);
        g.lineTo(px + pw, base);
        g.lineTo(px + pw, h);
        g.closePath();
        g.fill();
        g.fillStyle = 'rgba(40,60,90,0.25)'; // shadow side
        g.beginPath();
        g.moveTo(px, base - ph);
        g.lineTo(px + pw, base);
        g.lineTo(px + pw * 0.2, base);
        g.closePath();
        g.fill();
        g.fillStyle = '#eef2f6'; // snow cap
        g.beginPath();
        g.moveTo(px - pw * 0.22, base - ph * 0.78);
        g.lineTo(px, base - ph);
        g.lineTo(px + pw * 0.22, base - ph * 0.78);
        g.lineTo(px + pw * 0.08, base - ph * 0.72);
        g.lineTo(px - pw * 0.05, base - ph * 0.8);
        g.closePath();
        g.fill();
      }
      // haze over the far range
      const hz = g.createLinearGradient(0, horizon() - h * 0.25, 0, horizon() + 10);
      hz.addColorStop(0, 'rgba(255,220,170,0)');
      hz.addColorStop(1, 'rgba(255,220,170,0.55)');
      g.fillStyle = hz;
      g.fillRect(0, horizon() - h * 0.25, c.width, h * 0.25 + 10);
      g.fillStyle = '#6f9a86';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= c.width + 10; x += 10) g.lineTo(x, horizon() + h * 0.02 - Math.abs(Math.sin(x * 0.0035 + 0.6)) * h * 0.07);
      g.lineTo(c.width, h);
      g.closePath();
      g.fill();
      layers.push({ c, depth: 0.25 });
    }
    // mid: rolling hills with a few pillars
    {
      const [c, g] = canvas();
      const y0 = horizon() + h * 0.06, amp = h * 0.03, f = 0.004, ph = 1;
      hill(g, y0, amp, f, ph, '#8fbf6a', '#4f7f45');
      for (let i = 0; i < Math.max(2, Math.round(w / 420)); i++) {
        const x = rand(PAD, w + PAD), base = hillY(x, y0, amp, f, ph) + 6;
        pillar(g, x, base, rand(40, 75) * k, rand(10, 14) * k, rand(-0.3, 0.3), '#7fae5c', rand(0, 10));
      }
      layers.push({ c, depth: 0.55 });
    }
    // near: the front meadow with big leaning pillars and rubble
    {
      const [c, g] = canvas();
      const y0 = horizon() + h * 0.22, amp = h * 0.04, f = 0.003, ph = 3;
      hill(g, y0, amp, f, ph, '#6fa650', '#2f5a34');
      const spots = w > h ? [0.08, 0.9, 0.62] : [0.12, 0.86];
      spots.forEach((fx, i) => {
        const x = PAD + w * fx, base = hillY(x, y0, amp, f, ph) + 14;
        pillar(g, x, base, rand(110, 170) * k, rand(22, 30) * k, (i % 2 ? 1 : -1) * rand(0.12, 0.35), '#5a8f44', i * 3.1);
      });
      for (let i = 0; i < Math.round(w / 140); i++) {
        const x = rand(PAD, w + PAD);
        rubble(g, x, hillY(x, y0, amp, f, ph) + rand(10, 40), rand(6, 14) * k, rand(-0.5, 0.5));
      }
      layers.push({ c, depth: 1 });
    }
  };

  const flock = (x: number, y: number, n: number, up: boolean) => {
    const dir = x < w / 2 ? 1 : -1;
    for (let i = 0; i < n; i++) birds.push({ x: x + rand(-30, 30), y: y + rand(-15, 15), vx: dir * rand(1.2, 2.2), vy: up ? -rand(1, 2.5) : rand(-0.2, 0.2), flap: rand(0, 6) });
  };

  return {
    touch: true,
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      clouds = Array.from({ length: 6 }, () => ({ x: rand(0, w), y: rand(h * 0.05, h * 0.35), s: rand(0.6, 1.4), v: rand(0.05, 0.15) }));
      grass = Array.from({ length: Math.round(w / 7) }, () => ({ x: rand(0, w), hgt: rand(18, 46) * k, seed: rand(0, 10), bend: 0, c: Math.random() < 0.5 ? '#4f8a3e' : '#78b052' }));
      motes = Array.from({ length: 45 }, () => ({ x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, s: rand(1, 2.6), life: 1 }));
      birds = [];
    },
    click(x, y) {
      rings.push({ x, y, r: 0 });
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(1, 4);
        motes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(1.5, 3), life: 1 });
      }
      flock(x, Math.max(y, horizon()), 5, true);
    },
    frame({ ctx, t, mouse: m }) {
      if (sky) ctx.drawImage(sky, 0, 0);
      const px = (m.active ? m.nx : Math.sin(t * 0.05) * 0.2) * PAD * 2;
      // sun rays, slowly turning
      ctx.save();
      ctx.translate(w * 0.3, horizon() - h * 0.06);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const a = -Math.PI + (i / 8) * Math.PI + Math.sin(t * 0.07 + i) * 0.05;
        ctx.fillStyle = `rgba(255,220,150,${0.04 + Math.sin(t * 0.4 + i * 1.7) * 0.02})`;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(w, h), a - 0.05, a + 0.05);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // clouds
      for (const c of clouds) {
        c.x += c.v;
        if (c.x > w + 200) c.x = -200;
        ctx.fillStyle = 'rgba(255,240,225,0.5)';
        for (const [dx, dy, r] of [[0, 0, 40], [35, 8, 30], [-35, 8, 28], [15, -14, 26]]) {
          ctx.beginPath();
          ctx.ellipse(c.x + dx * c.s, c.y + dy * c.s, r * c.s * 1.3, r * c.s * 0.7, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // far layer, then a waterfall pouring off the tallest cliff and two floating islands
      const [far, mid, near] = layers;
      if (far) ctx.drawImage(far.c, -PAD - px * far.depth, 0);
      for (const [fx, fy, sz, ph] of [[0.16, 0.2, 1, 0], [0.84, 0.13, 0.7, 2]]) {
        const ix = w * fx - px * 0.4, iy = h * fy + Math.sin(t * 0.5 + ph) * 6, s = sz * k;
        ctx.fillStyle = '#7a6a5a';
        ctx.beginPath();
        ctx.moveTo(ix - 50 * s, iy);
        ctx.lineTo(ix + 50 * s, iy);
        ctx.lineTo(ix + 10 * s, iy + 45 * s);
        ctx.lineTo(ix - 8 * s, iy + 60 * s);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#86b860';
        ctx.beginPath();
        ctx.ellipse(ix, iy, 52 * s, 9 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#cfc6b0'; // a little broken pillar on top
        ctx.fillRect(ix + 14 * s, iy - 26 * s, 8 * s, 26 * s);
        ctx.fillStyle = 'rgba(235,245,255,0.6)'; // a thin trickle off the edge
        ctx.fillRect(ix - 30 * s, iy + 4 * s, 2 * s, 40 * s + Math.sin(t * 3) * 3);
      }
      if (mid) ctx.drawImage(mid.c, -PAD - px * mid.depth, 0);

      // birds
      nextFlock -= 1 / 60;
      if (nextFlock <= 0) {
        flock(Math.random() < 0.5 ? -20 : w + 20, rand(h * 0.12, h * 0.4), Math.round(rand(3, 6)), false);
        nextFlock = rand(10, 20);
      }
      ctx.strokeStyle = '#2a3040';
      ctx.lineWidth = 1.6;
      for (let i = birds.length - 1; i >= 0; i--) {
        const b = birds[i];
        b.flap += 0.25;
        b.vy = b.vy * 0.98 + (b.y > h * 0.35 ? -0.02 : 0);
        b.x += b.vx;
        b.y += b.vy;
        if (b.x < -60 || b.x > w + 60 || b.y < -40) {
          birds.splice(i, 1);
          continue;
        }
        const f = Math.sin(b.flap) * 4;
        ctx.beginPath();
        ctx.moveTo(b.x - 6, b.y - f);
        ctx.quadraticCurveTo(b.x - 2, b.y - 2, b.x, b.y);
        ctx.quadraticCurveTo(b.x + 2, b.y - 2, b.x + 6, b.y - f);
        ctx.stroke();
      }

      if (near) ctx.drawImage(near.c, -PAD - px * near.depth, 0);

      // long grass along the bottom: sways, and parts around the cursor
      ctx.lineCap = 'round';
      ctx.lineWidth = 2;
      for (const g of grass) {
        const base = h + 2;
        let push = 0;
        if (m.active && m.y > base - g.hgt - 40) {
          const dx = g.x - m.x;
          if (Math.abs(dx) < 60) push = Math.sign(dx || 1) * (1 - Math.abs(dx) / 60) * 18;
        }
        g.bend += (push - g.bend) * 0.12;
        const sway = Math.sin(t * 1.2 + g.seed + g.x * 0.01) * 5 + g.bend;
        ctx.strokeStyle = g.c;
        ctx.beginPath();
        ctx.moveTo(g.x, base);
        ctx.quadraticCurveTo(g.x + sway * 0.3, base - g.hgt * 0.6, g.x + sway, base - g.hgt);
        ctx.stroke();
      }

      // golden motes
      ctx.fillStyle = gold;
      ctx.shadowColor = gold;
      ctx.shadowBlur = 6;
      for (let i = motes.length - 1; i >= 0; i--) {
        const p = motes[i];
        if (m.active) {
          const d = Math.hypot(m.x - p.x, m.y - p.y);
          if (d < 150 && d > 1) {
            p.vx += ((m.x - p.x) / d) * 0.015;
            p.vy += ((m.y - p.y) / d) * 0.015;
          }
        }
        p.vx = p.vx * 0.97 + Math.sin(t * 0.6 + p.s * 4) * 0.01;
        p.vy = p.vy * 0.97 - 0.004;
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10 || p.x < -20 || p.x > w + 20) {
          if (motes.length > 45) {
            motes.splice(i, 1);
            continue;
          }
          Object.assign(p, { x: rand(0, w), y: h + 5, vx: 0, vy: 0 });
        }
        ctx.globalAlpha = 0.45 + Math.sin(t * 2 + p.s * 5) * 0.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;

      // tap rings of light
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.r += 5;
        const a = Math.max(0, 1 - r.r / 180);
        ctx.strokeStyle = green;
        ctx.globalAlpha = a * 0.5;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = gold;
        ctx.globalAlpha = a;
        ctx.lineWidth = 2;
        ctx.stroke();
        if (r.r > 180) rings.splice(i, 1);
      }
      ctx.globalAlpha = 1;
    },
  };
}
