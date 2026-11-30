/**
 * Cyberpunk: a digital city at night.
 * - three layers of spaced-out towers with flickering windows, vertical Japanese neon signs and animated
 *   billboard ads; parallax with the cursor
 * - slanted rain with splashes on the street
 * - busy sky traffic: flying cars (AVs) in lanes at different depths
 * - a holographic scanner follows the cursor and glitches the slices around it
 * - click: a glitch burst with data packets streaking out
 */
import { bit, pick, rand, stepBits, type Bit, type Effect } from './kit';

interface Ad { w: number; h: number; y: number; words: string[]; c1: string; c2: string; seed: number; side: number }
interface Building {
  x: number; w: number; h: number; layer: number; antenna: boolean;
  windows: { x: number; y: number; on: boolean; c: string }[];
  sign?: { text: string; c: string; y: number; side: number };
  ad?: Ad;
}

/** Neon signs: Japanese only. */
const SIGNS = ['サモイロフ', 'ラーメン', 'ゲーム', 'セーブ', 'ネオン', 'バー', '電脳', '夜市', '寿司', 'カラオケ', 'ホテル', '二十四時', '薬', '酒場'];
/** Billboard ads: a few slides each, cycling. */
const ADS = [
  ['ネオコーラ', '新発売', '冷たい!'],
  ['電脳スシ', '今すぐ', '注文'],
  ['セーブポイント', 'ゲーム', 'いつでも'],
  ['ドリーム社', '未来へ', 'ようこそ'],
  ['クローム', '強化', '安心'],
  ['夜のラジオ', '88.9', 'ON AIR'],
];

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
      // back layer fairly dense; nearer layers have streets between towers
      let x = rand(-60, 20);
      while (x < w + 40) {
        const bw = rand(36, 90) * (1 + layer * 0.25);
        const tall = Math.random() < 0.25;
        const bh = h * (0.16 + layer * 0.06) + rand(0, h * (0.1 + layer * 0.05)) + (tall ? h * 0.12 : 0);
        const windows: Building['windows'] = [];
        for (let wy = 10; wy < bh - 10; wy += 12) {
          // lit floors come in bands, not a uniform grid of dots
          const floorLit = Math.random() < 0.45;
          for (let wx = 6; wx < bw - 6; wx += 10) {
            if (floorLit && Math.random() < 0.5) windows.push({ x: wx, y: wy, on: Math.random() < 0.75, c: pick(['#ffe9a8', '#7df9ff', '#ff9ad5', '#fff3c4']) });
          }
        }
        const b: Building = { x, w: bw, h: bh, layer, windows, antenna: tall && Math.random() < 0.7 };
        if (layer >= 1 && Math.random() < (layer === 2 ? 0.45 : 0.25)) {
          b.sign = { text: pick(SIGNS), c: pick([yellow, cyan, magenta]), y: rand(16, Math.max(20, bh * 0.35)), side: Math.random() < 0.5 ? -1 : 1 };
        }
        if (layer >= 1 && bw > 60 && Math.random() < 0.4) {
          const aw = Math.min(bw * 0.85, 120), ah = aw * rand(0.5, 0.65);
          b.ad = { w: aw, h: ah, y: rand(bh * 0.12, Math.max(bh * 0.13, bh * 0.5 - ah)), words: pick(ADS), c1: pick([magenta, cyan, '#7b2cff']), c2: pick([yellow, cyan, magenta]), seed: rand(0, 100), side: 0 };
        }
        buildings.push(b);
        x += bw + (layer === 0 ? rand(4, 30) : rand(30, 110) * (1 + layer * 0.3));
      }
    }
  };

  const drawSign = (ctx: CanvasRenderingContext2D, b: Building, bx: number, by: number, t: number) => {
    const sg = b.sign!;
    const flick = Math.sin(t * 13 + b.x) > -0.9 || Math.random() < 0.5;
    const size = 13 + b.layer * 2;
    const chars = [...sg.text];
    // a vertical sign hanging off the side of the building
    const sx = sg.side < 0 ? bx - size * 0.9 : bx + b.w + size * 0.1;
    const top = by + sg.y;
    const bh = chars.length * (size + 2) + 8;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#05040b';
    ctx.fillRect(sx - 3, top - 4, size + 6, bh);
    ctx.globalAlpha = flick ? 0.95 : 0.2;
    ctx.strokeStyle = sg.c;
    ctx.lineWidth = 1;
    ctx.strokeRect(sx - 3, top - 4, size + 6, bh);
    ctx.font = `700 ${size}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillStyle = sg.c;
    ctx.shadowColor = sg.c;
    ctx.shadowBlur = 12;
    chars.forEach((ch, i) => ctx.fillText(ch, sx + size / 2, top + i * (size + 2)));
    ctx.shadowBlur = 0;
    ctx.textBaseline = 'alphabetic';
  };

  const drawAd = (ctx: CanvasRenderingContext2D, b: Building, bx: number, by: number, t: number) => {
    const ad = b.ad!;
    const ax = bx + (b.w - ad.w) / 2, ay = by + ad.y;
    const slide = Math.floor((t + ad.seed) / 3.2) % ad.words.length;
    const intoSlide = ((t + ad.seed) % 3.2) / 3.2;
    const flick = intoSlide < 0.04 ? Math.random() < 0.5 : true; // stutters when it changes slide
    ctx.save();
    ctx.beginPath();
    ctx.rect(ax, ay, ad.w, ad.h);
    ctx.clip(); // nothing draws outside the screen
    // screen
    const g = ctx.createLinearGradient(ax, ay, ax + ad.w, ay + ad.h);
    g.addColorStop(0, ad.c1);
    g.addColorStop(1, '#0a0716');
    ctx.globalAlpha = flick ? 0.5 + b.layer * 0.12 : 0.15;
    ctx.fillStyle = g;
    ctx.fillRect(ax, ay, ad.w, ad.h);
    // scanlines
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#000';
    for (let y = ay; y < ay + ad.h; y += 3) ctx.fillRect(ax, y, ad.w, 1);
    // pulsing logo circle + the slide's word
    ctx.globalAlpha = flick ? 0.9 : 0.2;
    const pulse = 1 + Math.sin(t * 3 + ad.seed) * 0.08;
    ctx.fillStyle = ad.c2;
    ctx.shadowColor = ad.c2;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(ax + ad.h * 0.32, ay + ad.h * 0.45, ad.h * 0.2 * pulse, 0, Math.PI * 2);
    ctx.fill();
    const word = ad.words[slide];
    const room = ad.w - ad.h * 0.6 - 6;
    let fs = Math.min(ad.h * 0.32, 22);
    ctx.font = `800 ${fs}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    const tw = ctx.measureText(word).width;
    if (tw > room) {
      fs = Math.max(6, fs * (room / tw));
      ctx.font = `800 ${fs}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.shadowColor = ad.c1;
    ctx.fillText(word, ax + ad.h * 0.6, ay + ad.h * 0.45 + fs * 0.35);
    ctx.shadowBlur = 0;
    // ticker bar along the bottom
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = ad.c2;
    ctx.fillRect(ax, ay + ad.h - 4, ad.w * ((t * 0.4 + ad.seed) % 1), 2);
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = ad.c2;
    ctx.lineWidth = 1;
    ctx.strokeRect(ax + 0.5, ay + 0.5, ad.w - 1, ad.h - 1);
    ctx.restore();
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
        if (b.antenna) {
          ctx.globalAlpha = 0.7;
          ctx.fillStyle = ['#0d0b1e', '#0a0917', '#07060f'][b.layer];
          ctx.fillRect(bx + b.w / 2 - 1, by - 26, 2, 26);
          ctx.globalAlpha = Math.sin(t * 3 + b.x) > 0.6 ? 0.9 : 0.15;
          ctx.fillStyle = magenta;
          ctx.fillRect(bx + b.w / 2 - 1.5, by - 28, 3, 3);
        }
        if (b.ad) drawAd(ctx, b, bx, by, t);
        if (b.sign) drawSign(ctx, b, bx, by, t);
      }

      // flying cars / drones
      // sky traffic in lanes: each depth has its own lanes and speed
      if (cars.length < 10 && Math.random() < 0.045) {
        const layer = Math.floor(rand(0, 3));
        const lane = Math.floor(rand(0, 3));
        const dir = lane % 2 ? 1 : -1;
        const y = h * (0.14 + layer * 0.1 + lane * 0.07) + rand(-6, 6);
        cars.push({ x: dir > 0 ? -40 : w + 40, y, vx: dir * rand(1.6, 3.4) * (1 + layer * 0.6), layer, c: pick([cyan, magenta, yellow]) });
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
