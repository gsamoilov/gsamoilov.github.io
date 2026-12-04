/**
 * Midnight (lo-fi room): the /go page's own theme. A cosy room at night in teal and gold.
 * - a big window: rain running down the glass, a city skyline outside with warm lit windows
 * - a desk lamp with a soft gold glow, a plant, headphones and a steaming mug
 * - visualiser bars along the desk: they breathe on their own, jump with mouse movement (strongest near the
 *   cursor), and a click sends a pulse rippling out from where you clicked
 */
import { rand, type Effect } from './kit';

export default function lofi(colors: string[]): Effect {
  const [gold, teal] = colors;
  let w = 0, h = 0;
  let city: HTMLCanvasElement | null = null; // pre-drawn skyline (static)
  let drops: { x: number; y: number; r: number; vy: number; trail: number }[] = [];
  let streaks: { x: number; y: number; l: number; s: number }[] = [];
  let bars: { h: number; v: number; seed: number }[] = [];
  const pulses: { x: number; t: number }[] = [];
  let energy = 0;

  // window rectangle (inside the frame)
  const win = () => {
    const ww = Math.min(w * 0.78, 1100), wh = h * 0.56;
    return { x: (w - ww) / 2, y: h * 0.07, w: ww, h: wh };
  };
  const deskY = () => h * 0.8;

  const buildCity = () => {
    const r = win();
    city = document.createElement('canvas');
    city.width = Math.max(1, Math.round(r.w));
    city.height = Math.max(1, Math.round(r.h));
    const g = city.getContext('2d')!;
    // night sky through the glass
    const sky = g.createLinearGradient(0, 0, 0, r.h);
    sky.addColorStop(0, '#04161c');
    sky.addColorStop(0.7, '#0b3138');
    sky.addColorStop(1, '#16444a');
    g.fillStyle = sky;
    g.fillRect(0, 0, r.w, r.h);
    // a soft moon glow
    const mg = g.createRadialGradient(r.w * 0.78, r.h * 0.2, 0, r.w * 0.78, r.h * 0.2, r.h * 0.35);
    mg.addColorStop(0, 'rgba(255,236,190,0.35)');
    mg.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = mg;
    g.fillRect(0, 0, r.w, r.h);
    // two layers of buildings, the far one hazier
    for (const layer of [0, 1]) {
      let x = -10;
      while (x < r.w + 10) {
        const bw = rand(30, 80) * (layer ? 1.2 : 0.9);
        const bh = r.h * (layer ? rand(0.25, 0.55) : rand(0.35, 0.7));
        g.fillStyle = layer ? '#051419' : '#0a2930';
        g.fillRect(x, r.h - bh, bw, bh);
        for (let wy = r.h - bh + 8; wy < r.h - 6; wy += 10) {
          for (let wx = x + 5; wx < x + bw - 5; wx += 9) {
            if (Math.random() < (layer ? 0.18 : 0.1)) {
              g.fillStyle = Math.random() < 0.8 ? 'rgba(242,199,92,0.85)' : 'rgba(150,230,220,0.7)';
              g.globalAlpha = layer ? 0.9 : 0.5;
              g.fillRect(wx, wy, 3, 4);
              g.globalAlpha = 1;
            }
          }
        }
        x += bw + rand(2, 10);
      }
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildCity();
      const r = win();
      drops = Array.from({ length: Math.round(r.w / 18) }, () => ({ x: rand(0, r.w), y: rand(0, r.h), r: rand(1.2, 3), vy: 0, trail: 0 }));
      streaks = Array.from({ length: 70 }, () => ({ x: rand(0, r.w), y: rand(0, r.h), l: rand(8, 20), s: rand(6, 11) }));
      bars = Array.from({ length: Math.max(24, Math.round(w / 22)) }, (_, i) => ({ h: 0, v: 0, seed: i * 1.7 }));
    },
    click(x) {
      pulses.push({ x, t: 0 });
      energy = Math.min(1, energy + 0.35);
    },
    frame({ ctx, t, mouse: m }) {
      const r = win();
      // the room: dark teal walls, warmer near the lamp
      const wall = ctx.createLinearGradient(0, 0, 0, h);
      wall.addColorStop(0, '#061317');
      wall.addColorStop(1, '#0a1f24');
      ctx.globalAlpha = 1;
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);

      // the view outside, then rain on the glass
      if (city) ctx.drawImage(city, r.x, r.y);
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      ctx.strokeStyle = 'rgba(180,230,225,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const s of streaks) {
        s.y += s.s;
        s.x -= s.s * 0.12;
        if (s.y > r.h) {
          s.y = rand(-40, 0);
          s.x = rand(0, r.w + 40);
        }
        ctx.moveTo(r.x + s.x, r.y + s.y);
        ctx.lineTo(r.x + s.x + s.l * 0.12, r.y + s.y - s.l);
      }
      ctx.stroke();
      // droplets on the glass: sit still, then sometimes run down leaving a trail
      for (const d of drops) {
        if (d.vy === 0 && Math.random() < 0.002) d.vy = rand(0.6, 1.6);
        if (d.vy) {
          d.y += d.vy;
          d.trail = Math.min(40, d.trail + d.vy);
          if (d.y > r.h + 5) Object.assign(d, { x: rand(0, r.w), y: rand(-10, r.h * 0.6), vy: 0, trail: 0 });
        }
        if (d.trail) {
          ctx.globalAlpha = 0.18;
          ctx.fillStyle = '#bfeae4';
          ctx.fillRect(r.x + d.x - d.r * 0.3, r.y + d.y - d.trail, d.r * 0.6, d.trail);
        }
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = '#cfeee9';
        ctx.beginPath();
        ctx.arc(r.x + d.x, r.y + d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = gold;
        ctx.fillRect(r.x + d.x - d.r * 0.3, r.y + d.y - d.r * 0.5, 1, 1); // a speck of reflected lamplight
      }
      ctx.restore();
      ctx.globalAlpha = 1;

      // window frame: outer frame, mullions, sill
      ctx.strokeStyle = '#03090b';
      ctx.lineWidth = 14;
      ctx.strokeRect(r.x, r.y, r.w, r.h);
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(r.x + r.w / 2, r.y);
      ctx.lineTo(r.x + r.w / 2, r.y + r.h);
      ctx.moveTo(r.x, r.y + r.h * 0.42);
      ctx.lineTo(r.x + r.w, r.y + r.h * 0.42);
      ctx.stroke();
      ctx.fillStyle = '#030b0d';
      ctx.fillRect(r.x - 24, r.y + r.h + 4, r.w + 48, 12);

      // lamp glow (warm gold pool of light on the left)
      const lx = Math.max(60, r.x * 0.5 + 30), ly = deskY() - 120;
      const glow = ctx.createRadialGradient(lx, ly + 40, 0, lx, ly + 40, Math.max(w, h) * 0.45);
      glow.addColorStop(0, 'rgba(242,199,92,0.35)');
      glow.addColorStop(0.4, 'rgba(242,199,92,0.08)');
      glow.addColorStop(1, 'rgba(242,199,92,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // desk
      const dy = deskY();
      ctx.fillStyle = '#040e11';
      ctx.fillRect(0, dy, w, h - dy);
      ctx.fillStyle = 'rgba(242,199,92,0.18)';
      ctx.fillRect(0, dy, w, 2);

      // lamp: base, arm, shade (silhouette with a lit rim)
      ctx.fillStyle = '#020709';
      ctx.fillRect(lx - 26, dy - 8, 52, 8);
      ctx.strokeStyle = '#020709';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(lx, dy - 8);
      ctx.lineTo(lx + 24, dy - 70);
      ctx.lineTo(lx - 6, ly + 8);
      ctx.stroke();
      ctx.fillStyle = '#020709';
      ctx.beginPath();
      ctx.moveTo(lx - 40, ly + 26);
      ctx.lineTo(lx - 14, ly - 12);
      ctx.lineTo(lx + 12, ly - 4);
      ctx.lineTo(lx + 14, ly + 34);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = gold;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.ellipse(lx - 13, ly + 31, 28, 5, -0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // plant on the right, headphones and a steaming mug
      const px = w - Math.max(70, (w - r.x - r.w) * 0.5 + 30);
      ctx.fillStyle = '#020709';
      ctx.fillRect(px - 18, dy - 30, 36, 30);
      for (let k = 0; k < 7; k++) {
        const a = -Math.PI / 2 + (k - 3) * 0.32 + Math.sin(t * 0.8 + k) * 0.03;
        ctx.save();
        ctx.translate(px, dy - 30);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.ellipse(0, -34, 8, 34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      const mx = px - 90;
      ctx.fillRect(mx - 12, dy - 22, 24, 22);
      ctx.strokeStyle = '#020709';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(mx + 14, dy - 11, 6, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(220,240,235,0.25)';
      ctx.lineWidth = 2;
      for (let k = 0; k < 2; k++) {
        ctx.beginPath();
        for (let s = 0; s < 20; s++) {
          const sy = dy - 26 - s * 2.2;
          const sx = mx - 4 + k * 8 + Math.sin(t * 2 + s * 0.4 + k) * 3;
          if (s === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
      }
      const hx = lx + 110;
      ctx.strokeStyle = '#020709';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(hx, dy - 10, 22, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#020709';
      ctx.fillRect(hx - 30, dy - 14, 12, 14);
      ctx.fillRect(hx + 18, dy - 14, 12, 14);

      // visualiser bars along the front edge of the desk
      const speed = m.active ? Math.hypot(m.vx, m.vy) : 0;
      energy = Math.min(1, energy * 0.95 + speed * 0.003);
      for (const p of pulses) p.t += 1 / 60;
      for (let i = pulses.length - 1; i >= 0; i--) if (pulses[i].t > 2) pulses.splice(i, 1);
      const n = bars.length, bw = w / n;
      const baseY = h - 10;
      for (let i = 0; i < n; i++) {
        const b = bars[i];
        const x = i * bw + bw / 2;
        const idle = 0.12 + 0.08 * Math.sin(t * 2.1 + b.seed) * Math.sin(t * 1.3 + b.seed * 0.7) + 0.05 * Math.sin(t * 7 + b.seed);
        const near = m.active ? Math.max(0, 1 - Math.abs(m.x - x) / (w * 0.25)) : 0;
        let target = idle + energy * (0.2 + near * 0.6) * (0.6 + 0.4 * Math.abs(Math.sin(t * 9 + b.seed)));
        for (const p of pulses) {
          const front = p.t * w * 0.6;
          const d = Math.abs(Math.abs(x - p.x) - front);
          if (d < 60) target += (1 - d / 60) * 0.5 * (1 - p.t / 2);
        }
        // springy bars: rise fast, fall slower
        b.v += (target - b.h) * (target > b.h ? 0.35 : 0.08);
        b.v *= 0.7;
        b.h = Math.max(0.02, b.h + b.v);
        const bh = Math.min(h * 0.11, b.h * h * 0.1); // stays below the links
        const grad = ctx.createLinearGradient(0, baseY - bh, 0, baseY);
        grad.addColorStop(0, gold);
        grad.addColorStop(1, teal);
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = grad;
        ctx.fillRect(x - bw * 0.32, baseY - bh, bw * 0.64, bh);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#fff3cf';
        ctx.fillRect(x - bw * 0.32, baseY - bh - 3, bw * 0.64, 2); // peak cap
      }
      ctx.globalAlpha = 1;
    },
  };
}
