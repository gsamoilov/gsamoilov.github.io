/**
 * Underground: old purple ruins, drawn as chunky pixel art.
 * - purple brick walls with pillars and arches, green vines hanging from above (they sway when you pass)
 * - a pile of red leaves on the floor, more drifting down slowly; dust motes floating up in the light
 * - click: a burst of little four-point sparkles and a typed-out text box with a quiet line
 */
import { artPixel, badgeEvent, pick, rand, type Effect } from './kit';

const PX = artPixel('ruins', 0, 0); // size of one "pixel"
const LINES = [
  '* The ruins are quiet tonight.',
  '* Dust drifts through a crack in the ceiling.',
  '* Somewhere, water drips on old stone.',
  '* The vines have grown since you were last here.',
  '* A pile of red leaves. It looks soft.',
  '* You feel like saving your progress.',
  '* The air smells faintly of pie... or memories.',
];

/** every line once before any repeats, across visits too: a shuffled bag of the ones not shown yet, kept in localStorage */
const BAG = 'samoilov:ruins-lines';
function nextLine() {
  let left: number[] = [];
  try { left = JSON.parse(localStorage.getItem(BAG) ?? '[]'); } catch { /* start a fresh bag */ }
  left = left.filter((n) => n < LINES.length);
  if (!left.length) {
    left = LINES.map((_, n) => n);
    for (let k = left.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [left[k], left[r]] = [left[r], left[k]]; }
  }
  const n = left.pop()!;
  try { localStorage.setItem(BAG, JSON.stringify(left)); } catch { /* private mode: it just repeats sooner */ }
  if (!left.length) badgeEvent('determined'); // that was the last one you hadn't read
  return LINES[n];
}

