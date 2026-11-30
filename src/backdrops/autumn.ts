/**
 * Autumn: a forest in the fall.
 * - trees along the bottom; brush past them and they shake and drop leaves
 * - leaves tumble down; mouse movement blows them around like a gust of wind
 * - click: a flurry of leaves
 * - every so often a flock of birds crosses in a V
 * - a floor of fallen leaves in three layers that shift with the mouse (parallax) and rustle as it sweeps past;
 *   mushrooms and stones among them
 * - now and then a squirrel hops in, digs a hole, dives in, pops back out and hops away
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
  // fallen-leaf floor: layer 0 behind the trees, 1–2 in front; deeper layers move less with the mouse
  type FloorLeaf = { x: number; y: number; r: number; rot: number; c: string; lift: number };
  let floor: FloorLeaf[][] = [];
  let props: { x: number; kind: 'mush' | 'stone'; s: number; c: string }[] = [];
  let px = 0; // smoothed parallax
  const drawFloor = (ctx: CanvasRenderingContext2D, layer: number, m: { x: number; y: number; vx: number; active: boolean }) => {
    const shift = px * (layer + 1) * 10;
    const dark = [0.55, 0.8, 1][layer];
    for (const l of floor[layer]) {
      // a fast sweep nearby flips leaves up a little
      if (m.active && Math.abs(m.vx) > 4 && Math.abs(m.x - (l.x + shift)) < 40 && Math.abs(m.y - l.y) < 60) l.lift = Math.min(1, l.lift + 0.25);
      l.lift *= 0.92;
      let x = (l.x + shift) % (w + 40);
      if (x < -20) x += w + 40;
      ctx.save();
      ctx.translate(x, l.y - l.lift * 6);
      ctx.rotate(l.rot + l.lift * 0.8);
      ctx.scale(1, 0.55); // lying flat
      ctx.globalAlpha = dark;
      ctx.fillStyle = l.c;
      ctx.beginPath();
      ctx.moveTo(0, -l.r);
      ctx.quadraticCurveTo(l.r * 0.9, 0, 0, l.r);
      ctx.quadraticCurveTo(-l.r * 0.9, 0, 0, -l.r);
      ctx.fill();
      ctx.restore();
    }
  };

  // the squirrel: hop in → dig → dive into the hole → pop out → hop away
  type SqPhase = 'in' | 'dig' | 'under' | 'out' | 'away';
  let sq: { x: number; dir: number; phase: SqPhase; t: number; hop: number; stopAt: number } | null = null;
  let nextSq = rand(12, 25);
  let holes: { x: number; size: number; age: number }[] = [];
  let dirt: Bit[] = [];

  const drawSquirrel = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, pose: { tilt: number; tail: number; sink: number }) => {
    ctx.save();
    ctx.translate(x, y + pose.sink);
    ctx.scale(dir * 1.5, 1.5);
    ctx.rotate(pose.tilt);
    ctx.fillStyle = '#8a4a1c';
    // bushy tail curling up behind
    ctx.beginPath();
    ctx.ellipse(-11, -14 - pose.tail * 2, 6, 12, -0.35 + pose.tail * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-7, -24 - pose.tail * 2, 5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // body, head, ear
    ctx.fillStyle = '#9c5524';
    ctx.beginPath();
    ctx.ellipse(0, -6, 8, 6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(8, -11, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(6, -14);
    ctx.lineTo(7.5, -18.5);
    ctx.lineTo(9.5, -14.5);
    ctx.fill();
    // belly and eye
    ctx.fillStyle = '#d9a066';
    ctx.beginPath();
    ctx.ellipse(3, -4, 4, 3, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a0d05';
    ctx.beginPath();
    ctx.arc(9.5, -12, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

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
      const shades = [...colors, '#7a3414', '#5c2a10', '#a0521c'];
      floor = [0, 1, 2].map((layer) =>
        Array.from({ length: Math.round((w / 1000) * [140, 120, 90][layer]) }, () => ({
          x: rand(-20, w + 20), y: ground() - 8 + layer * 10 + rand(0, 30 - layer * 6), r: rand(5, 9) + layer * 1.5, rot: rand(0, 6.28), c: pick(shades), lift: 0,
        })).sort((a, b) => a.y - b.y));
      props = Array.from({ length: Math.max(3, Math.round(w / 260)) }, () => ({ x: rand(20, w - 20), kind: Math.random() < 0.6 ? 'mush' as const : 'stone' as const, s: rand(0.8, 1.3), c: pick(['#a8321c', '#c98b4a', '#8a4a22']) }));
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
      px += ((m.active ? -m.nx : 0) - px) * 0.05;
      // ground: a warm earth band under the leaves
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#1e1007';
      ctx.fillRect(0, ground() - 6, w, h - ground() + 6);
      drawFloor(ctx, 0, m);

      for (const tr of trees) {
        const hit = tr.update(m, t);
        if (hit > 0.008) for (let i = 0; i < Math.round(hit * 90); i++) leaves.push(leaf(tr.x + rand(-tr.width / 2, tr.width / 2), tr.baseY - rand(tr.height * 0.5, tr.height), m.vx * 0.05, 0));
        drawTree(ctx, tr);
      }
      drawFloor(ctx, 1, m);
      // mushrooms and stones among the leaves
      for (const pr of props) {
        const x = pr.x + px * 18, y = ground() + 6;
        ctx.globalAlpha = 0.95;
        if (pr.kind === 'mush') {
          ctx.fillStyle = '#e8d2b0';
          ctx.fillRect(x - 1.5 * pr.s, y - 8 * pr.s, 3 * pr.s, 8 * pr.s);
          ctx.fillStyle = pr.c;
          ctx.beginPath();
          ctx.ellipse(x, y - 8 * pr.s, 6 * pr.s, 4.5 * pr.s, 0, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,240,220,0.7)';
          ctx.fillRect(x - 2.5 * pr.s, y - 10.5 * pr.s, 1.4 * pr.s, 1.4 * pr.s);
          ctx.fillRect(x + 1.5 * pr.s, y - 9.5 * pr.s, 1.2 * pr.s, 1.2 * pr.s);
        } else {
          ctx.fillStyle = '#3a2a20';
          ctx.beginPath();
          ctx.ellipse(x, y - 2, 8 * pr.s, 5 * pr.s, 0, Math.PI, 0);
          ctx.fill();
        }
      }
      drawFloor(ctx, 2, m);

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

      // squirrel
      nextSq -= 1 / 60;
      if (!sq && nextSq <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        sq = { x: dir > 0 ? -20 : w + 20, dir, phase: 'in', t: 0, hop: 0, stopAt: rand(w * 0.2, w * 0.8) };
        nextSq = rand(30, 60);
      }
      for (let i = holes.length - 1; i >= 0; i--) {
        const hl = holes[i];
        hl.age += 1 / 60;
        const a = Math.max(0, 1 - Math.max(0, hl.age - 8) / 14); // fades after a while
        ctx.globalAlpha = 0.85 * a;
        ctx.fillStyle = '#5a3418';
        ctx.beginPath();
        ctx.ellipse(hl.x, ground() + 2, hl.size * 1.6, hl.size * 0.5, 0, Math.PI, 0); // dirt mound
        ctx.fill();
        ctx.fillStyle = '#0d0603';
        ctx.beginPath();
        ctx.ellipse(hl.x, ground() + 1, hl.size, hl.size * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        if (a <= 0) holes.splice(i, 1);
      }
      if (sq) {
        const q = sq;
        q.t += 1 / 60;
        const gy = ground() + 2;
        const hopY = (k: number) => -Math.abs(Math.sin(k)) * 9;
        ctx.globalAlpha = 0.95;
        if (q.phase === 'in' || q.phase === 'away') {
          q.hop += 0.16;
          q.x += q.dir * 1.3;
          drawSquirrel(ctx, q.x, gy + hopY(q.hop), q.dir, { tilt: Math.sin(q.hop) * 0.15, tail: Math.sin(q.hop), sink: 0 });
          if (q.phase === 'in' && Math.abs(q.x - q.stopAt) < 2) {
            q.phase = 'dig';
            q.t = 0;
            holes.push({ x: q.x + q.dir * 10, size: 1, age: 0 });
          }
          if (q.phase === 'away' && (q.x < -40 || q.x > w + 40)) sq = null;
        } else if (q.phase === 'dig') {
          const hole = holes[holes.length - 1];
          if (hole) hole.size = Math.min(9, 1 + q.t * 3.5);
          if (Math.random() < 0.35) dirt.push(bit({ x: q.x + q.dir * 8, y: gy - 2, vx: -q.dir * rand(0.6, 2), vy: -rand(1, 2.6), decay: 0.03, r: rand(1, 2), c: '#6b3d1c' }));
          drawSquirrel(ctx, q.x, gy, q.dir, { tilt: 0.55 + Math.sin(q.t * 22) * 0.08, tail: 0.5, sink: 0 });
          if (q.t > 2.2) {
            q.phase = 'under';
            q.t = 0;
          }
        } else if (q.phase === 'under') {
          // dives in, then is hidden for a moment
          if (q.t < 0.35) drawSquirrel(ctx, q.x + q.dir * 8, gy, q.dir, { tilt: 1.2, tail: 1, sink: q.t * 40 });
          if (q.t > rand(1.6, 2.4)) {
            q.phase = 'out';
            q.t = 0;
            q.x += q.dir * 10;
          }
        } else if (q.phase === 'out') {
          // pops up out of the hole, looks around, then leaves
          const up = Math.min(1, q.t * 3);
          drawSquirrel(ctx, q.x, gy + (1 - up) * 18 + (q.t < 0.5 ? hopY(q.t * 6) : 0), q.dir, { tilt: q.t > 0.8 && q.t < 1.4 ? -0.15 : 0, tail: 0.3, sink: 0 });
          if (q.t > 1.8) {
            q.phase = 'away';
            q.dir = Math.random() < 0.5 ? 1 : -1;
          }
        }
      }
      dirt = stepBits(dirt, 0.12, 0.98);
      for (const d of dirt) {
        ctx.globalAlpha = d.life;
        ctx.fillStyle = d.c;
        ctx.fillRect(d.x, d.y, d.r, d.r);
      }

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
