/**
 * Cyberpunk: a digital city at night.
 * - three layers of skyline with flickering windows and neon signs; parallax with the cursor
 * - slanted rain with splashes on the street
 * - flying cars / drones zipping between buildings
 * - a holographic scanner follows the cursor and glitches the slices around it
 * - click: a glitch burst with data packets streaking out
 */
import { bit, pick, rand, stepBits, type Bit, type Effect } from './kit';

interface Building { x: number; w: number; h: number; layer: number; windows: { x: number; y: number; on: boolean; c: string }[]; sign?: { text: string; c: string; y: number } }

const SIGNS = ['SAVE', '24H', 'サモイロフ', 'RAMEN', 'NEON', 'ゲーム', 'NET', 'BAR'];

export default function cyberpunk(colors: string[]): Effect {
  let w = 0, h = 0;
  let buildings: Building[] = [];
  let rain: { x: number; y: number; l: number; s: number }[] = [];
  let splashes: Bit[] = [];
  let packets: Bit[] = [];
  let glitch: { x: number; y: number; w: number; h: number; c: string; life: number }[] = [];
  let cars: { x: number; y: number; vx: number; layer: number; c: string }[] = [];
  const [yellow, cyan, magenta] = colors;

  const build = () => {
    buildings = [];
    for (let layer = 0; layer < 3; layer++) {
      let x = -20;
      while (x < w + 40) {
        const bw = rand(40, 110) * (1 + layer * 0.2);
        const bh = h * (0.18 + layer * 0.07) + rand(0, h * (0.12 + layer * 0.06));
        const windows: Building['windows'] = [];
        for (let wy = 10; wy < bh - 10; wy += 12) {
          for (let wx = 6; wx < bw - 6; wx += 10) {
            if (Math.random() < 0.45) windows.push({ x: wx, y: wy, on: Math.random() < 0.7, c: pick(['#ffe9a8', '#7df9ff', '#ff9ad5', '#fff3c4']) });
          }
        }
        const b: Building = { x, w: bw, h: bh, layer, windows };
        if (layer === 2 && Math.random() < 0.35) b.sign = { text: pick(SIGNS), c: pick([yellow, cyan, magenta]), y: rand(20, bh * 0.5) };
        buildings.push(b);
        x += bw + rand(2, 14);
      }
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      rain = Array.from({ length: Math.min(160, Math.round((w * h) / 9000)) }, () => ({ x: rand(0, w), y: rand(0, h), l: rand(8, 18), s: rand(7, 13) }));
    },
    click(x, y) {
      for (let i = 0; i < 14; i++) glitch.push({ x: x + rand(-120, 120), y: y + rand(-60, 60), w: rand(20, 140), h: rand(2, 12), c: pick([yellow, cyan, magenta]), life: 1 });
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), s = rand(4, 9);
        packets.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, decay: rand(0.02, 0.04), r: rand(2, 4), c: pick([cyan, yellow]) }));
      }
    },
    frame({ ctx, t, mouse: m }) {
      // skyline layers (back to front), parallax with the cursor
      for (const b of buildings) {
        const par = (b.layer + 1) * 8;
        const bx = b.x - (m.active ? m.nx : 0) * par;
        const by = h - b.h;
        ctx.globalAlpha = 0.55 + b.layer * 0.15;
        ctx.fillStyle = ['#0d0b1e', '#0a0917', '#07060f'][b.layer];
        ctx.fillRect(bx, by, b.w, b.h);
        // windows
        for (const win of b.windows) {
          if (Math.random() < 0.0008) win.on = !win.on;
          if (!win.on) continue;
          ctx.globalAlpha = 0.25 + b.layer * 0.15;
          ctx.fillStyle = win.c;
          ctx.fillRect(bx + win.x, by + win.y, 4, 5);
        }
        // neon sign
        if (b.sign) {
          const flick = Math.sin(t * 13 + b.x) > -0.9 || Math.random() < 0.5;
          ctx.globalAlpha = flick ? 0.95 : 0.2;
          ctx.font = '700 14px "Chakra Petch", monospace';
          ctx.fillStyle = b.sign.c;
          ctx.shadowColor = b.sign.c;
          ctx.shadowBlur = 14;
          ctx.save();
          ctx.translate(bx + b.w / 2, by + b.sign.y);
          if (b.sign.text.length > 4) ctx.rotate(Math.PI / 2);
          ctx.textAlign = 'center';
          ctx.fillText(b.sign.text, 0, 0);
          ctx.restore();
          ctx.shadowBlur = 0;
        }
      }

      // flying cars / drones
      if (cars.length < 4 && Math.random() < 0.01) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const layer = Math.floor(rand(0, 3));
        cars.push({ x: dir > 0 ? -40 : w + 40, y: rand(h * 0.15, h * 0.6), vx: dir * rand(2, 5) * (1 + layer * 0.5), layer, c: pick([cyan, magenta, yellow]) });
      }
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        c.x += c.vx;
        c.y += Math.sin(t * 2 + i) * 0.2;
        const s = 3 + c.layer * 2;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#1b1930';
        ctx.fillRect(c.x - s * 2, c.y - s * 0.5, s * 4, s);
        ctx.fillStyle = c.c;
        ctx.shadowColor = c.c;
        ctx.shadowBlur = 10;
        ctx.fillRect(c.vx > 0 ? c.x + s * 2 : c.x - s * 2 - 3, c.y - 1, 3, 2);
        ctx.shadowBlur = 0;
        // light trail
        ctx.globalAlpha = 0.25;
        ctx.fillRect(c.vx > 0 ? c.x - s * 2 - 40 : c.x + s * 2, c.y, 40, 1);
        if (c.x < -80 || c.x > w + 80) cars.splice(i, 1);
      }

      // rain
      ctx.strokeStyle = 'rgba(160,220,255,0.35)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (const r of rain) {
        r.y += r.s;
        r.x -= r.s * 0.25;
        if (r.y > h) {
          if (Math.random() < 0.3) splashes.push(bit({ x: r.x, y: h - 2, vx: rand(-1, 1), vy: rand(-2, -0.5), decay: 0.06, r: 1, c: cyan }));
          r.y = rand(-40, 0);
          r.x = rand(0, w + 100);
        }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + r.l * 0.25, r.y - r.l);
      }
      ctx.stroke();
      splashes = stepBits(splashes, 0.15, 0.98);
      for (const s of splashes) {
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x, s.y, 1.5, 1.5);
      }

      // holographic scanner + glitch slices around the cursor
      if (m.active) {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = cyan;
        ctx.lineWidth = 1;
        const rr = 34 + Math.sin(t * 4) * 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, rr, t * 2, t * 2 + Math.PI * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(m.x, m.y, rr + 8, -t * 3, -t * 3 + Math.PI * 0.6);
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = cyan;
        ctx.fillRect(m.x - 60, m.y + Math.sin(t * 6) * 30, 120, 1);
        if (Math.hypot(m.vx, m.vy) > 3 && Math.random() < 0.4) glitch.push({ x: m.x + rand(-40, 40), y: m.y + rand(-30, 30), w: rand(10, 70), h: rand(1, 5), c: pick([cyan, magenta]), life: 0.6 });
      }
      for (let i = glitch.length - 1; i >= 0; i--) {
        const g = glitch[i];
        g.life -= 0.04;
        g.x += rand(-6, 6);
        ctx.globalAlpha = Math.max(0, g.life) * 0.8;
        ctx.fillStyle = g.c;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        if (g.life <= 0) glitch.splice(i, 1);
      }
      packets = stepBits(packets, 0, 0.97);
      for (const p of packets) {
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.c;
        ctx.fillRect(p.x, p.y, p.r * 2, p.r);
        ctx.globalAlpha = p.life * 0.3;
        ctx.fillRect(p.x - p.vx * 4, p.y, p.vx * 4, 1);
      }
      ctx.globalAlpha = 1;
    },
  };
}
