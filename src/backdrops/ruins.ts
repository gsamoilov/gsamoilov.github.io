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
    // capitals and bases on the pillars
    for (const fx of cols) {
      const px = Math.round(lw * fx - pillarW / 2), fy = Math.floor((h - 26) / PX);
      for (const [y, grow, c] of [[fy - 3, 5, '#5d3383'], [fy - 7, 3, '#4a2668'], [18, 4, '#5d3383'], [22, 2, '#4a2668']] as [number, number, string][]) {
        g.fillStyle = c;
        g.fillRect(px - grow, y, pillarW + grow * 2, 4);
        g.fillStyle = '#8455b0';
        g.fillRect(px - grow, y, pillarW + grow * 2, 1);
      }
    }
    // the big arch in the middle opens onto a long hall: arch after arch, each paler in the distance, light at its end
    const cx = Math.round(lw / 2), fy = Math.floor((h - 26) / PX), sy = Math.round(lh * 0.6), R = Math.round(Math.min(lw * 0.36, lh * 0.48));
    const arch = (r: number, top: number, foot: number, c: string) => {
      g.fillStyle = c;
      for (let dy = 0; dy <= r; dy++) g.fillRect(cx - Math.floor(Math.sqrt(r * r - dy * dy)), top - dy, Math.floor(Math.sqrt(r * r - dy * dy)) * 2 + 1, 1); // its round top
      g.fillRect(cx - Math.floor(r), top, Math.floor(r) * 2 + 1, foot - top);
    };
    arch(R + 9, sy, fy, '#1a0b29');
    arch(R + 7, sy, fy, '#4a2668');
    // the ring's stones: a joint every few degrees, alternate ones lighter
    for (let a = 0; a < 26; a++) {
      const an = Math.PI + (a / 26) * Math.PI;
      for (let r = R; r <= R + 7; r++) {
        for (let q = 0; q < 1; q += 0.12) {
          g.fillStyle = q < 0.12 ? '#2a1340' : a % 2 ? '#5d3383' : r > R + 5 ? '#7a4aa6' : '#51296f';
          g.fillRect(Math.round(cx + Math.cos(an + (q * Math.PI) / 26) * r), Math.round(sy + Math.sin(an + (q * Math.PI) / 26) * r), 1, 1);
        }
      }
    }
    for (let y = sy; y < fy; y += 9) {
      for (const x of [cx - R - 7, cx + R]) {
        g.fillStyle = (y / 9) % 2 < 1 ? '#5d3383' : '#51296f';
        g.fillRect(x, y, 8, 8);
        g.fillStyle = '#7a4aa6';
        g.fillRect(x, y, 8, 1);
      }
    }
    arch(R, sy, fy, '#12071d');
    const tones = ['#1c0d2c', '#2b1542', '#3d2060', '#55307f', '#7a4ba3'], horizonUp = Math.round(lh * 0.13);
    // the hall's floor, running away to the light
    for (let y = fy - horizonUp; y < fy; y++) {
      const k = (fy - y) / horizonUp;
      g.fillStyle = (Math.floor(8 / (1.15 - k)) % 2) ? '#2b1542' : '#25123a';
      g.fillRect(cx - R, y, R * 2 + 1, 1);
    }
    tones.forEach((c, i) => {
      const s = [0.86, 0.66, 0.49, 0.36, 0.26][i], foot = Math.round(fy - (1 - s) * horizonUp * 1.1), top = Math.round(foot - (fy - sy) * s);
      arch(R * s + 2, top, foot, tones[Math.min(4, i + 1)]); // its lit rim
      arch(R * s, top, foot, c);
    });
    arch(R * 0.19, Math.round(fy - 0.82 * horizonUp * 1.1 - (fy - sy) * 0.19), Math.round(fy - 0.82 * horizonUp * 1.1), '#ffe9b0');
    // that light spills down the hall and over the floor
    const lightY = fy - horizonUp;
    const lg = g.createRadialGradient(cx, lightY, 0, cx, lightY, R * 0.95);
    lg.addColorStop(0, 'rgba(255,214,130,.42)');
    lg.addColorStop(0.5, 'rgba(230,140,170,.12)');
    lg.addColorStop(1, 'rgba(200,110,190,0)');
    g.fillStyle = lg;
    g.fillRect(cx - R, sy - R, R * 2, fy - sy + R);
    // moss and little ferns in the joints and along the arch
    for (let i = 0; i < lw / 2.2; i++) {
      const onArch = Math.random() < 0.4, a = Math.PI + rand(0, Math.PI);
      const x = Math.round(onArch ? cx + Math.cos(a) * (R + 8) : rand(0, lw)), y = Math.round(onArch ? sy + Math.sin(a) * (R + 8) : Math.random() < 0.6 ? fy - 1 : Math.floor(rand(0, lh / 6)) * 6 - 1);
      if (!onArch && Math.abs(x - cx) < R + 8 && y > sy - R && y < fy - 1) continue; // not hanging in the air inside the arch
      g.fillStyle = pick(['#3f7d3a', '#2f5f33', '#5fa04e']);
      g.fillRect(x, y, Math.ceil(rand(1, 5)), 1);
      if (Math.random() < 0.4) g.fillRect(x + 1, y - 1, 2, 1);
    }
    // floor stones
    g.fillStyle = '#211033';
    g.fillRect(0, fy, lw, lh - fy);
    for (let x = 0; x < lw; x += 10) {
      g.fillStyle = Math.abs(x - cx) < R * 0.7 ? '#6b4283' : '#3a1f55';
      g.fillRect(x, fy, 9, 1);
      g.fillStyle = '#2a1541';
      g.fillRect(x, fy + 1, 9, 5);
    }
    // the heap of red leaves, lit from behind along its top, more scattered about
    for (let i = 0; i < 900; i++) {
      const a = Math.random() * Math.PI, r = Math.sqrt(Math.random()), W = Math.min(62, lw * 0.3), yy = Math.sin(a) * r * 15;
      g.fillStyle = yy > 11 ? '#ff8a5c' : pick(yy > 6 ? ['#d23b2f', '#e8573f'] : ['#b52a25', '#8a1a1c', '#9c211f', '#d23b2f']);
      g.fillRect(Math.round(cx + Math.cos(a) * r * W), Math.round(fy - yy), 2, 1);
    }
    for (let i = 0; i < 46; i++) {
      g.fillStyle = pick(['#9c211f', '#d23b2f', '#7a181a']);
      g.fillRect(Math.round(rand(0, lw)), fy + Math.floor(rand(-1, 6)), 2, 1);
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
