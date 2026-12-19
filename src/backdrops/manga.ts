/**
 * Manga: a page from a black-and-white comic on warm paper.
 * - screentone (halftone dot) sky that gets denser towards the top, like printed shading
 * - an ink line-art rooftop skyline along the bottom with screentone shadows, a water tank, wires
 * - line-art clouds of different sizes and shapes drifting (some with screentone shading), a rooftop railing in front
 * - crows perched on the wires (they fly off if the cursor comes close), a few ink birds now and then
 * - line-art petals drifting down, and now and then a gust of manga wind lines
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
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildLayer();
      // clouds: big cumulus, long flat streaks and small puffs, some shaded with screentone
      const kinds = ['heap', 'streak', 'puff', 'heap', 'streak', 'puff', 'heap'];
      clouds = kinds.map((kind, i) => {
        const n = kind === 'heap' ? 7 : kind === 'streak' ? 6 : 3;
        const puffs: [number, number, number][] = Array.from({ length: n }, (_, k) => {
          const mid = 1 - Math.abs(k - (n - 1) / 2) / ((n + 1) / 2);
          return kind === 'streak'
            ? [(k - (n - 1) / 2) * 30 + rand(-6, 6), rand(-4, 4), rand(10, 16)]
            : [(k - (n - 1) / 2) * 24 + rand(-6, 6), -mid * (kind === 'heap' ? 26 : 8) + rand(-6, 4), rand(14, 22) + mid * (kind === 'heap' ? 14 : 4)];
        });
        return {
          x: (i / kinds.length) * w + rand(-40, 40), y: rand(h * 0.06, h * 0.48), s: kind === 'puff' ? rand(0.6, 0.9) : rand(0.9, 1.5),
          speed: rand(0.03, 0.09), puffs, toned: Math.random() < 0.4, stretch: kind === 'streak' ? 0.55 : 1,
        };
      });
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

      // every crow up in the air at once
      if (home && crows.length >= 3 && crows.every((c) => c.flying)) badgeEvent('scatter');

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