export default function ruins(colors: string[]): Effect {
  const [gold] = colors;
  let w = 0, h = 0;
  let wall: HTMLCanvasElement | null = null;
  let vines: { x: number; len: number; seed: number; sway: number }[] = [];
  let leaves: { x: number; y: number; vx: number; vy: number; c: string; spin: number }[] = [];
  let dust: { x: number; y: number; s: number; a: number }[] = [];
  let sparks: { x: number; y: number; vx: number; vy: number; life: number; r: number }[] = [];
  let box: { text: string; shown: number; life: number; x: number; y: number } | null = null;
  const snap = (v: number) => Math.round(v / PX) * PX;
  const floor = () => h - 26;

  /** Static layer: bricks, pillars and arches at low resolution, scaled up crisp. */
  const buildWall = () => {
    const lw = Math.ceil(w / PX), lh = Math.ceil(h / PX);
    const low = document.createElement('canvas');
    low.width = lw;
    low.height = lh;
    const g = low.getContext('2d')!;
    g.fillStyle = '#160a22';
    g.fillRect(0, 0, lw, lh);
    // bricks: rows of 12×5 with offset rows, a few shades of purple, mortar between
    const shades = ['#2f1745', '#33194b', '#2b1540', '#381c52'];
    for (let y = 0; y < lh; y += 6) {
      const off = (y / 6) % 2 ? 6 : 0;
      for (let x = -off; x < lw; x += 13) {
        g.fillStyle = pick(shades);
        g.fillRect(x, y, 12, 5);
        if (Math.random() < 0.08) {
          g.fillStyle = '#24113a'; // a cracked/darker brick
          g.fillRect(x + 2, y + 1, 5, 3);
        }
      }
    }
    // darker towards the floor and the edges (vignette)
    const vg = g.createRadialGradient(lw / 2, lh * 0.45, lh * 0.2, lw / 2, lh * 0.5, Math.max(lw, lh) * 0.75);
    vg.addColorStop(0, 'rgba(10,4,16,0)');
    vg.addColorStop(1, 'rgba(10,4,16,0.75)');
    g.fillStyle = vg;
    g.fillRect(0, 0, lw, lh);
    // pillars with an arch between each pair
    const pillarW = 14;
    const cols = lw > 260 ? [0.06, 0.94] : [0.02, 0.98];
    for (const fx of cols) {
      const px = Math.round(lw * fx - pillarW / 2);
      g.fillStyle = '#4a2668';
      g.fillRect(px, 0, pillarW, lh);
      g.fillStyle = '#5d3383';
      g.fillRect(px + 2, 0, 3, lh); // lit edge
      g.fillStyle = '#2a1340';
      g.fillRect(px + pillarW - 3, 0, 3, lh); // shadow edge
      for (let y = 8; y < lh; y += 22) {
        g.fillStyle = '#3c1d58';
        g.fillRect(px - 1, y, pillarW + 2, 2); // stone rings
      }
    }
    // a big arch over the middle
    g.strokeStyle = '#4a2668';
    g.lineWidth = 6;
    g.beginPath();
    g.arc(lw / 2, lh * 0.62, Math.min(lw * 0.42, lh * 0.55), Math.PI, 0);
    g.stroke();
    g.strokeStyle = '#5d3383';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(lw / 2, lh * 0.62, Math.min(lw * 0.42, lh * 0.55) - 3, Math.PI, 0);
    g.stroke();
    // floor stones
    const fy = Math.floor((h - 26) / PX);
    g.fillStyle = '#211033';
    g.fillRect(0, fy, lw, lh - fy);
    g.fillStyle = '#2e1745';
    for (let x = 0; x < lw; x += 10) g.fillRect(x, fy, 9, 1);
    // red leaf pile in the middle of the floor
    const cx = lw / 2;
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * Math.PI, r = Math.sqrt(Math.random());
      const lx = cx + Math.cos(a) * r * 34, ly = fy - Math.sin(a) * r * 9;
      g.fillStyle = pick(['#b52a25', '#d23b2f', '#e8573f', '#9c211f']);
      g.fillRect(Math.round(lx), Math.round(ly), 2, 1);
    }
    wall = document.createElement('canvas');
    wall.width = w;
    wall.height = h;
    const big = wall.getContext('2d')!;
    big.imageSmoothingEnabled = false;
    big.drawImage(low, 0, 0, lw * PX, lh * PX);
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildWall();
      vines = Array.from({ length: Math.round(w / 70) }, () => ({ x: snap(rand(0, w)), len: rand(h * 0.08, h * 0.35), seed: rand(0, 10), sway: 0 }));
      leaves = Array.from({ length: 10 }, () => ({ x: rand(0, w), y: rand(0, h), vx: 0, vy: rand(0.3, 0.7), c: pick(['#d23b2f', '#e8573f', '#b52a25']), spin: rand(0, 6) }));
      dust = Array.from({ length: 40 }, () => ({ x: rand(0, w), y: rand(0, h), s: rand(0.2, 0.6), a: rand(0.2, 0.6) }));
    },
    click(x, y) {
      for (let i = 0; i < 10; i++) {
        const a = rand(0, Math.PI * 2), s = rand(1, 3.5);
        sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, r: rand(4, 8) });
      }
      const bw = Math.min(360, w - 24);
      box = { text: nextLine(), shown: 0, life: 1, x: Math.max(12, Math.min(w - bw - 12, x - bw / 2)), y: Math.min(h - 120, y + 20) };
    },
    frame({ ctx, t, mouse: m }) {
      if (wall) ctx.drawImage(wall, 0, 0);

      // vines: pixel segments hanging from the top, swaying; brushing past pushes them
      for (const v of vines) {
        if (m.active && Math.abs(m.x - v.x) < 40 && m.y < v.len + 20) v.sway += m.vx * 0.01;
        v.sway *= 0.95;
        const segs = Math.floor(v.len / PX / 2);
        for (let i = 0; i < segs; i++) {
          const k = i / segs;
          const sx = snap(v.x + Math.sin(t * 0.8 + v.seed + k * 2) * 6 * k + v.sway * 30 * k * k);
          const sy = i * PX * 2;
          ctx.fillStyle = i % 5 === 0 ? '#5fa04e' : '#3f7d3a';
          ctx.fillRect(sx, sy, PX, PX * 2);
          if (i % 4 === 2) {
            ctx.fillStyle = '#6dbb56';
            ctx.fillRect(sx + (i % 8 === 2 ? PX : -PX * 2), sy, PX * 2, PX); // a leaf
          }
        }
      }

      // dust in the light, drifting up
      ctx.fillStyle = '#f3e3b0';
      for (const d of dust) {
        d.y -= d.s;
        d.x += Math.sin(t + d.y * 0.02) * 0.2;
        if (d.y < -5) Object.assign(d, { y: h + 5, x: rand(0, w) });
        ctx.globalAlpha = d.a * (0.5 + Math.sin(t * 2 + d.x) * 0.3);
        ctx.fillRect(snap(d.x), snap(d.y), PX, PX);
      }
      ctx.globalAlpha = 1;

      // falling red leaves (pixel crosses that flip as they fall); the cursor blows them aside
      for (const l of leaves) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(l.x - m.x, l.y - m.y) / 120) : 0;
        l.vx = l.vx * 0.96 + Math.sin(t * 1.2 + l.spin) * 0.03 + m.vx * near * 0.05;
        l.x += l.vx;
        l.y += l.vy;
        l.spin += 0.05;
        if (l.y > floor()) Object.assign(l, { y: -10, x: rand(0, w), vx: 0 });
        const flip = Math.sin(l.spin) > 0;
        ctx.fillStyle = l.c;
        const lx = snap(l.x), ly = snap(l.y);
        ctx.fillRect(lx, ly, PX * (flip ? 3 : 1), PX);
        ctx.fillRect(lx + (flip ? PX : 0), ly - PX, PX, PX * 3);
      }

      // click sparkles: four-point stars
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vx *= 0.95;
        s.vy *= 0.95;
        s.life -= 0.025;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        const r = s.r * s.life;
        ctx.globalAlpha = s.life;
        ctx.fillStyle = gold;
        ctx.fillRect(snap(s.x - r), snap(s.y) - 1, snap(r * 2), PX);
        ctx.fillRect(snap(s.x) - 1, snap(s.y - r), PX, snap(r * 2));
      }
      ctx.globalAlpha = 1;

      // text box: black with a white border, typed out. Wrapped into lines up front (never squeezed to fit).
      if (box) {
        box.shown = Math.min(box.text.length, box.shown + 0.6);
        if (box.shown >= box.text.length) box.life -= 0.008;
        const bw = Math.min(360, w - 24);
        ctx.font = '16px ui-monospace, "Courier New", monospace';
        // like the game's boxes: the "*" hangs in the margin and wrapped lines line up with the first line's text
        const ind = ctx.measureText('* ').width, body = box.text.replace(/^\* /, '');
        const lines: string[] = [];
        let line = '';
        for (const word of body.split(' ')) {
          const next = line ? `${line} ${word}` : word;
          if (ctx.measureText(next).width > bw - 28 - ind && line) {
            lines.push(line);
            line = word;
          } else line = next;
        }
        lines.push(line);
        const bh = 30 + lines.length * 22;
        ctx.globalAlpha = Math.max(0, Math.min(1, box.life * 3));
        ctx.fillStyle = '#000';
        ctx.fillRect(box.x, box.y, bw, bh);
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = PX;
        ctx.strokeRect(box.x + 1.5, box.y + 1.5, bw - 3, bh - 3);
        ctx.fillStyle = '#fff';
        if (box.shown >= 1) ctx.fillText('*', box.x + 14, box.y + 30);
        let left = Math.floor(box.shown) - (box.text.length - body.length);
        lines.forEach((l, i) => {
          if (left <= 0) return;
          ctx.fillText(l.slice(0, left), box!.x + 14 + ind, box!.y + 30 + i * 22);
          left -= l.length + 1;
        });
        ctx.globalAlpha = 1;
        if (box.life <= 0) box = null;
      }
    },
  };
}
