/**
 * Manga: a page from a black-and-white comic on warm paper.
 * - screentone (halftone dot) sky that gets denser towards the top, like printed shading
 * - an ink line-art rooftop skyline along the bottom with screentone shadows, a water tank, wires
 * - a big inked moon with screentone shading, line-art clouds drifting, a rooftop railing in front
 * - crows perched on the wires (they fly off if the cursor comes close), a few ink birds now and then
 * - line-art petals drifting down, and now and then a gust of manga wind lines
 * - moving the cursor fast leaves a speed line behind it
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
  let crows: { t: number; wire: number; flying: number; vx: number; vy: number; x: number; y: number; back: number }[] = [];
  let petals: { x: number; y: number; vx: number; rot: number; vr: number; s: number }[] = [];
  let gust: { y: number; x: number; life: number } | null = null;
  const wireY = (wire: number, x: number) => {
    // the wires are quadratic curves whose x is linear in t, so y follows directly
    const [y0, sag] = wire ? [h * 0.72, 34] : [h * 0.7, 30];
    const t = (x + 10) / (w + 20);
    return (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag) + t * t * (y0 - 10);
  };
  const drawCrow = (ctx: CanvasRenderingContext2D, x: number, y: number, flying: boolean, flap: number, dir: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = INK;
    ctx.globalAlpha = 0.85;
    if (flying) {
      const f = Math.sin(flap) * 6;
      ctx.beginPath();
      ctx.moveTo(-9, -f);
      ctx.quadraticCurveTo(-3, -2, 0, 0);
      ctx.quadraticCurveTo(3, -2, 9, -f);
      ctx.lineTo(0, 2);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.ellipse(0, -6, 4, 6, 0.2, 0, Math.PI * 2); // body
      ctx.arc(2.5, -12, 2.6, 0, Math.PI * 2); // head
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(4.5, -12.5);
      ctx.lineTo(8, -11.5);
      ctx.lineTo(4.5, -11); // beak
      ctx.moveTo(-3, -2);
      ctx.lineTo(-8, 1);
      ctx.lineTo(-2, 0); // tail
      ctx.fill();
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
    // skyline: line-art buildings with screentone on their shadow sides
    const base = h - Math.min(70, h * 0.09) + 6; // buildings stand just behind the rooftop railing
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
    // the moon: inked outline, screentone shading on its dark side, a couple of craters
    const mx = w * 0.8, my = h * 0.2, mr = Math.min(w, h) * 0.09;
    g.save();
    g.beginPath();
    g.arc(mx, my, mr, 0, Math.PI * 2);
    g.globalAlpha = 1;
    g.fillStyle = '#f6f2ea';
    g.fill();
    g.clip();
    g.globalAlpha = 0.45;
    g.fillStyle = tone(g, 5, 0.32);
    g.beginPath();
    g.arc(mx + mr * 0.55, my + mr * 0.15, mr * 1.05, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.globalAlpha = 0.8;
    g.strokeStyle = INK;
    g.lineWidth = 1.8;
    g.beginPath();
    g.arc(mx, my, mr, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 1;
    g.globalAlpha = 0.45;
    for (const [cx, cy, cr] of [[-0.35, -0.3, 0.16], [-0.1, 0.35, 0.1], [-0.5, 0.2, 0.08]]) {
      g.beginPath();
      g.arc(mx + cx * mr, my + cy * mr, cr * mr, 0, Math.PI * 2);
      g.stroke();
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
      crows = Array.from({ length: 4 }, (_, i) => ({ t: rand(0.15, 0.85), wire: i % 2, flying: 0, vx: 0, vy: 0, x: 0, y: 0, back: 0 }));
      petals = Array.from({ length: 10 }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(0.2, 0.6), rot: rand(0, 6), vr: rand(-0.03, 0.03), s: rand(4, 7) }));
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

      // crows on the wires: get close and they take off, circle away, and come back later
      for (const c of crows) {
        if (!c.flying) {
          c.x = c.t * (w + 20) - 10;
          c.y = wireY(c.wire, c.x);
          if (m.active && Math.hypot(m.x - c.x, m.y - c.y) < 90) {
            c.flying = 1;
            c.vx = (c.x < m.x ? -1 : 1) * rand(2, 3);
            c.vy = -rand(1.5, 2.5);
            c.back = rand(8, 16);
          }
          drawCrow(ctx, c.x, c.y, false, 0, c.t > 0.5 ? -1 : 1);
        } else {
          c.flying += 1 / 60;
          c.x += c.vx;
          c.y += c.vy;
          c.vy = Math.max(-2.5, c.vy - 0.01);
          if (c.x > -30 && c.x < w + 30 && c.y > -30) drawCrow(ctx, c.x, c.y, true, c.flying * 12, Math.sign(c.vx));
          if (c.flying > c.back) {
            c.flying = 0; // lands again somewhere along the wire
            c.t = rand(0.1, 0.9);
          }
        }
      }

      // line-art petals
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      for (const pt of petals) {
        pt.x += pt.vx + (gust ? 2 : 0) + Math.sin(t + pt.s) * 0.2;
        pt.y += 0.4;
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

      // a gust of wind: a few curved strokes sweeping across, now and then
      if (!gust && Math.random() < 0.0015) gust = { y: rand(h * 0.2, h * 0.6), x: -200, life: 1 };
      if (gust) {
        gust.x += 9;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.2;
        for (let k = 0; k < 3; k++) {
          const gy = gust.y + k * 14, gx = gust.x - k * 40;
          ctx.beginPath();
          ctx.moveTo(gx - 140, gy + 6);
          ctx.bezierCurveTo(gx - 60, gy - 10, gx - 10, gy + 10, gx + 40, gy - 6);
          ctx.arc(gx + 46, gy - 14, 8, Math.PI * 0.6, Math.PI * 2.1); // the little curl at the end
          ctx.stroke();
        }
        if (gust.x > w + 200) gust = null;
      }

      // speed lines behind a fast cursor
      const sp = Math.hypot(m.vx, m.vy);
      if (m.active && sp > 6 && Math.random() < 0.35) trail.push({ x: m.x, y: m.y, vx: m.vx, vy: m.vy, life: 1 });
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
        ctx.beginPath();
        ctx.moveTo(s.x - nx * 10, s.y - ny * 10);
        ctx.lineTo(s.x - nx * (10 + len), s.y - ny * (10 + len));
        ctx.stroke();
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
