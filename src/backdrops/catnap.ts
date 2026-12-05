/**
 * Catnap: the /go page's theme. A cosy cat room at night (navy, peach and cream).
 * - a round window with the moon and stars, warm string lights, a wooden floor and a rug
 * - a cat sleeping on top of a cat tree (breathing, little z's)
 * - a cat sitting on the floor whose eyes follow your finger/cursor; tap it for a slow blink and a "prr"
 * - a cat that strolls across the floor now and then (and stops to look at you if you're close)
 * - toys: yarn balls and a toy mouse with real gravity (they fall down), you can grab and fling them;
 *   the sitting cat swats anything that rolls within reach
 * - tap empty space: little paw prints
 * Works with touch.
 */
import { rand, type Effect } from './kit';

interface Toy { x: number; y: number; vx: number; vy: number; r: number; kind: 'yarn' | 'mouse'; c: string; rot: number }

const FUR = { tabby: '#e39550', tabbyDark: '#b8692c', grey: '#8f93a8', greyDark: '#6c7086', black: '#24222e', cream: '#fbe9d0', pink: '#f2a6a6' };

export default function catnap(colors: string[]): Effect {
  const [accent] = colors;
  let w = 0, h = 0;
  let wall: HTMLCanvasElement | null = null;
  let stars: { x: number; y: number; s: number }[] = [];
  let toys: Toy[] = [];
  let grabbed: Toy | null = null;
  let prints: { x: number; y: number; a: number; life: number }[] = [];
  let zs: { x: number; y: number; life: number }[] = [];
  let purrs: { x: number; y: number; life: number }[] = [];
  let blink = 0; // 0 open … 1 closed (slow blink)
  let blinkAt = rand(4, 8);
  let swat = 0; // paw swipe animation, 1 → 0
  let swatDir = 1;
  let look = { x: 0, y: 0 }; // where the sitting cat looks
  let walker: { x: number; dir: number; t: number; pause: number } | null = null;
  let nextWalker = rand(8, 16);

  const portrait = () => h > w;
  const floorY = () => h - Math.max(50, h * 0.1);
  const unit = () => Math.max(26, Math.min(48, Math.min(w, h) / 10)); // cat size
  const sitter = () => ({ x: w * (portrait() ? 0.18 : 0.14), y: floorY() + 4 });
  const tree = () => ({ x: w * (portrait() ? 0.86 : 0.88), top: h * (portrait() ? 0.2 : 0.3) });
  const windowC = () => ({ x: w * (portrait() ? 0.27 : 0.2), y: h * (portrait() ? 0.12 : 0.2), r: Math.min(w, h) * (portrait() ? 0.15 : 0.14) });

  /** Wall with a faint pattern of tiny paw prints, the floor and the rug (static). */
  const buildWall = () => {
    wall = document.createElement('canvas');
    wall.width = w;
    wall.height = h;
    const g = wall.getContext('2d')!;
    const bg = g.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#141a35');
    bg.addColorStop(1, '#1e1d3f');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(251,233,208,0.045)';
    for (let y = 30; y < floorY() - 20; y += 70) {
      for (let x = ((y / 70) % 2) * 35 + 20; x < w; x += 70) pawShape(g, x, y, 5, 0.4);
    }
    // skirting board + wooden floor planks
    const fy = floorY();
    g.fillStyle = '#2a2140';
    g.fillRect(0, fy - 10, w, 10);
    const fl = g.createLinearGradient(0, fy, 0, h);
    fl.addColorStop(0, '#4a3326');
    fl.addColorStop(1, '#2e2018');
    g.fillStyle = fl;
    g.fillRect(0, fy, w, h - fy);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 1;
    for (let y = fy + 12; y < h; y += 14) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(w, y);
      g.stroke();
    }
    // round rug
    g.fillStyle = 'rgba(242,166,166,0.35)';
    g.beginPath();
    g.ellipse(w * 0.5, fy + (h - fy) * 0.5, w * 0.32, (h - fy) * 0.32, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(251,233,208,0.3)';
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(w * 0.5, fy + (h - fy) * 0.5, w * 0.27, (h - fy) * 0.24, 0, 0, Math.PI * 2);
    g.stroke();
  };

  /** A paw print: one big pad and four toes. */
  function pawShape(g: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.beginPath();
    g.ellipse(0, r * 0.5, r * 1.1, r * 0.9, 0, 0, Math.PI * 2);
    for (const [tx, ty] of [[-1.2, -0.7], [-0.45, -1.35], [0.45, -1.35], [1.2, -0.7]]) {
      g.moveTo(tx * r + r * 0.42, ty * r);
      g.ellipse(tx * r, ty * r, r * 0.42, r * 0.5, 0, 0, Math.PI * 2);
    }
    g.fill();
    g.restore();
  }

  /** Front-facing cat head: proportions kept simple and cute (big eyes low on the face, small nose, "w" mouth). */
  const catHead = (ctx: CanvasRenderingContext2D, x: number, y: number, u: number, fur: string, dark: string, eyes: 'open' | 'closed', gaze = { x: 0, y: 0 }) => {
    // ears (behind the head): outer fur + inner pink
    for (const sx of [-1, 1]) {
      ctx.fillStyle = fur;
      ctx.beginPath();
      ctx.moveTo(x + sx * 0.42 * u, y - 0.12 * u);
      ctx.lineTo(x + sx * 0.36 * u, y - 0.62 * u);
      ctx.lineTo(x + sx * 0.08 * u, y - 0.36 * u);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = FUR.pink;
      ctx.beginPath();
      ctx.moveTo(x + sx * 0.36 * u, y - 0.2 * u);
      ctx.lineTo(x + sx * 0.33 * u, y - 0.5 * u);
      ctx.lineTo(x + sx * 0.16 * u, y - 0.34 * u);
      ctx.closePath();
      ctx.fill();
    }
    // head: a soft, slightly wide oval
    ctx.fillStyle = fur;
    ctx.beginPath();
    ctx.ellipse(x, y, 0.47 * u, 0.4 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // forehead stripes
    ctx.strokeStyle = dark;
    ctx.lineWidth = 0.05 * u;
    ctx.lineCap = 'round';
    for (const dx of [-0.1, 0, 0.1]) {
      ctx.beginPath();
      ctx.moveTo(x + dx * u, y - 0.36 * u);
      ctx.lineTo(x + dx * u * 0.8, y - 0.22 * u);
      ctx.stroke();
    }
    // muzzle
    ctx.fillStyle = FUR.cream;
    ctx.beginPath();
    ctx.ellipse(x - 0.08 * u, y + 0.15 * u, 0.13 * u, 0.1 * u, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 0.08 * u, y + 0.15 * u, 0.13 * u, 0.1 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // eyes
    for (const sx of [-1, 1]) {
      const ex = x + sx * 0.18 * u, ey = y - 0.02 * u;
      if (eyes === 'open') {
        ctx.fillStyle = '#cfe36a';
        ctx.beginPath();
        ctx.ellipse(ex, ey, 0.09 * u, 0.1 * u, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1a1420';
        ctx.beginPath();
        ctx.ellipse(ex + gaze.x * 0.035 * u, ey + gaze.y * 0.03 * u, 0.035 * u, 0.08 * u, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.arc(ex - 0.03 * u, ey - 0.04 * u, 0.018 * u, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = dark;
        ctx.lineWidth = 0.035 * u;
        ctx.beginPath();
        ctx.arc(ex, ey - 0.02 * u, 0.08 * u, 0.25 * Math.PI, 0.75 * Math.PI);
        ctx.stroke();
      }
    }
    // nose + mouth
    ctx.fillStyle = FUR.pink;
    ctx.beginPath();
    ctx.moveTo(x - 0.045 * u, y + 0.08 * u);
    ctx.lineTo(x + 0.045 * u, y + 0.08 * u);
    ctx.lineTo(x, y + 0.13 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 0.025 * u;
    ctx.beginPath();
    ctx.moveTo(x, y + 0.13 * u);
    ctx.quadraticCurveTo(x - 0.03 * u, y + 0.2 * u, x - 0.07 * u, y + 0.17 * u);
    ctx.moveTo(x, y + 0.13 * u);
    ctx.quadraticCurveTo(x + 0.03 * u, y + 0.2 * u, x + 0.07 * u, y + 0.17 * u);
    ctx.stroke();
    // whiskers
    ctx.strokeStyle = 'rgba(251,233,208,0.7)';
    ctx.lineWidth = 0.015 * u;
    for (const sx of [-1, 1]) {
      for (const k of [-1, 0, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + sx * 0.18 * u, y + 0.15 * u);
        ctx.lineTo(x + sx * 0.52 * u, y + (0.1 + k * 0.07) * u);
        ctx.stroke();
      }
    }
  };

  /** The sitting cat (orange tabby), front view. */
  const drawSitter = (ctx: CanvasRenderingContext2D, t: number) => {
    const { x, y } = sitter();
    const u = unit() * 1.6;
    // tail curling round the front, swaying
    const sway = Math.sin(t * 1.4) * 0.08;
    ctx.strokeStyle = FUR.tabby;
    ctx.lineWidth = 0.16 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 0.3 * u, y - 0.1 * u);
    ctx.quadraticCurveTo(x + (0.75 + sway) * u, y - 0.1 * u, x + (0.6 + sway) * u, y - 0.55 * u);
    ctx.stroke();
    // body (a pear) + chest
    ctx.fillStyle = FUR.tabby;
    ctx.beginPath();
    ctx.ellipse(x, y - 0.42 * u, 0.42 * u, 0.48 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = FUR.cream;
    ctx.beginPath();
    ctx.ellipse(x, y - 0.5 * u, 0.2 * u, 0.3 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // front paws (one lifts to swat)
    for (const sx of [-1, 1]) {
      const lift = sx === swatDir ? swat : 0;
      ctx.fillStyle = FUR.cream;
      ctx.beginPath();
      ctx.ellipse(x + sx * (0.14 + lift * 0.35) * u, y - 0.04 * u - lift * 0.3 * u, 0.1 * u, 0.07 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // head looks towards what it's watching
    const hx = x + look.x * 0.06 * u, hy = y - 1.0 * u + look.y * 0.03 * u;
    catHead(ctx, hx, hy, u, FUR.tabby, FUR.tabbyDark, blink > 0.5 ? 'closed' : 'open', look);
  };

  /** The sleeping cat (grey), curled up on the top of the cat tree. */
  const drawSleeper = (ctx: CanvasRenderingContext2D, x: number, y: number, t: number) => {
    const u = unit() * 1.2;
    const br = 1 + Math.sin(t * 1.3) * 0.03;
    ctx.fillStyle = FUR.grey;
    ctx.beginPath();
    ctx.ellipse(x, y - 0.32 * u * br, 0.62 * u, 0.34 * u * br, 0, 0, Math.PI * 2); // curled body
    ctx.fill();
    // tail wrapped around the front
    ctx.strokeStyle = FUR.greyDark;
    ctx.lineWidth = 0.14 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 0.55 * u, y - 0.2 * u);
    ctx.quadraticCurveTo(x + 0.2 * u, y + 0.02 * u, x - 0.35 * u, y - 0.06 * u);
    ctx.stroke();
    // head resting on the front, eyes shut
    const hx = x - 0.38 * u, hy = y - 0.42 * u;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(-0.25);
    catHead(ctx, 0, 0, u * 0.85, FUR.grey, FUR.greyDark, 'closed');
    ctx.restore();
  };

  /** The walking cat (black), side view: legs swing, tail up. */
  const drawWalker = (ctx: CanvasRenderingContext2D, wk: { x: number; dir: number; t: number; pause: number }) => {
    const u = unit() * 1.3;
    const y = floorY() + 2;
    const step = wk.pause > 0 ? 0 : Math.sin(wk.t * 9);
    ctx.save();
    ctx.translate(wk.x, y);
    ctx.scale(wk.dir, 1);
    ctx.strokeStyle = FUR.black;
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.12 * u;
    // legs (two pairs, opposite phase)
    for (const [lx, ph] of [[-0.42, 1], [-0.28, -1], [0.3, -1], [0.44, 1]] as [number, number][]) {
      ctx.beginPath();
      ctx.moveTo(lx * u, -0.42 * u);
      ctx.lineTo((lx + step * ph * 0.1) * u, 0);
      ctx.stroke();
    }
    // tail up with a curl at the tip
    ctx.lineWidth = 0.1 * u;
    ctx.beginPath();
    ctx.moveTo(-0.55 * u, -0.6 * u);
    ctx.bezierCurveTo(-0.85 * u, -0.9 * u, -0.7 * u, -1.35 * u, -0.85 * u + Math.sin(wk.t * 3) * 0.06 * u, -1.45 * u);
    ctx.stroke();
    // body
    ctx.fillStyle = FUR.black;
    ctx.beginPath();
    ctx.ellipse(0, -0.6 * u, 0.62 * u, 0.26 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // head (side) with ears and one yellow eye
    const hx = 0.62 * u, hy = -0.82 * u;
    ctx.beginPath();
    ctx.arc(hx, hy, 0.24 * u, 0, Math.PI * 2);
    ctx.moveTo(hx - 0.14 * u, hy - 0.14 * u);
    ctx.lineTo(hx - 0.1 * u, hy - 0.42 * u);
    ctx.lineTo(hx + 0.04 * u, hy - 0.2 * u);
    ctx.moveTo(hx + 0.04 * u, hy - 0.2 * u);
    ctx.lineTo(hx + 0.12 * u, hy - 0.42 * u);
    ctx.lineTo(hx + 0.2 * u, hy - 0.12 * u);
    ctx.fill();
    ctx.fillStyle = '#e8d34a';
    ctx.beginPath();
    ctx.ellipse(hx + 0.1 * u, hy - 0.02 * u, 0.05 * u, 0.06 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  const drawTree = (ctx: CanvasRenderingContext2D, t: number) => {
    const { x, top } = tree();
    const fy = floorY();
    const pw = Math.max(14, unit() * 0.4);
    // rope-wrapped post
    ctx.fillStyle = '#c9a77a';
    ctx.fillRect(x - pw / 2, top, pw, fy - top);
    ctx.strokeStyle = 'rgba(90,60,30,0.45)';
    ctx.lineWidth = 2;
    for (let y = top + 6; y < fy; y += 7) {
      ctx.beginPath();
      ctx.moveTo(x - pw / 2, y);
      ctx.lineTo(x + pw / 2, y + 3);
      ctx.stroke();
    }
    // platforms (carpeted)
    const pl = unit() * 2.2;
    for (const [py, k] of [[top, 1], [top + (fy - top) * 0.5, 0.8]] as [number, number][]) {
      ctx.fillStyle = '#7a5aa6';
      ctx.fillRect(x - (pl * k) / 2, py - 10, pl * k, 12);
      ctx.fillStyle = '#8f6dbd';
      ctx.fillRect(x - (pl * k) / 2, py - 10, pl * k, 3);
    }
    ctx.fillStyle = '#7a5aa6';
    ctx.fillRect(x - pl * 0.6, fy - 8, pl * 1.2, 8); // base
    drawSleeper(ctx, x, top - 10, t);
  };

  return {
    touch: true,
    capturing: () => grabbed !== null,
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildWall();
      const wc = windowC();
      stars = Array.from({ length: 16 }, () => {
        const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * wc.r * 0.85;
        return { x: wc.x + Math.cos(a) * r, y: wc.y + Math.sin(a) * r, s: rand(0, 6) };
      });
      const fy = floorY();
      toys = [
        { x: w * 0.5, y: fy - 120, vx: 1.5, vy: 0, r: Math.max(11, unit() * 0.38), kind: 'yarn', c: accent, rot: 0 },
        { x: w * 0.7, y: fy - 200, vx: -1, vy: 0, r: Math.max(9, unit() * 0.3), kind: 'yarn', c: '#7fb7d9', rot: 0 },
        { x: w * 0.4, y: fy - 60, vx: 0, vy: 0, r: Math.max(9, unit() * 0.3), kind: 'mouse', c: '#b9b4c9', rot: 0 },
      ];
      look = { x: 0, y: 0 };
    },
    click(x, y) {
      const s = sitter(), u = unit() * 1.6;
      if (Math.hypot(x - s.x, y - (s.y - 0.8 * u)) < u * 0.9) {
        blink = 1.6; // slow blink = cat for "I like you"
        purrs.push({ x: s.x + 0.4 * u, y: s.y - 1.4 * u, life: 1 });
        return;
      }
      const hit = toys.find((b) => Math.hypot(b.x - x, b.y - y) < b.r + 24);
      if (hit) {
        grabbed = hit;
        return;
      }
      prints.push({ x: x - 8, y: y + 6, a: -0.3, life: 1 }, { x: x + 10, y: y - 10, a: 0.2, life: 1.15 });
    },
    frame({ ctx, t, mouse: m }) {
      if (wall) ctx.drawImage(wall, 0, 0);
      const wc = windowC();
      // round window: night sky, moon and twinkling stars, a cross frame
      ctx.save();
      ctx.beginPath();
      ctx.arc(wc.x, wc.y, wc.r, 0, Math.PI * 2);
      ctx.clip();
      const sky = ctx.createLinearGradient(0, wc.y - wc.r, 0, wc.y + wc.r);
      sky.addColorStop(0, '#0b1030');
      sky.addColorStop(1, '#2b2b63');
      ctx.fillStyle = sky;
      ctx.fillRect(wc.x - wc.r, wc.y - wc.r, wc.r * 2, wc.r * 2);
      for (const s of stars) {
        ctx.globalAlpha = 0.4 + Math.sin(t * 2 + s.s) * 0.35;
        ctx.fillStyle = '#fff6dc';
        ctx.fillRect(s.x, s.y, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#fff1c9';
      ctx.beginPath();
      ctx.arc(wc.x + wc.r * 0.35, wc.y - wc.r * 0.3, wc.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a1f45';
      ctx.beginPath();
      ctx.arc(wc.x + wc.r * 0.43, wc.y - wc.r * 0.36, wc.r * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = '#3b2f5c';
      ctx.lineWidth = Math.max(6, wc.r * 0.08);
      ctx.beginPath();
      ctx.arc(wc.x, wc.y, wc.r, 0, Math.PI * 2);
      ctx.moveTo(wc.x - wc.r, wc.y);
      ctx.lineTo(wc.x + wc.r, wc.y);
      ctx.moveTo(wc.x, wc.y - wc.r);
      ctx.lineTo(wc.x, wc.y + wc.r);
      ctx.stroke();

      // string lights across the top
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.02);
      ctx.quadraticCurveTo(w / 2, h * 0.09, w, h * 0.02);
      ctx.stroke();
      const n = Math.round(w / 45);
      for (let i = 1; i < n; i++) {
        const k = i / n, bx = k * w, by = h * 0.02 + 2 * k * (1 - k) * h * 0.07 * 2;
        const on = 0.65 + Math.sin(t * 1.5 + i * 1.7) * 0.35;
        const g = ctx.createRadialGradient(bx, by + 6, 0, bx, by + 6, 18);
        g.addColorStop(0, `rgba(255,214,150,${0.5 * on})`);
        g.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = g;
        ctx.fillRect(bx - 18, by - 12, 36, 36);
        ctx.fillStyle = `rgba(255,226,170,${0.6 + on * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(bx, by + 6, 3, 4.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      drawTree(ctx, t);
      // sleeping z's
      if (Math.random() < 0.01) {
        const tr = tree();
        zs.push({ x: tr.x - unit() * 0.3, y: tr.top - unit() * 1.2, life: 1 });
      }
      ctx.font = '700 14px "Space Grotesk", system-ui, sans-serif';
      for (let i = zs.length - 1; i >= 0; i--) {
        const z = zs[i];
        z.y -= 0.35;
        z.x += Math.sin(t * 2 + i) * 0.2;
        z.life -= 0.008;
        ctx.globalAlpha = Math.max(0, z.life) * 0.8;
        ctx.fillStyle = FUR.cream;
        ctx.fillText('z', z.x, z.y);
        if (z.life <= 0) zs.splice(i, 1);
      }
      ctx.globalAlpha = 1;

      // the sitting cat watches the cursor/finger (or the nearest toy when there's no cursor)
      const s = sitter(), u = unit() * 1.6;
      let tx: number, ty: number;
      if (m.active) [tx, ty] = [m.x, m.y];
      else {
        const near = toys.reduce((a, b) => (Math.abs(b.x - s.x) < Math.abs(a.x - s.x) ? b : a), toys[0]);
        [tx, ty] = [near?.x ?? s.x, near?.y ?? s.y];
      }
      const dx = tx - s.x, dy = ty - (s.y - u);
      const d = Math.hypot(dx, dy) || 1;
      look.x += ((dx / d) * Math.min(1, d / 150) - look.x) * 0.12;
      look.y += ((dy / d) * Math.min(1, d / 150) - look.y) * 0.12;
      blinkAt -= 1 / 60;
      if (blinkAt <= 0) {
        blink = 1.1;
        blinkAt = rand(4, 9);
      }
      blink = Math.max(0, blink - 1 / 60 / 0.25);
      swat = Math.max(0, swat - 1 / 60 / 0.3);

      // toys: real gravity (down), floor and wall bounces, grab and fling
      const fy = floorY() + 4;
      for (const b of toys) {
        if (b === grabbed) {
          if (!m.down) grabbed = null;
          else {
            b.vx = (m.x - b.x) * 0.35;
            b.vy = (m.y - b.y) * 0.35;
            b.x += b.vx;
            b.y += b.vy;
            continue;
          }
        }
        b.vy += 0.45; // gravity pulls down
        b.vx *= 0.995;
        b.x += b.vx;
        b.y += b.vy;
        if (b.y > fy - b.r) {
          b.y = fy - b.r;
          b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * 0.5 : 0;
          b.vx *= 0.96; // rolling friction on the floor
        }
        if (b.x < b.r) [b.x, b.vx] = [b.r, Math.abs(b.vx) * 0.7];
        if (b.x > w - b.r) [b.x, b.vx] = [w - b.r, -Math.abs(b.vx) * 0.7];
        if (b.y < b.r) [b.y, b.vy] = [b.r, Math.abs(b.vy) * 0.6];
        b.rot += b.vx / b.r;
        // the cat swats anything that rolls within reach
        if (swat === 0 && Math.abs(b.x - s.x) < u * 0.75 && b.y > fy - u * 0.8 && b !== grabbed) {
          swat = 1;
          swatDir = b.x > s.x ? 1 : -1;
          b.vx = swatDir * rand(5, 8);
          b.vy = -rand(4, 7);
        }
      }
      for (let i = 0; i < toys.length; i++) {
        for (let j = i + 1; j < toys.length; j++) {
          const a = toys[i], c = toys[j];
          const ddx = c.x - a.x, ddy = c.y - a.y, dd = Math.hypot(ddx, ddy) || 1, min = a.r + c.r;
          if (dd < min) {
            const nx = ddx / dd, ny = ddy / dd, push = (min - dd) / 2;
            a.x -= nx * push;
            a.y -= ny * push;
            c.x += nx * push;
            c.y += ny * push;
            const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
            if (rel < 0) {
              a.vx += rel * nx * 0.85;
              a.vy += rel * ny * 0.85;
              c.vx -= rel * nx * 0.85;
              c.vy -= rel * ny * 0.85;
            }
          }
        }
      }

      // walking cat: comes by now and then, pauses to look if you're close
      nextWalker -= 1 / 60;
      if (!walker && nextWalker <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        walker = { x: dir > 0 ? -60 : w + 60, dir, t: 0, pause: 0 };
        nextWalker = rand(25, 45);
      }
      if (walker) {
        walker.t += 1 / 60;
        const close = m.active && Math.abs(m.x - walker.x) < 90 && m.y > floorY() - 120;
        if (close && walker.pause <= 0) walker.pause = 1.5;
        walker.pause -= 1 / 60;
        if (walker.pause <= 0) walker.x += walker.dir * 1.3;
        drawWalker(ctx, walker);
        if (walker.x < -100 || walker.x > w + 100) walker = null;
      }

      drawSitter(ctx, t);
      for (const b of toys) {
        ctx.save();
        ctx.translate(b.x, b.y);
        if (b.kind === 'yarn') {
          ctx.rotate(b.rot);
          ctx.fillStyle = b.c;
          ctx.beginPath();
          ctx.arc(0, 0, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.3)';
          ctx.lineWidth = 1.2;
          for (const a of [-0.6, 0, 0.6]) {
            ctx.beginPath();
            ctx.ellipse(0, 0, b.r * 0.95, b.r * 0.35, a, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          // toy mouse: grey body, pink ear and a string tail
          const dir = b.vx >= 0 ? 1 : -1;
          ctx.scale(dir, 1);
          ctx.fillStyle = b.c;
          ctx.beginPath();
          ctx.ellipse(0, 0, b.r * 1.3, b.r * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = FUR.pink;
          ctx.beginPath();
          ctx.arc(b.r * 0.5, -b.r * 0.7, b.r * 0.38, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1a1420';
          ctx.beginPath();
          ctx.arc(b.r * 0.95, -b.r * 0.15, b.r * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-b.r * 1.25, 0);
          ctx.quadraticCurveTo(-b.r * 2, -b.r * 0.6, -b.r * 2.6, b.r * 0.1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // paw prints and purrs
      ctx.fillStyle = accent;
      for (let i = prints.length - 1; i >= 0; i--) {
        const p = prints[i];
        p.life -= 0.012;
        ctx.globalAlpha = Math.max(0, Math.min(1, p.life)) * 0.7;
        pawShape(ctx, p.x, p.y, 6, p.a);
        if (p.life <= 0) prints.splice(i, 1);
      }
      ctx.font = '600 15px "Space Grotesk", system-ui, sans-serif';
      for (let i = purrs.length - 1; i >= 0; i--) {
        const p = purrs[i];
        p.y -= 0.5;
        p.life -= 0.012;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = accent;
        ctx.fillText('prr ♥', p.x, p.y);
        if (p.life <= 0) purrs.splice(i, 1);
      }
      ctx.globalAlpha = 1;
    },
  };
}
