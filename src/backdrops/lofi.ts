/**
 * Midnight (lo-fi room): the /go page's theme. A cosy room at night, seen from a three-quarter angle.
 * - an angled window on the back wall: rain on the glass, a city outside; a cat sleeping on the sill
 *   (tail swishing, ears twitching, eyes opening now and then; tap it and it wakes up with a little "prr")
 * - a desk running diagonally across the bottom: a lamp that's ON (bulb, light cone, warm pool on the desk),
 *   headphones lying on the desk, a stack of books, a steaming mug, a plant on the sill
 * - physics toys: a ball of yarn and a few music notes that bounce off the walls, the desk and each other;
 *   grab and fling them with a finger or the mouse
 * - visualiser bars along the front edge: they breathe, react to movement, and pulse when you tap
 * Works with touch (the page is mostly seen on phones).
 */
import { rand, type Effect } from './kit';

interface Body { x: number; y: number; vx: number; vy: number; r: number; kind: 'yarn' | 'note'; glyph: string; rot: number; vr: number }

export default function lofi(colors: string[]): Effect {
  const [accent, teal] = colors;
  let w = 0, h = 0;
  let city: HTMLCanvasElement | null = null;
  let drops: { x: number; y: number; r: number; vy: number; trail: number }[] = [];
  let streaks: { x: number; y: number; l: number; s: number }[] = [];
  let bars: { h: number; v: number; seed: number }[] = [];
  const pulses: { x: number; t: number }[] = [];
  let bodies: Body[] = [];
  let grabbed: Body | null = null;
  let energy = 0;
  // cat state
  let catWake = 0; // 0 asleep … 1 awake
  let catBlinkAt = rand(6, 12);
  let earTwitch = 0;
  let purrs: { x: number; y: number; life: number }[] = [];

  // ---------- layout (portrait-first) ----------
  const portrait = () => h > w;
  /** window corners: the wall recedes to the right, so the right edge is shorter */
  const win = () => {
    const p = portrait();
    const x0 = w * (p ? 0.05 : 0.12), x1 = w * (p ? 0.95 : 0.8);
    const top = h * (p ? 0.025 : 0.07), bot = h * (p ? 0.26 : 0.55); // phones: window up top, the page sits below the sill
    const drop = (bot - top) * 0.12;
    return { x0, x1, tl: top, tr: top + drop, bl: bot, br: bot - drop * 0.6 };
  };
  const sillY = (x: number) => {
    const r = win();
    return r.bl + ((r.br - r.bl) * (x - r.x0)) / (r.x1 - r.x0);
  };
  /** desk top edge: a diagonal line across the bottom of the screen */
  const deskTop = (x: number) => {
    const p = portrait();
    const yl = h * (p ? 0.9 : 0.8), yr = h * (p ? 0.85 : 0.7);
    return yl + ((yr - yl) * x) / w;
  };

  const buildCity = () => {
    const r = win();
    const ww = Math.max(1, Math.round(r.x1 - r.x0)), wh = Math.max(1, Math.round(r.bl - r.tl));
    city = document.createElement('canvas');
    city.width = ww;
    city.height = wh;
    const g = city.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, wh);
    sky.addColorStop(0, '#04161c');
    sky.addColorStop(0.7, '#0b3138');
    sky.addColorStop(1, '#174a50');
    g.fillStyle = sky;
    g.fillRect(0, 0, ww, wh);
    const mg = g.createRadialGradient(ww * 0.75, wh * 0.22, 0, ww * 0.75, wh * 0.22, wh * 0.4);
    mg.addColorStop(0, 'rgba(255,236,190,0.32)');
    mg.addColorStop(1, 'rgba(255,236,190,0)');
    g.fillStyle = mg;
    g.fillRect(0, 0, ww, wh);
    for (const layer of [0, 1]) {
      let x = -10;
      while (x < ww + 10) {
        const bw = rand(24, 64) * (layer ? 1.2 : 0.9);
        const bh = wh * (layer ? rand(0.2, 0.5) : rand(0.3, 0.65));
        g.fillStyle = layer ? '#051419' : '#0a2930';
        g.fillRect(x, wh - bh, bw, bh);
        for (let wy = wh - bh + 7; wy < wh - 5; wy += 9) {
          for (let wx = x + 4; wx < x + bw - 4; wx += 8) {
            if (Math.random() < (layer ? 0.18 : 0.1)) {
              g.fillStyle = Math.random() < 0.8 ? 'rgba(242,199,92,0.85)' : 'rgba(150,230,220,0.7)';
              g.globalAlpha = layer ? 0.9 : 0.5;
              g.fillRect(wx, wy, 2.5, 3.5);
              g.globalAlpha = 1;
            }
          }
        }
        x += bw + rand(2, 8);
      }
    }
  };

  const winPath = (ctx: CanvasRenderingContext2D) => {
    const r = win();
    ctx.beginPath();
    ctx.moveTo(r.x0, r.tl);
    ctx.lineTo(r.x1, r.tr);
    ctx.lineTo(r.x1, r.br);
    ctx.lineTo(r.x0, r.bl);
    ctx.closePath();
  };

  // ---------- pieces ----------
  const catX = () => {
    const r = win();
    return portrait() ? w * 0.72 : r.x1 - (r.x1 - r.x0) * 0.09; // wide screens: the far end of the sill, clear of the links
  };

  const drawCat = (ctx: CanvasRenderingContext2D, t: number) => {
    const cx = catX(), base = sillY(cx) - 2;
    const s = Math.min(1.25, Math.max(0.8, w / 420));
    const breathe = Math.sin(t * 1.6) * 0.03;
    ctx.save();
    ctx.translate(cx, base);
    ctx.scale(s, s);
    ctx.fillStyle = '#020608';
    // tail hanging over the front of the sill, swishing (faster when awake)
    const sw = Math.sin(t * (1.2 + catWake * 2)) * (8 + catWake * 6);
    ctx.strokeStyle = '#020608';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(26, -6);
    ctx.bezierCurveTo(40, 0, 44 + sw * 0.3, 22, 36 + sw, 40);
    ctx.stroke();
    // body: a loaf
    ctx.beginPath();
    ctx.ellipse(6, -16 * (1 + breathe), 30, 17 * (1 + breathe), 0, 0, Math.PI * 2);
    ctx.fill();
    // head (lifts a little when awake)
    const hy = -24 - catWake * 6, hx = -22;
    ctx.beginPath();
    ctx.arc(hx, hy, 14, 0, Math.PI * 2);
    ctx.fill();
    // ears (one twitches now and then)
    const tw = earTwitch > 0 ? Math.sin(earTwitch * 40) * 0.25 : 0;
    for (const [ex, flip, extra] of [[-31, -1, 0], [-14, 1, tw]] as [number, number, number][]) {
      ctx.save();
      ctx.translate(ex, hy - 9);
      ctx.rotate(flip * 0.25 + extra);
      ctx.beginPath();
      ctx.moveTo(-6, 2);
      ctx.lineTo(0, -12);
      ctx.lineTo(6, 2);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    // warm rim light from the lamp on the cat's left edge
    ctx.strokeStyle = 'rgba(242,199,92,0.6)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(hx, hy, 14, Math.PI * 0.75, Math.PI * 1.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(6, -16, 30, 17, 0, Math.PI * 0.85, Math.PI * 1.2);
    ctx.stroke();
    // eyes: closed (little curves) or open (glowing)
    const open = catWake > 0.4 || (t % catBlinkAt) < 1.6 && t > 3;
    if (open) {
      ctx.fillStyle = '#d8e86a';
      for (const ex of [-28, -16]) {
        ctx.beginPath();
        ctx.ellipse(ex, hy + 1, 2.6, 3.4 * (0.6 + catWake * 0.4), 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = 'rgba(242,199,92,0.5)';
      ctx.lineWidth = 1.3;
      for (const ex of [-28, -16]) {
        ctx.beginPath();
        ctx.arc(ex, hy + 1, 2.6, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  const drawLamp = (ctx: CanvasRenderingContext2D, t: number) => {
    const p = portrait();
    const lx = w * (p ? 0.14 : 0.16), base = deskTop(lx) + 10;
    const s = Math.min(1.2, Math.max(0.75, w / 480));
    const bulbX = lx + 46 * s, bulbY = base - 118 * s;
    // light cone down to the desk + warm pool
    const flick = 1 + Math.sin(t * 13) * 0.01;
    const cone = ctx.createLinearGradient(bulbX, bulbY, bulbX + 40 * s, deskTop(bulbX + 40 * s));
    cone.addColorStop(0, 'rgba(255,226,150,0.42)');
    cone.addColorStop(1, 'rgba(255,226,150,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(bulbX - 14 * s, bulbY + 4 * s);
    ctx.lineTo(bulbX + 18 * s, bulbY);
    ctx.lineTo(bulbX + 120 * s, deskTop(bulbX + 120 * s) + 6);
    ctx.lineTo(bulbX - 70 * s, deskTop(bulbX - 70 * s) + 8);
    ctx.closePath();
    ctx.fill();
    const pool = ctx.createRadialGradient(bulbX + 20 * s, deskTop(bulbX + 20 * s) + 10, 0, bulbX + 20 * s, deskTop(bulbX + 20 * s) + 10, 140 * s);
    pool.addColorStop(0, `rgba(255,214,130,${0.32 * flick})`);
    pool.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = pool;
    ctx.fillRect(bulbX - 150 * s, deskTop(bulbX) - 140 * s, 320 * s, 280 * s);
    // the lamp itself: base, two arm segments, a shade with the bulb glowing under it
    ctx.fillStyle = '#04100f';
    ctx.strokeStyle = '#04100f';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(lx, base, 26 * s, 8 * s, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.moveTo(lx, base - 4 * s);
    ctx.lineTo(lx - 12 * s, base - 70 * s);
    ctx.lineTo(bulbX - 4 * s, bulbY - 14 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(lx - 12 * s, base - 70 * s, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.translate(bulbX, bulbY);
    ctx.rotate(0.45);
    ctx.beginPath();
    ctx.moveTo(-26 * s, 6 * s);
    ctx.lineTo(-10 * s, -18 * s);
    ctx.lineTo(10 * s, -18 * s);
    ctx.lineTo(26 * s, 6 * s);
    ctx.closePath();
    ctx.fillStyle = '#06191b';
    ctx.fill();
    ctx.fillStyle = 'rgba(242,199,92,0.5)';
    ctx.fillRect(-10 * s, -18 * s, 20 * s, 2 * s); // a lit rim on top
    // bulb
    const bg = ctx.createRadialGradient(0, 8 * s, 0, 0, 8 * s, 30 * s);
    bg.addColorStop(0, '#fffbe8');
    bg.addColorStop(0.25, 'rgba(255,236,170,0.9)');
    bg.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 8 * s, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffdf0';
    ctx.beginPath();
    ctx.ellipse(0, 6 * s, 9 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  /** Things lying on the desk, drawn in the same three-quarter view (squashed ellipses = flat on the desk). */
  const drawDeskThings = (ctx: CanvasRenderingContext2D, t: number) => {
    const p = portrait();
    const s = Math.min(1.2, Math.max(0.75, w / 480));
    // headphones lying flat: two cups and the band as a flattened arc
    const hx = w * (p ? 0.5 : 0.52), hy = deskTop(w * (p ? 0.5 : 0.52)) + 18 * s;
    ctx.fillStyle = '#04100f';
    ctx.strokeStyle = '#04100f';
    ctx.lineWidth = 6 * s;
    ctx.beginPath();
    ctx.ellipse(hx, hy - 6 * s, 30 * s, 12 * s, -0.1, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    for (const dx of [-30, 30]) {
      ctx.beginPath();
      ctx.ellipse(hx + dx * s, hy + (dx > 0 ? -3 : 3) * s, 12 * s, 7 * s, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(242,199,92,0.25)';
      ctx.beginPath();
      ctx.ellipse(hx + dx * s, hy + (dx > 0 ? -5 : 1) * s, 9 * s, 3 * s, -0.1, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = '#04100f';
    }
    // a stack of books (slanted boxes)
    const bx = w * (p ? 0.3 : 0.33);
    for (let i = 0; i < 3; i++) {
      const by = deskTop(bx) + 12 * s - i * 9 * s;
      ctx.fillStyle = ['#0b2a2e', '#122f2b', '#0e2530'][i];
      ctx.beginPath();
      ctx.moveTo(bx - 28 * s, by);
      ctx.lineTo(bx + 26 * s, by - 4 * s);
      ctx.lineTo(bx + 26 * s, by - 12 * s);
      ctx.lineTo(bx - 28 * s, by - 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(242,199,92,0.3)';
      ctx.fillRect(bx - 28 * s, by - 8 * s, 2 * s, 8 * s);
    }
    // a mug with steam
    const mx = w * (p ? 0.84 : 0.72), my = deskTop(mx) + 10 * s;
    ctx.fillStyle = '#04100f';
    ctx.beginPath();
    ctx.moveTo(mx - 11 * s, my - 24 * s);
    ctx.lineTo(mx + 11 * s, my - 24 * s);
    ctx.lineTo(mx + 10 * s, my);
    ctx.lineTo(mx - 10 * s, my);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx, my - 24 * s, 11 * s, 3.5 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#1b3a3e';
    ctx.fill();
    ctx.strokeStyle = '#04100f';
    ctx.lineWidth = 3.5 * s;
    ctx.beginPath();
    ctx.arc(mx + 12 * s, my - 13 * s, 6 * s, -Math.PI / 2, Math.PI / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(220,240,235,0.28)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i < 18; i++) {
        const sy = my - 28 * s - i * 2.4;
        const sx = mx - 4 + k * 7 + Math.sin(t * 2 + i * 0.4 + k) * 3;
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
    }
  };

  const drawPlant = (ctx: CanvasRenderingContext2D, t: number) => {
    const r = win();
    const px = r.x0 + (r.x1 - r.x0) * (portrait() ? 0.14 : 0.1), py = sillY(px) - 2;
    ctx.fillStyle = '#03090b';
    ctx.beginPath();
    ctx.moveTo(px - 13, py - 24);
    ctx.lineTo(px + 13, py - 24);
    ctx.lineTo(px + 10, py);
    ctx.lineTo(px - 10, py);
    ctx.closePath();
    ctx.fill();
    for (let k = 0; k < 7; k++) {
      const a = (k - 3) * 0.3 + Math.sin(t * 0.8 + k) * 0.03;
      ctx.save();
      ctx.translate(px, py - 24);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.ellipse(0, -24, 6, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  };

  return {
    touch: true,
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildCity();
      const r = win();
      const ww = r.x1 - r.x0, wh = r.bl - r.tl;
      drops = Array.from({ length: Math.round(ww / 16) }, () => ({ x: rand(0, ww), y: rand(0, wh), r: rand(1.2, 2.8), vy: 0, trail: 0 }));
      streaks = Array.from({ length: 60 }, () => ({ x: rand(0, ww), y: rand(0, wh), l: rand(8, 18), s: rand(6, 11) }));
      bars = Array.from({ length: Math.max(20, Math.round(w / 20)) }, (_, i) => ({ h: 0, v: 0, seed: i * 1.7 }));
      const notes = ['♪', '♫', '♪', '♬'];
      bodies = [
        { x: w * 0.6, y: deskTop(w * 0.6) - 60, vx: rand(-1, 1), vy: 0, r: 13, kind: 'yarn', glyph: '', rot: 0, vr: 0 },
        ...notes.map((g, i) => ({ x: w * (0.2 + i * 0.18), y: h * (0.5 + (i % 2) * 0.08), vx: rand(-1.2, 1.2), vy: rand(-1, 1), r: 13, kind: 'note' as const, glyph: g, rot: 0, vr: 0 })),
      ];
    },
    click(x, y) {
      // tap the cat to wake it up
      const cx = catX(), cy = sillY(cx) - 20;
      if (Math.hypot(x - cx, y - cy) < 50) {
        catWake = 1;
        purrs.push({ x: cx - 20, y: cy - 30, life: 1 });
        return;
      }
      // grab a toy if you pressed on one
      const hit = bodies.find((b) => Math.hypot(b.x - x, b.y - y) < b.r + 22);
      if (hit) {
        grabbed = hit;
        return;
      }
      pulses.push({ x, t: 0 });
      energy = Math.min(1, energy + 0.35);
    },
    frame({ ctx, t, mouse: m }) {
      const r = win();
      // back wall
      const wall = ctx.createLinearGradient(0, 0, w, h);
      wall.addColorStop(0, '#08191d');
      wall.addColorStop(1, '#0b2227');
      ctx.globalAlpha = 1;
      ctx.fillStyle = wall;
      ctx.fillRect(0, 0, w, h);
      // the corner of the room on the right (the wall turns towards you)
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.moveTo(w * 0.97, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(w * 0.97, h);
      ctx.fill();

      // window: city + rain, clipped to the angled frame
      ctx.save();
      winPath(ctx);
      ctx.clip();
      if (city) ctx.drawImage(city, r.x0, r.tl);
      ctx.strokeStyle = 'rgba(180,230,225,0.18)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const s of streaks) {
        s.y += s.s;
        s.x -= s.s * 0.12;
        if (s.y > r.bl - r.tl) Object.assign(s, { y: rand(-40, 0), x: rand(0, r.x1 - r.x0 + 40) });
        ctx.moveTo(r.x0 + s.x, r.tl + s.y);
        ctx.lineTo(r.x0 + s.x + s.l * 0.12, r.tl + s.y - s.l);
      }
      ctx.stroke();
      for (const d of drops) {
        if (d.vy === 0 && Math.random() < 0.002) d.vy = rand(0.6, 1.6);
        if (d.vy) {
          d.y += d.vy;
          d.trail = Math.min(40, d.trail + d.vy);
          if (d.y > r.bl - r.tl + 5) Object.assign(d, { x: rand(0, r.x1 - r.x0), y: rand(-10, (r.bl - r.tl) * 0.6), vy: 0, trail: 0 });
        }
        if (d.trail) {
          ctx.globalAlpha = 0.18;
          ctx.fillStyle = '#bfeae4';
          ctx.fillRect(r.x0 + d.x - d.r * 0.3, r.tl + d.y - d.trail, d.r * 0.6, d.trail);
        }
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = '#cfeee9';
        ctx.beginPath();
        ctx.arc(r.x0 + d.x, r.tl + d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      // frame, mullions (following the perspective), sill with a lit top face
      ctx.strokeStyle = '#03090b';
      ctx.lineWidth = 12;
      winPath(ctx);
      ctx.stroke();
      ctx.lineWidth = 7;
      const mx0 = (r.x0 + r.x1) / 2, mt = (r.tl + r.tr) / 2, mb = (r.bl + r.br) / 2;
      ctx.beginPath();
      ctx.moveTo(mx0, mt);
      ctx.lineTo(mx0, mb);
      const k = 0.42;
      ctx.moveTo(r.x0, r.tl + (r.bl - r.tl) * k);
      ctx.lineTo(r.x1, r.tr + (r.br - r.tr) * k);
      ctx.stroke();
      ctx.fillStyle = '#0d2a2e';
      ctx.beginPath();
      ctx.moveTo(r.x0 - 22, r.bl);
      ctx.lineTo(r.x1 + 22, r.br);
      ctx.lineTo(r.x1 + 34, r.br + 12);
      ctx.lineTo(r.x0 - 10, r.bl + 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#03090b';
      ctx.fillRect(r.x0 - 10, r.bl + 14, r.x1 - r.x0 + 44, 7);

      drawPlant(ctx, t);
      // cat: wakes when tapped, dozes off again slowly; blinks and twitches now and then
      catWake = Math.max(0, catWake - 1 / 60 / 6);
      earTwitch = earTwitch > 0 ? earTwitch - 1 / 60 : Math.random() < 0.003 ? 0.4 : 0;
      if (t > catBlinkAt + 2) catBlinkAt = t + rand(8, 16);
      drawCat(ctx, t);
      for (let i = purrs.length - 1; i >= 0; i--) {
        const p = purrs[i];
        p.y -= 0.5;
        p.life -= 0.012;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = accent;
        ctx.font = '600 15px "Space Grotesk", system-ui, sans-serif';
        ctx.fillText('prr', p.x, p.y);
        if (p.life <= 0) purrs.splice(i, 1);
      }
      ctx.globalAlpha = 1;

      // desk: a diagonal top face, a darker front
      ctx.fillStyle = '#071a1d';
      ctx.beginPath();
      ctx.moveTo(0, deskTop(0));
      ctx.lineTo(w, deskTop(w));
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(242,199,92,0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, deskTop(0));
      ctx.lineTo(w, deskTop(w));
      ctx.stroke();
      drawLamp(ctx, t);
      drawDeskThings(ctx, t);

      // physics toys
      const floorAt = (x: number) => deskTop(x) + 6;
      for (const b of bodies) {
        if (b === grabbed) {
          if (!m.down) {
            grabbed = null; // let go: it keeps the throw
          } else {
            b.vx = (m.x - b.x) * 0.35;
            b.vy = (m.y - b.y) * 0.35;
            b.x += b.vx;
            b.y += b.vy;
            continue;
          }
        }
        const g = b.kind === 'yarn' ? 0.35 : 0.04; // notes float, the yarn falls
        b.vy += g;
        b.vx *= b.kind === 'yarn' ? 0.995 : 0.99;
        b.vy *= b.kind === 'yarn' ? 0.999 : 0.99;
        if (b.kind === 'note') {
          b.vx += Math.sin(t * 0.7 + b.r + b.x * 0.01) * 0.02; // drift
          b.vy += Math.cos(t * 0.5 + b.y * 0.01) * 0.015;
        }
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.kind === 'yarn' ? b.vx / b.r : Math.sin(t + b.x * 0.01) * 0.01;
        if (b.x < b.r) Object.assign(b, { x: b.r, vx: Math.abs(b.vx) * 0.8 });
        if (b.x > w - b.r) Object.assign(b, { x: w - b.r, vx: -Math.abs(b.vx) * 0.8 });
        if (b.y < b.r) Object.assign(b, { y: b.r, vy: Math.abs(b.vy) * 0.8 });
        const fy = floorAt(b.x) - b.r;
        if (b.y > fy) {
          b.y = fy;
          b.vy = -Math.abs(b.vy) * (b.kind === 'yarn' ? 0.55 : 0.8);
          b.vx += (deskTop(w) - deskTop(0)) / w * -2; // the desk slopes, so things roll a little
          if (Math.abs(b.vy) < 0.6 && b.kind === 'yarn') b.vy = 0;
        }
      }
      // bump into each other
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], c = bodies[j];
          const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy) || 1, min = a.r + c.r;
          if (d < min) {
            const nx = dx / d, ny = dy / d, push = (min - d) / 2;
            a.x -= nx * push;
            a.y -= ny * push;
            c.x += nx * push;
            c.y += ny * push;
            const rel = (c.vx - a.vx) * nx + (c.vy - a.vy) * ny;
            if (rel < 0) {
              a.vx += rel * nx * 0.9;
              a.vy += rel * ny * 0.9;
              c.vx -= rel * nx * 0.9;
              c.vy -= rel * ny * 0.9;
            }
          }
        }
      }
      for (const b of bodies) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        if (b.kind === 'yarn') {
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.arc(0, 0, b.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.lineWidth = 1.3;
          for (const a of [-0.6, 0, 0.6]) {
            ctx.beginPath();
            ctx.ellipse(0, 0, b.r * 0.95, b.r * 0.35, a, 0, Math.PI * 2);
            ctx.stroke();
          }
        } else {
          ctx.shadowColor = accent;
          ctx.shadowBlur = 12;
          ctx.fillStyle = accent;
          ctx.font = `700 ${b.r * 2}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.glyph, 0, 0);
          ctx.shadowBlur = 0;
        }
        ctx.restore();
      }
      // a loose strand from the yarn ball
      const yarn = bodies[0];
      if (yarn) {
        ctx.strokeStyle = accent;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(yarn.x + yarn.r * 0.6, yarn.y + yarn.r * 0.6);
        ctx.quadraticCurveTo(yarn.x + 30 - yarn.vx * 4, yarn.y + 20, yarn.x + 46 - yarn.vx * 6, floorAt(yarn.x + 46));
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // visualiser bars along the front edge
      const speed = m.active ? Math.hypot(m.vx, m.vy) : 0;
      energy = Math.min(1, energy * 0.95 + speed * 0.003);
      for (const p of pulses) p.t += 1 / 60;
      for (let i = pulses.length - 1; i >= 0; i--) if (pulses[i].t > 2) pulses.splice(i, 1);
      const n = bars.length, bw = w / n, baseY = h - 6;
      for (let i = 0; i < n; i++) {
        const b = bars[i];
        const x = i * bw + bw / 2;
        const idle = 0.12 + 0.08 * Math.sin(t * 2.1 + b.seed) * Math.sin(t * 1.3 + b.seed * 0.7) + 0.05 * Math.sin(t * 7 + b.seed);
        const near = m.active ? Math.max(0, 1 - Math.abs(m.x - x) / (w * 0.25)) : 0;
        let target = idle + energy * (0.2 + near * 0.6) * (0.6 + 0.4 * Math.abs(Math.sin(t * 9 + b.seed)));
        for (const p of pulses) {
          const d = Math.abs(Math.abs(x - p.x) - p.t * w * 0.6);
          if (d < 60) target += (1 - d / 60) * 0.5 * (1 - p.t / 2);
        }
        b.v += (target - b.h) * (target > b.h ? 0.35 : 0.08);
        b.v *= 0.7;
        b.h = Math.max(0.02, b.h + b.v);
        const bh = Math.min(h * 0.08, b.h * h * 0.07);
        const grad = ctx.createLinearGradient(0, baseY - bh, 0, baseY);
        grad.addColorStop(0, accent);
        grad.addColorStop(1, teal);
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = grad;
        ctx.fillRect(x - bw * 0.3, baseY - bh, bw * 0.6, bh);
      }
      ctx.globalAlpha = 1;
    },
  };
}
