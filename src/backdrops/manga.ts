/**
 * Manga: a page from a black-and-white comic on warm paper.
 * - screentone (halftone dot) sky that gets denser towards the top, like printed shading
 * - an ink line-art rooftop skyline along the bottom with screentone shadows, a water tank, wires
 * - line-art clouds drifting, a few ink birds now and then
 * - moving the cursor fast leaves short speed lines behind it
 * - click: focus lines burst around the spot, with a little sound effect in katakana
 */
import { pick, rand, type Effect } from './kit';

const INK = '#1d1a16';
const SFX = ['ドン', 'バン', 'ゴゴゴ', 'キラッ', 'シュッ', 'パッ'];

interface Cloud { x: number; y: number; s: number; speed: number; puffs: [number, number, number][] }

export default function manga(_colors: string[]): Effect {
  let w = 0, h = 0;
  let layer: HTMLCanvasElement | null = null; // static paper + screentone + skyline
  let clouds: Cloud[] = [];
  let bursts: { x: number; y: number; life: number; text: string; rays: [number, number, number][] }[] = [];
  let trail: { x: number; y: number; vx: number; vy: number; life: number }[] = [];
  let birds: { x: number; y: number; dir: number; flap: number; n: number } | null = null;
  let nextBirds = rand(10, 20);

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
    // skyline: line-art buildings with screentone on their shadow sides
    const base = h;
    let x = -10;
    const shadow = tone(g, 5, 0.3);
    while (x < w + 20) {
      const bw = rand(50, 120);
      const bh = rand(h * 0.06, h * 0.17);
      const top = base - bh;
      g.globalAlpha = 1;
      g.fillStyle = '#efe9dd';
      g.fillRect(x, top, bw, bh);
      // shadow side
      g.globalAlpha = 0.35;
      g.fillStyle = shadow;
      g.fillRect(x + bw * 0.7, top, bw * 0.3, bh);
      g.globalAlpha = 0.5;
      g.strokeStyle = INK;
      g.lineWidth = 1.4;
      g.strokeRect(x + 0.5, top + 0.5, bw, bh + 4);
      // windows as simple ink rectangles
      g.lineWidth = 1;
      for (let wy = top + 12; wy < base - 14; wy += 18) {
        for (let wx = x + 8; wx < x + bw * 0.66 - 8; wx += 16) if (Math.random() < 0.45) g.strokeRect(wx + 0.5, wy + 0.5, 7, 9);
      }
      // rooftop details: a water tank or an antenna
      const r = Math.random();
      if (r < 0.25) {
        const tx = x + bw * 0.3;
        g.strokeRect(tx, top - 18, 18, 14);
        g.beginPath();
        g.moveTo(tx + 3, top - 4);
        g.lineTo(tx + 1, top);
        g.moveTo(tx + 15, top - 4);
        g.lineTo(tx + 17, top);
        g.stroke();
      } else if (r < 0.45) {
        g.beginPath();
        g.moveTo(x + bw * 0.5, top);
        g.lineTo(x + bw * 0.5, top - 26);
        g.moveTo(x + bw * 0.5 - 7, top - 18);
        g.lineTo(x + bw * 0.5 + 7, top - 18);
        g.stroke();
      }
      x += bw + rand(-6, 24);
    }
    // a pair of wires across the sky
    g.globalAlpha = 0.5;
    g.lineWidth = 1;
    for (const [y, sag] of [[h * 0.7, 30], [h * 0.72, 34]]) {
      g.beginPath();
      g.moveTo(-10, y);
      g.quadraticCurveTo(w / 2, y + sag, w + 10, y - 10);
      g.stroke();
    }
    // panel border, like the edge of a page
    g.globalAlpha = 0.6;
    g.lineWidth = 3;
    g.strokeRect(10, 10, w - 20, h - 20);
  };

  const drawCloud = (ctx: CanvasRenderingContext2D, c: Cloud) => {
    // fill with paper so the tone behind is hidden, then ink the outline
    ctx.beginPath();
    for (const [dx, dy, r] of c.puffs) {
      ctx.moveTo(c.x + dx * c.s + r * c.s, c.y + dy * c.s);
      ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, 0, Math.PI * 2);
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#efe9dd';
    ctx.fill();
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    for (const [dx, dy, r] of c.puffs) {
      ctx.beginPath();
      ctx.arc(c.x + dx * c.s, c.y + dy * c.s, r * c.s, Math.PI * 0.95, Math.PI * 2.05);
      ctx.stroke();
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildLayer();
      const puffs = (): [number, number, number][] => Array.from({ length: 6 }, (_, i) => [(i - 2.5) * 26 + rand(-6, 6), rand(-14, 4) - (i === 2 || i === 3 ? 14 : 0), rand(18, 30)]);
      clouds = [
        { x: w * 0.2, y: h * 0.18, s: 1, speed: 0.08, puffs: puffs() },
        { x: w * 0.7, y: h * 0.3, s: 1.3, speed: 0.05, puffs: puffs() },
      ];
    },
    click(x, y) {
      bursts.push({ x, y, life: 1, text: pick(SFX), rays: Array.from({ length: 34 }, (_, i) => [(i / 34) * Math.PI * 2 + rand(-0.05, 0.05), rand(40, 80), rand(1, 3)]) });
    },
    frame({ ctx, t, mouse: m }) {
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
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.8;
        for (let i = 0; i < b.n; i++) {
          const bx = b.x - b.dir * i * 26, by = b.y + (i % 2) * 12 + i * 4, f = Math.sin(b.flap + i) * 4;
          ctx.beginPath();
          ctx.moveTo(bx - 7, by - f);
          ctx.quadraticCurveTo(bx - 2, by - 2, bx, by);
          ctx.quadraticCurveTo(bx + 2, by - 2, bx + 7, by - f);
          ctx.stroke();
        }
        if (b.x < -200 || b.x > w + 200) birds = null;
      }

      // speed lines behind a fast cursor
      const sp = Math.hypot(m.vx, m.vy);
      if (m.active && sp > 6 && Math.random() < 0.7) trail.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy, life: 1 });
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
          ctx.beginPath();
          ctx.moveTo(s.x + ox - nx * 10, s.y + oy - ny * 10);
          ctx.lineTo(s.x + ox - nx * (10 + len * (0.6 + Math.abs(off) / 30)), s.y + oy - ny * (10 + len * (0.6 + Math.abs(off) / 30)));
          ctx.stroke();
        }
      }

      // click: focus lines + a sound effect
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];
        b.life -= 0.025;
        if (b.life <= 0) {
          bursts.splice(i, 1);
          continue;
        }
        const grow = 1 - b.life;
        ctx.globalAlpha = Math.min(1, b.life * 1.6) * 0.75;
        ctx.fillStyle = INK;
        for (const [a, len, wid] of b.rays) {
          const r0 = 28 + grow * 30, r1 = r0 + len;
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1);
          ctx.lineTo(b.x + Math.cos(a + 0.02 * wid) * r0, b.y + Math.sin(a + 0.02 * wid) * r0);
          ctx.lineTo(b.x + Math.cos(a - 0.02 * wid) * r0, b.y + Math.sin(a - 0.02 * wid) * r0);
          ctx.fill();
        }
        // SFX lettering: white with a thick ink outline, slightly tilted
        ctx.save();
        ctx.translate(b.x, b.y - 4);
        ctx.rotate(-0.12);
        const scale = 0.8 + Math.min(1, grow * 6) * 0.3;
        ctx.scale(scale, scale);
        ctx.font = '900 30px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 6;
        ctx.strokeStyle = INK;
        ctx.strokeText(b.text, 0, 0);
        ctx.fillStyle = '#fbf8f1';
        ctx.fillText(b.text, 0, 0);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      void t;
    },
  };
}
