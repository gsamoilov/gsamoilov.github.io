/**
 * Autumn: a forest in the fall.
 * - trees along the bottom; brush past them and they shake and drop leaves
 * - leaves tumble down; mouse movement blows them around like a gust of wind
 * - click: a flurry of leaves
 * - every so often a flock of birds crosses in a V
 */
import { bit, clamp, pick, rand, stepBits, Swayer, type Bit, type Effect } from './kit';

export default function autumn(colors: string[]): Effect {
  let w = 0, h = 0;
  let leaves: Bit[] = [];
  let trees: (Swayer & { hue: string; layer: number })[] = [];
  let birds: { x: number; y: number; dir: number; flap: number } | null = null;
  let nextBirds = 8;
  let wind = 0;
  const ground = () => h - 30;

  const leaf = (x: number, y: number, vx = 0, vy = 0): Bit =>
    bit({ x, y, vx: vx + rand(-0.5, 0.5), vy: vy + rand(0, 0.6), decay: rand(0.0015, 0.003), r: rand(4, 7), c: pick(colors), rot: rand(0, 6.28), vr: rand(-0.08, 0.08) });

  const drawLeaf = (ctx: CanvasRenderingContext2D, b: Bit, t: number) => {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(1, Math.abs(Math.sin(t * 3 + b.r)) * 0.7 + 0.3); // tumbling
    ctx.globalAlpha = Math.min(1, b.life * 3) * 0.9;
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.moveTo(0, -b.r);
    ctx.quadraticCurveTo(b.r * 0.9, 0, 0, b.r);
    ctx.quadraticCurveTo(-b.r * 0.9, 0, 0, -b.r);
    ctx.fill();
    ctx.restore();
  };

  const drawTree = (ctx: CanvasRenderingContext2D, tr: Swayer & { hue: string; layer: number }) => {
    const { x, baseY, height: H, width: W, angle } = tr;
    ctx.save();
    ctx.translate(x, baseY);
    ctx.rotate(angle * 0.6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = tr.layer === 0 ? '#1c0e05' : '#2a1608';
    ctx.beginPath();
    ctx.moveTo(-W * 0.06, 0);
    ctx.lineTo(W * 0.06, 0);
    ctx.lineTo(W * 0.03, -H * 0.55);
    ctx.lineTo(-W * 0.03, -H * 0.55);
    ctx.closePath();
    ctx.fill();
    ctx.rotate(angle * 0.6);
    ctx.fillStyle = tr.hue;
    for (const [cx, cy, r] of [[0, -0.7, 0.32], [-0.22, -0.58, 0.24], [0.22, -0.6, 0.25], [0, -0.92, 0.22]] as [number, number, number][]) {
      ctx.beginPath();
      ctx.arc(cx * W, cy * H, r * W, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      leaves = Array.from({ length: Math.min(70, Math.round((w * h) / 22000)) }, () => leaf(rand(0, w), rand(0, h)));
      trees = [];
      const count = Math.max(5, Math.round(w / 150));
      for (let layer = 0; layer < 2; layer++) {
        for (let i = 0; i < count; i++) {
          const H = layer === 0 ? rand(140, 200) : rand(170, 260);
          const tr = new Swayer(rand(0, w), ground() + (layer === 0 ? -4 : 10), H, H * 0.75) as Swayer & { hue: string; layer: number };
          tr.hue = layer === 0 ? pick(['#4a200b', '#552a0e', '#43200c']) : pick(['#8a3b12', '#a8481a', '#b8621f', '#7a2e14', '#9c5a1a']);
          tr.layer = layer;
          trees.push(tr);
        }
      }
    },
    click(x, y) {
      for (let i = 0; i < 30; i++) {
        const a = rand(0, Math.PI * 2), s = rand(1.5, 5);
        leaves.push(leaf(x, y, Math.cos(a) * s, Math.sin(a) * s - 1));
      }
    },
    frame({ ctx, t, mouse: m }) {
      // warm haze near the ground
      const hz = ctx.createLinearGradient(0, h * 0.55, 0, h);
      hz.addColorStop(0, 'rgba(255,140,60,0)');
      hz.addColorStop(1, 'rgba(255,140,60,0.08)');
      ctx.fillStyle = hz;
      ctx.fillRect(0, h * 0.55, w, h * 0.45);

      wind = wind * 0.96 + clamp(m.active ? m.vx : 0, -30, 30) * 0.02;

      for (const tr of trees) {
        const hit = tr.update(m, t);
        if (hit > 0.008) for (let i = 0; i < Math.round(hit * 90); i++) leaves.push(leaf(tr.x + rand(-tr.width / 2, tr.width / 2), tr.baseY - rand(tr.height * 0.5, tr.height), m.vx * 0.05, 0));
        drawTree(ctx, tr);
      }
      // a few leaves fall on their own
      if (Math.random() < 0.05 && trees.length) {
        const tr = pick(trees);
        leaves.push(leaf(tr.x + rand(-tr.width / 2, tr.width / 2), tr.baseY - rand(tr.height * 0.5, tr.height)));
      }
      if (Math.random() < 0.04) leaves.push(leaf(rand(0, w), -10));

      for (const l of leaves) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(l.x - m.x, l.y - m.y) / 200) : 0;
        l.vx += wind * 0.03 + m.vx * near * 0.04 + Math.sin(t * 1.5 + l.r * 3) * 0.03;
        l.vy += m.vy * near * 0.03;
        if (l.y > ground()) {
          l.vy = 0;
          l.vx *= 0.8;
          l.y = ground();
        }
      }
      leaves = stepBits(leaves, 0.02, 0.97);
      if (leaves.length > 260) leaves.splice(0, leaves.length - 260);
      for (const l of leaves) drawLeaf(ctx, l, t);

      // birds in a V
      nextBirds -= 1 / 60;
      if (!birds && nextBirds <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        birds = { x: dir > 0 ? -80 : w + 80, y: rand(h * 0.1, h * 0.35), dir, flap: 0 };
        nextBirds = rand(25, 45);
      }
      if (birds) {
        const b = birds;
        b.x += b.dir * 1.6;
        b.flap += 0.2;
        // light against the dark sky, like birds catching the sunset
        ctx.strokeStyle = '#f3c99a';
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.75;
        for (let i = 0; i < 7; i++) {
          const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
          const bx = b.x - b.dir * row * 22, by = b.y + side * row * 14;
          const f = Math.sin(b.flap + i) * 5;
          ctx.beginPath();
          ctx.moveTo(bx - 8, by - f);
          ctx.quadraticCurveTo(bx - 3, by - 3, bx, by);
          ctx.quadraticCurveTo(bx + 3, by - 3, bx + 8, by - f);
          ctx.stroke();
        }
        if (b.x < -300 || b.x > w + 300) birds = null;
      }
      ctx.globalAlpha = 1;
    },
  };
}
