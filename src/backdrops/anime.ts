/**
 * Anime ("Sakura Dusk"): an evening sky in anime style.
 * - deep indigo to rose dusk, towering clouds lit pink from below, the first stars
 * - silhouettes: distant hills, a cherry tree, telephone poles with sagging wires
 * - cherry blossom petals drift down; mouse movement blows them, brushing the tree shakes a few loose
 * - click: a puff of petals and a few sparkles
 * - now and then: a little train crosses the far hills with lit windows, or a shooting star
 */
import { bit, clamp, rand, stepBits, type Bit, type Effect } from './kit';

interface Cloud { x: number; y: number; s: number; speed: number; puffs: [number, number, number][] }

export default function anime(colors: string[]): Effect {
  let w = 0, h = 0;
  const [petalPink, petalLight, glowC] = colors;
  let stars: { x: number; y: number; r: number; seed: number }[] = [];
  let clouds: Cloud[] = [];
  let petals: Bit[] = [];
  let sparkles: Bit[] = [];
  let hills: [number, number][] = [];
  let tree = { x: 0, base: 0, size: 1, shake: 0 };
  let blossoms: [number, number, number][] = [];
  let poles: number[] = [];
  let train: { x: number; dir: number; cars: number } | null = null;
  let nextTrain = rand(15, 30);
  let shoot: { x: number; y: number; life: number } | null = null;
  let wind = 0;
  const horizon = () => h * 0.78;

  const newPetal = (x: number, y: number, vx = 0, vy = 0): Bit =>
    bit({ x, y, vx: vx + rand(-0.3, 0.3), vy: vy + rand(0.2, 0.6), decay: rand(0.0012, 0.0025), r: rand(3, 5.5), c: Math.random() < 0.6 ? petalPink : petalLight, rot: rand(0, 6.28), vr: rand(-0.05, 0.05), kind: Math.random() * 100 });

  const puffPath = (ctx: CanvasRenderingContext2D, c: Cloud, dy: number, shrink: number) => {
    ctx.beginPath();
    for (const [dx, py, r] of c.puffs) {
      const rr = Math.max(1, (r - shrink) * c.s);
      ctx.moveTo(c.x + dx * c.s + rr, c.y + py * c.s + dy);
      ctx.arc(c.x + dx * c.s, c.y + py * c.s + dy, rr, 0, Math.PI * 2);
    }
  };
  /** Anime cumulus: flat base, lit pink along the lower edges of every puff by the setting sun. */
  const drawCloud = (ctx: CanvasRenderingContext2D, c: Cloud) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(c.x - 400 * c.s, c.y - 300 * c.s, 800 * c.s, 300 * c.s + 26 * c.s); // flat base
    ctx.clip();
    // rim colour: the whole shape
    puffPath(ctx, c, 0, 0);
    ctx.fillStyle = 'rgba(255,170,180,0.85)';
    ctx.fill();
    // body: the same puffs nudged up, leaving a lit rim underneath
    const g = ctx.createLinearGradient(0, c.y - 120 * c.s, 0, c.y + 20 * c.s);
    g.addColorStop(0, '#3a2c6e');
    g.addColorStop(0.7, '#6b4485');
    g.addColorStop(1, '#a85a8a');
    puffPath(ctx, c, -7 * c.s, 2);
    ctx.fillStyle = g;
    ctx.fill();
    // soft highlight on the sunward (right) tops
    puffPath(ctx, c, -14 * c.s, 14);
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#ffd0e0';
    ctx.translate(8 * c.s, 0);
    ctx.fill();
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  const drawTree = (ctx: CanvasRenderingContext2D, t: number) => {
    const { x, base, size: S } = tree;
    const sway = Math.sin(t * 0.7) * 0.01 + tree.shake * Math.sin(t * 18) * 0.02;
    ctx.save();
    ctx.translate(x, base);
    ctx.rotate(sway);
    ctx.fillStyle = '#140b1c';
    ctx.strokeStyle = '#140b1c';
    ctx.lineCap = 'round';
    // trunk and a few branches
    ctx.lineWidth = 16 * S;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-10 * S, -80 * S, 6 * S, -150 * S);
    ctx.stroke();
    ctx.lineWidth = 7 * S;
    for (const [ex, ey] of [[-90, -190], [70, -200], [-40, -230], [120, -160]]) {
      ctx.beginPath();
      ctx.moveTo(4 * S, -140 * S);
      ctx.quadraticCurveTo(ex * 0.4 * S, (ey - 10) * S, ex * S, ey * S);
      ctx.stroke();
    }
    // blossoms: shadow, mid and light tones, lit from the sunset side
    for (const [tone, dx, dy, k] of [['#9c3f6e', 0, 6, 1], ['#e07aa3', -2, 0, 0.82], ['#ffc2d6', -5, -6, 0.45]] as [string, number, number, number][]) {
      ctx.fillStyle = tone;
      ctx.beginPath();
      for (const [bx, by, br] of blossoms) {
        ctx.moveTo((bx + dx) * S + br * k * S, (by + dy) * S);
        ctx.arc((bx + dx) * S, (by + dy) * S, br * k * S, 0, Math.PI * 2);
      }
      ctx.fill();
    }
    ctx.restore();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = Array.from({ length: 70 }, () => ({ x: rand(0, w), y: rand(0, h * 0.35), r: rand(0.4, 1.3), seed: rand(0, 50) }));
      const puffs = (): [number, number, number][] => {
        const list: [number, number, number][] = [];
        for (let i = 0; i < 9; i++) list.push([rand(-110, 110), rand(-30, 10) - Math.max(0, 50 - Math.abs(i - 4) * 14), rand(30, 55)]);
        return list;
      };
      clouds = [
        { x: w * 0.18, y: h * 0.32, s: Math.min(1.4, w / 900), speed: 0.04, puffs: puffs() },
        { x: w * 0.62, y: h * 0.22, s: Math.min(1.8, w / 700), speed: 0.025, puffs: puffs() },
        { x: w * 0.95, y: h * 0.42, s: Math.min(1.1, w / 1100), speed: 0.05, puffs: puffs() },
      ];
      hills = [];
      for (let x = -20; x <= w + 40; x += 40) hills.push([x, horizon() - 18 - Math.sin(x * 0.006) * 22 - Math.sin(x * 0.017) * 8]);
      const S = clamp(h / 560, 0.8, 1.7);
      tree = { x: w > 700 ? w * 0.09 : w * 0.12, base: h + 4, size: S, shake: 0 };
      blossoms = [];
      for (const [cx, cy] of [[-90, -195], [70, -205], [-40, -238], [120, -165], [10, -175], [-130, -160], [40, -250]]) {
        for (let i = 0; i < 9; i++) blossoms.push([cx + rand(-38, 38), cy + rand(-24, 20), rand(10, 20)]);
      }
      poles = [w * 0.34, w * 0.58, w * 0.82, w * 1.06];
      petals = Array.from({ length: Math.min(45, Math.round(w / 30)) }, () => newPetal(rand(0, w), rand(0, h)));
    },
    click(x, y) {
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), s = rand(0.8, 3);
        petals.push(newPetal(x, y, Math.cos(a) * s, Math.sin(a) * s - 0.8));
      }
      for (let i = 0; i < 5; i++) sparkles.push(bit({ x: x + rand(-40, 40), y: y + rand(-40, 30), decay: rand(0.015, 0.025), r: rand(4, 9), c: glowC }));
    },
    frame({ ctx, t, mouse: m }) {
      const hy = horizon();
      // dusk sky
      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, '#120e2c');
      sky.addColorStop(0.55, '#2f2257');
      sky.addColorStop(0.85, '#7a3f74');
      sky.addColorStop(1, '#d97a8c');
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, hy);

      // the sun has just set: a warm glow on the horizon
      const sun = ctx.createRadialGradient(w * 0.68, hy, 0, w * 0.68, hy, Math.max(w, h) * 0.45);
      sun.addColorStop(0, 'rgba(255,200,170,0.55)');
      sun.addColorStop(0.35, 'rgba(255,140,160,0.18)');
      sun.addColorStop(1, 'rgba(255,140,160,0)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, hy);

      // stars
      ctx.fillStyle = '#fff6fb';
      for (const s of stars) {
        ctx.globalAlpha = 0.25 + Math.sin(t * 1.5 + s.seed) * 0.2;
        ctx.fillRect(s.x, s.y, s.r, s.r);
      }
      if (!shoot && Math.random() < 0.0015) shoot = { x: rand(w * 0.2, w), y: rand(0, h * 0.2), life: 1 };
      if (shoot) {
        ctx.globalAlpha = shoot.life * 0.8;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(shoot.x, shoot.y);
        ctx.lineTo(shoot.x + 50, shoot.y - 18);
        ctx.stroke();
        shoot.x -= 8;
        shoot.y += 3;
        shoot.life -= 0.025;
        if (shoot.life <= 0) shoot = null;
      }

      // clouds drift
      ctx.globalAlpha = 1;
      for (const c of clouds) {
        c.x += c.speed;
        if (c.x - 200 * c.s > w) c.x = -200 * c.s;
        drawCloud(ctx, c);
      }

      // far hills, with the train line on top
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#26173a';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (const [x, y] of hills) ctx.lineTo(x, y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      const trackY = (x: number) => horizon() - 18 - Math.sin(x * 0.006) * 22 - Math.sin(x * 0.017) * 8 - 3;

      nextTrain -= 1 / 60;
      if (!train && nextTrain <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        train = { x: dir > 0 ? -160 : w + 160, dir, cars: 4 + Math.floor(rand(0, 3)) };
        nextTrain = rand(40, 75);
      }
      if (train) {
        train.x += train.dir * 1.1;
        for (let k = 0; k < train.cars; k++) {
          const cx = train.x - train.dir * k * 30;
          const cy = trackY(cx);
          ctx.fillStyle = '#1a1028';
          ctx.fillRect(cx - 13, cy - 9, 26, 9);
          ctx.fillStyle = '#ffd9a0';
          ctx.globalAlpha = 0.85;
          for (let wdw = 0; wdw < 4; wdw++) ctx.fillRect(cx - 11 + wdw * 6, cy - 7, 3, 3);
          ctx.globalAlpha = 1;
        }
        if (train.x < -300 || train.x > w + 300) train = null;
      }

      // ground
      ctx.fillStyle = '#170d22';
      ctx.fillRect(0, hy + 10, w, h - hy);
      ctx.beginPath();
      ctx.moveTo(0, hy + 14);
      ctx.quadraticCurveTo(w * 0.5, hy - 6, w, hy + 14);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.fill();

      // telephone poles and sagging wires
      ctx.strokeStyle = '#120a1a';
      ctx.fillStyle = '#120a1a';
      const poleTop = hy - h * 0.3;
      for (const px of poles) {
        ctx.fillRect(px - 3, poleTop, 6, h - poleTop);
        ctx.fillRect(px - 22, poleTop + 14, 44, 4);
        ctx.fillRect(px - 16, poleTop + 30, 32, 3);
      }
      ctx.lineWidth = 1.2;
      for (let i = 0; i < poles.length - 1; i++) {
        for (const [dy, half] of [[16, 20], [16, -20], [31, 14]] as [number, number][]) {
          const x1 = poles[i] + half, x2 = poles[i + 1] + half, y = poleTop + dy;
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.quadraticCurveTo((x1 + x2) / 2, y + 26 + Math.sin(t * 0.8 + i) * 1.5, x2, y);
          ctx.stroke();
        }
      }
      // wires running off to the left edge from the first pole
      ctx.beginPath();
      ctx.moveTo(poles[0] - 20, poleTop + 16);
      ctx.quadraticCurveTo(poles[0] * 0.5, poleTop + 50, -10, poleTop + 30);
      ctx.stroke();

      // cherry tree: brushing it shakes a few petals loose
      const nearTree = m.active && Math.abs(m.x - tree.x) < 170 * tree.size && m.y > tree.base - 260 * tree.size;
      const brush = nearTree ? Math.min(1, Math.hypot(m.vx, m.vy) / 25) : 0;
      tree.shake = Math.max(brush, tree.shake * 0.94);
      if (brush > 0.2 && Math.random() < brush * 0.5) petals.push(newPetal(tree.x + rand(-120, 120) * tree.size, tree.base - rand(150, 250) * tree.size));
      drawTree(ctx, t);
      if (Math.random() < 0.05) petals.push(newPetal(tree.x + rand(-120, 120) * tree.size, tree.base - rand(150, 240) * tree.size));
      if (Math.random() < 0.025) petals.push(newPetal(rand(0, w), -10));

      // petals
      wind = wind * 0.97 + clamp(m.active ? m.vx : 0, -25, 25) * 0.012;
      for (const p of petals) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(p.x - m.x, p.y - m.y) / 160) : 0;
        p.vx += 0.012 + wind * 0.02 + m.vx * near * 0.03 + Math.sin(t * 1.3 + p.kind) * 0.015;
        p.vy += m.vy * near * 0.02;
        p.vy = Math.min(p.vy, 1.1);
        if (p.y > h + 10 || p.x > w + 20) p.life = 0;
      }
      petals = stepBits(petals, 0.006, 0.985);
      if (petals.length > 160) petals.splice(0, petals.length - 160);
      for (const p of petals) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.abs(Math.sin(t * 2 + p.kind)) * 0.6 + 0.4); // flutter
        ctx.globalAlpha = Math.min(1, p.life * 3) * 0.85;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        // a petal with the little notch at its tip
        ctx.moveTo(0, -p.r);
        ctx.quadraticCurveTo(p.r * 0.9, -p.r * 0.2, 0, p.r);
        ctx.quadraticCurveTo(-p.r * 0.9, -p.r * 0.2, 0, -p.r);
        ctx.fill();
        ctx.restore();
      }

      // click sparkles: four-pointed twinkles
      sparkles = stepBits(sparkles, 0, 1);
      for (const s of sparkles) {
        const r = s.r * (0.6 + Math.sin((1 - s.life) * Math.PI) * 0.6);
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - r);
        ctx.quadraticCurveTo(s.x, s.y, s.x + r, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
        ctx.quadraticCurveTo(s.x, s.y, s.x - r, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
