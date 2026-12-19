/**
 * Alien Sea: sunny alien shallows (bright turquoise water over pale sand).
 * - sunlight shimmering on the surface and swaying light shafts; a wreck far off in the haze
 * - coral everywhere: brain-coral domes, orange table coral, purple tube coral, glowing fans; seagrass that
 *   sways gently
 * - schools of little yellow big-eyed fish (they scatter from the cursor); bubbles rising
 * - now and then a big round fish cruises through, mouth opening and closing (get your cursor in its mouth:
 *   that's the Snack badge)
 * - click: a scanner pulse (ring + grid sweep) and a burst of bubbles
 */
import { badgeEvent, rand, type Effect } from './kit';

interface Fish { x: number; y: number; vx: number; vy: number; s: number; school: number; face: number }

/**
 * A little reef fish: a tapered body with a darker back and pale belly, a forked tail that wags (the body
 * bends with it), a dorsal and a pectoral fin, and a bright eye near the front. Tilts with its swim direction.
 */
function paintFish(ctx: CanvasRenderingContext2D, s: number, wagPhase: number) {
  const wag = Math.sin(wagPhase) * s * 0.18;
  const t = wagPhase / 12;
  ctx.save();
  // tail fin
  ctx.fillStyle = '#e0a51c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.95, wag * 0.6);
  ctx.lineTo(-s * 1.75, -s * 0.6 + wag);
  ctx.lineTo(-s * 1.5, wag);
  ctx.lineTo(-s * 1.75, s * 0.6 + wag);
  ctx.closePath();
  ctx.fill();
  // dorsal fin
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, -s * 0.5);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.95, s * 0.3, -s * 0.55);
  ctx.fill();
  // body: rounded at the head, narrowing to the tail
  ctx.fillStyle = '#ffd23a';
  ctx.beginPath();
  ctx.moveTo(s * 1.05, 0);
  ctx.bezierCurveTo(s * 0.95, -s * 0.72, -s * 0.3, -s * 0.7, -s * 1.0, wag * 0.6 - s * 0.12);
  ctx.lineTo(-s * 1.0, wag * 0.6 + s * 0.12);
  ctx.bezierCurveTo(-s * 0.3, s * 0.7, s * 0.95, s * 0.66, s * 1.05, 0);
  ctx.fill();
  // darker back, lighter belly
  ctx.fillStyle = 'rgba(200,120,10,.35)';
  ctx.beginPath();
  ctx.moveTo(s * 0.9, -s * 0.3);
  ctx.bezierCurveTo(s * 0.6, -s * 0.66, -s * 0.3, -s * 0.62, -s * 0.95, wag * 0.6 - s * 0.1);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.2, s * 0.9, -s * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,250,210,.55)';
  ctx.beginPath();
  ctx.ellipse(s * 0.1, s * 0.34, s * 0.6, s * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();
  // a stripe behind the gills
  ctx.strokeStyle = 'rgba(190,90,10,.5)';
  ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath();
  ctx.moveTo(s * 0.25, -s * 0.58);
  ctx.quadraticCurveTo(s * 0.05, 0, s * 0.25, s * 0.56);
  ctx.stroke();
  // pectoral fin
  ctx.fillStyle = 'rgba(255,240,170,.85)';
  ctx.beginPath();
  ctx.ellipse(s * 0.05, s * 0.18, s * 0.3, s * 0.12, 0.6 + Math.sin(t * 9 + s) * 0.4, 0, Math.PI * 2);
  ctx.fill();
  // eye: big, near the front, with a glint
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(s * 0.58, -s * 0.12, s * 0.27, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0b1820';
  ctx.beginPath();
  ctx.arc(s * 0.64, -s * 0.12, s * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillRect(s * 0.66, -s * 0.2, Math.max(1, s * 0.07), Math.max(1, s * 0.07));
  ctx.restore();
}

/** The fish drawn once per tail position (8 frames, at 2× for sharpness), so a frame is just a few drawImages. */
const FISH_S = 12, FISH_FRAMES = 8;
let fishSheet: HTMLCanvasElement | null = null;
function fishFrames() {
  if (fishSheet) return fishSheet;
  const cw = FISH_S * 4, ch = FISH_S * 2.4;
  fishSheet = document.createElement('canvas');
  fishSheet.width = cw * 2 * FISH_FRAMES;
  fishSheet.height = ch * 2;
  const g = fishSheet.getContext('2d')!;
  for (let i = 0; i < FISH_FRAMES; i++) {
    g.save();
    g.translate((i * cw + cw * 0.55) * 2, ch);
    g.scale(2, 2);
    paintFish(g, FISH_S, (i / FISH_FRAMES) * Math.PI * 2);
    g.restore();
  }
  return fishSheet;
}
function drawFish(ctx: CanvasRenderingContext2D, f: Fish, t: number) {
  const sheet = fishFrames(), cw = FISH_S * 4, ch = FISH_S * 2.4;
  const fr = Math.floor((((t * 12 + f.s * 3) / (Math.PI * 2)) % 1) * FISH_FRAMES);
  const k = f.s / FISH_S;
  ctx.save();
  ctx.translate(f.x, f.y);
  // turning round: the fish squashes through face-on instead of flipping in one frame
  ctx.scale(f.face * k, k);
  ctx.rotate(Math.atan2(f.vy, Math.abs(f.vx) + 0.3) * 0.5);
  ctx.drawImage(sheet, fr * cw * 2, 0, cw * 2, ch * 2, -cw * 0.55, -ch / 2, cw, ch);
  ctx.restore();
}

/** A far-off giant: a long dark shape that drifts across the deep, very slowly. */
function drawLeviathan(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, dir: number, t: number) {
  const N = 28, top: [number, number][] = [], bot: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const f = i / N; // 0 = head, 1 = tail tip
    const px = x - dir * f * len;
    const py = y + Math.sin(t * 0.6 - f * 5) * len * 0.035 * f + Math.sin(f * 3) * len * 0.02;
    // head bulge, a long thick body, a thin whip of a tail
    const wdt = len * (f < 0.08 ? 0.03 + f * 0.6 : 0.078 * (1 - Math.pow(f, 1.6)) + 0.004);
    top.push([px, py - wdt]);
    bot.push([px, py + wdt * 0.8]);
  }
  ctx.beginPath();
  ctx.moveTo(...top[0]);
  for (const p of top) ctx.lineTo(...p);
  for (let i = bot.length - 1; i >= 0; i--) ctx.lineTo(...bot[i]);
  ctx.closePath();
  ctx.fill();
  // fins along the body, rippling
  for (const f of [0.18, 0.32, 0.5]) {
    const i = Math.round(f * N), [px, py] = bot[i];
    const flap = Math.sin(t * 0.9 + f * 6) * len * 0.02;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px - dir * len * 0.08, py + len * 0.07 + flap);
    ctx.lineTo(px - dir * len * 0.1, py + len * 0.01);
    ctx.closePath();
    ctx.fill();
  }
  // a pair of long head fins sweeping back
  const [hx, hy] = top[2];
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.quadraticCurveTo(hx - dir * len * 0.08, hy - len * 0.08, hx - dir * len * 0.2, hy - len * 0.05 + Math.sin(t * 0.7) * len * 0.01);
  ctx.lineTo(hx - dir * len * 0.06, hy + len * 0.01);
  ctx.closePath();
  ctx.fill();
}

export default function subsea(colors: string[]): Effect {
  let wreckScans = 0;
  const [teal, glow, coralPink] = colors;
  let w = 0, h = 0;
  let back: HTMLCanvasElement | null = null;
  let grass: { x: number; hgt: number; seed: number }[] = [];
  let fans: { x: number; s: number; seed: number }[] = [];
  let fish: Fish[] = [];
  let bubbles: { x: number; y: number; r: number; vy: number }[] = [];
  let scans: { x: number; y: number; r: number }[] = [];
  let big: { x: number; y: number; dir: number; t: number } | null = null;
  let nextBig = rand(12, 22);
  let giant: { x: number; y: number; dir: number; len: number } | null = null;
  let nextGiant = rand(15, 30);
  let shafts: CanvasGradient | null = null;
  let fanSprites: HTMLCanvasElement[] = [];
  const bed = () => h - Math.max(50, h * 0.11);
  /** the sand's surface at x (the dunes rise and dip around bed()) */
  const sandY = (x: number) => bed() - Math.sin(x * 0.008) * 14 - Math.sin(x * 0.021) * 5;

  /** Water, the far wreck, sand and the coral (static). */
  const buildBack = () => {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const g = back.getContext('2d')!;
    const sea = g.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, '#7beff0');
    sea.addColorStop(0.35, '#2fc0cf');
    sea.addColorStop(1, '#12809a');
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    // the wreck, small and hazy in the distance
    const wx = w * 0.78, wy = bed() - h * 0.1, ws = Math.min(w, h) * 0.45;
    g.globalAlpha = 0.18;
    g.fillStyle = '#0b5a6e';
    g.beginPath();
    g.moveTo(wx - ws * 0.5, wy);
    g.lineTo(wx - ws * 0.3, wy - ws * 0.2);
    g.lineTo(wx + ws * 0.15, wy - ws * 0.26);
    g.lineTo(wx + ws * 0.2, wy - ws * 0.45);
    g.lineTo(wx + ws * 0.28, wy - ws * 0.42);
    g.lineTo(wx + ws * 0.32, wy - ws * 0.14);
    g.lineTo(wx + ws * 0.5, wy);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    // pale sand dunes
    g.fillStyle = '#d8c99c';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 10) g.lineTo(x, sandY(x));
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(120,100,60,0.18)';
    for (let i = 0; i < w / 6; i++) {
      const x = rand(0, w);
      g.fillRect(x, rand(sandY(x) + 2, h), 2, 1); // grains
    }
    // coral: brain domes, table coral, tube coral (stay put; the glowing fans are animated)
    const k = Math.max(0.8, Math.min(1.4, w / 900));
    for (let i = 0; i < Math.round(w / 150); i++) {
      const x = rand(0, w), y = sandY(x) + rand(3, 8); // sitting in the sand, not floating over a dip
      const type = i % 3;
      if (type === 0) {
        // brain coral: a bumpy dome with ridges
        const r = rand(18, 30) * k;
        g.fillStyle = ['#e07aa8', '#b07ad8', '#ff9e7a'][i % 3];
        g.beginPath();
        g.ellipse(x, y, r, r * 0.75, 0, Math.PI, 0);
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 1.5;
        for (let j = 1; j < 4; j++) {
          g.beginPath();
          g.ellipse(x, y, r * (j / 4), r * 0.75 * (j / 4), 0, Math.PI * 1.1, Math.PI * 1.9);
          g.stroke();
        }
      } else if (type === 1) {
        // table coral: a stalk and flat plates
        g.fillStyle = '#f0a050';
        g.fillRect(x - 3 * k, y - 26 * k, 6 * k, 26 * k);
        for (const [dy, pw] of [[-26, 34], [-16, 24]]) {
          g.beginPath();
          g.ellipse(x, y + dy * k, pw * k, 5 * k, 0, 0, Math.PI * 2);
          g.fill();
        }
      } else {
        // tube coral: a bunch of purple tubes with lighter rims
        for (let j = 0; j < 5; j++) {
          const tx = x + (j - 2) * 7 * k, th = rand(18, 40) * k;
          g.fillStyle = '#8a5ad0';
          g.fillRect(tx - 3 * k, y - th, 6 * k, th);
          g.fillStyle = '#c9a6ff';
          g.beginPath();
          g.ellipse(tx, y - th, 3.5 * k, 1.8 * k, 0, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
  };

  return {
    maxDpr: 1.25,
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildBack();
      grass = Array.from({ length: Math.round(w / 18) }, () => ({ x: rand(0, w), hgt: rand(14, 34), seed: rand(0, 10) }));
      fans = Array.from({ length: Math.round(w / 220) }, () => ({ x: rand(0, w), s: rand(0.7, 1.2), seed: rand(0, 10) }));
      fish = [];
      for (let sc = 0; sc < 3; sc++) {
        const cx = rand(w * 0.1, w * 0.9), cy = rand(h * 0.25, h * 0.7);
        for (let i = 0; i < 6; i++) fish.push({ x: cx + rand(-40, 40), y: cy + rand(-25, 25), vx: rand(0.5, 1) * (sc % 2 ? -1 : 1), vy: 0, s: rand(7, 11), school: sc, face: sc % 2 ? -1 : 1 });
      }
      shafts = null;
      // sea fans are drawn once with their glow baked in (shadowBlur every frame was slow)
      fanSprites = [glow, coralPink].map((c) => {
        const R = 22 * Math.max(0.8, w / 900) * 1.2, pad = 14;
        const cv = document.createElement('canvas');
        cv.width = Math.ceil(R * 2 + pad * 2);
        cv.height = Math.ceil(R + pad * 2);
        const g = cv.getContext('2d')!;
        g.fillStyle = c;
        g.shadowColor = c;
        g.shadowBlur = 12;
        g.beginPath();
        g.moveTo(cv.width / 2, R + pad);
        g.arc(cv.width / 2, R + pad, R, Math.PI * 1.1, Math.PI * 1.9);
        g.closePath();
        g.fill();
        g.shadowBlur = 0;
        g.strokeStyle = 'rgba(255,255,255,.35)';
        g.lineWidth = 1;
        for (let a = 1.15; a < 1.9; a += 0.12) {
          g.beginPath();
          g.moveTo(cv.width / 2, R + pad);
          g.lineTo(cv.width / 2 + Math.cos(a * Math.PI) * R * 0.92, R + pad + Math.sin(a * Math.PI) * R * 0.92);
          g.stroke();
        }
        return cv;
      });
      bubbles = Array.from({ length: 25 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 4), vy: rand(0.4, 1.2) }));
    },
    click(x, y) {
      scans.push({ x, y, r: 0 });
      // scan the far wreck five times: the scanner has it all mapped
      const wx = w * 0.78, wy = bed() - h * 0.1, ws = Math.min(w, h) * 0.45;
      if (Math.abs(x - wx) < ws * 0.45 && y < wy && y > wy - ws * 0.4 && ++wreckScans === 5) badgeEvent('salvager');
      for (let i = 0; i < 12; i++) bubbles.push({ x: x + rand(-12, 12), y: y + rand(-8, 8), r: rand(1.5, 4.5), vy: rand(0.8, 2) });
    },
    frame({ ctx, t, mouse: m }) {
      if (back) ctx.drawImage(back, 0, 0);
      // caustics near the surface
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2;
      for (let row = 0; row < 6; row++) {
        ctx.beginPath();
        const y0 = row * h * 0.035 + 6;
        for (let x = 0; x <= w; x += 16) {
          const y = y0 + Math.sin(x * 0.03 + t * 1.6 + row) * 5 + Math.sin(x * 0.011 - t + row * 2) * 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.globalAlpha = 1 - row / 6;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // the giant in the deep: every couple of minutes, a dark shape a screen long drifts across, far off
      nextGiant -= 1 / 60;
      if (!giant && nextGiant <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1, len = Math.max(w, h) * rand(0.7, 0.95);
        giant = { x: dir > 0 ? -60 : w + 60, y: rand(h * 0.3, h * 0.5), dir, len };
      }
      if (giant) {
        giant.x += giant.dir * 0.45;
        ctx.fillStyle = 'rgba(8,52,70,0.26)';
        drawLeviathan(ctx, giant.x, giant.y, giant.len, giant.dir, t);
        if ((giant.dir > 0 && giant.x - giant.len > w + 60) || (giant.dir < 0 && giant.x + giant.len < -60)) {
          giant = null;
          nextGiant = rand(90, 150);
        }
      }
      // light shafts
      for (const fx of [0.2, 0.5, 0.78]) {
        const sway = Math.sin(t * 0.3 + fx * 7) * 30;
        if (!shafts) {
          shafts = ctx.createLinearGradient(0, 0, 0, h * 0.85);
          shafts.addColorStop(0, 'rgba(255,255,250,0.16)');
          shafts.addColorStop(1, 'rgba(255,255,250,0)');
        }
        ctx.fillStyle = shafts;
        ctx.beginPath();
        ctx.moveTo(w * fx - 30 + sway, 0);
        ctx.lineTo(w * fx + 30 + sway, 0);
        ctx.lineTo(w * fx + 120 + sway * 2, h * 0.85);
        ctx.lineTo(w * fx - 20 + sway * 2, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      // the big round fish: cruises through now and then, gulping
      nextBig -= 1 / 60;
      if (!big && nextBig <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        big = { x: dir > 0 ? -120 : w + 120, y: rand(h * 0.3, h * 0.6), dir, t: 0 };
        nextBig = rand(25, 45);
      }
      if (big) {
        const B = big, s = Math.max(0.9, Math.min(1.6, w / 800));
        B.t += 1 / 60;
        B.x += B.dir * 1.1;
        const gulp = Math.max(0, Math.sin(B.t * 2.2)); // mouth opening
        const mx = B.x + B.dir * 46 * s, my = B.y + 6 * s;
        if (m.active && gulp > 0.4 && Math.hypot(m.x - mx, m.y - my) < 26 * s) badgeEvent('snack');
        ctx.save();
        ctx.translate(B.x, B.y);
        ctx.scale(B.dir * s, s);
        const wag = Math.sin(B.t * 5);
        // tail: a broad forked fin that sways
        ctx.fillStyle = '#e8742a';
        ctx.beginPath();
        ctx.moveTo(-42, 0);
        ctx.quadraticCurveTo(-62, -6 + wag * 3, -84, -30 + wag * 6);
        ctx.quadraticCurveTo(-72, 0 + wag * 4, -84, 30 + wag * 6);
        ctx.quadraticCurveTo(-62, 6 + wag * 3, -42, 0);
        ctx.fill();
        // dorsal fin
        ctx.beginPath();
        ctx.moveTo(-20, -30);
        ctx.quadraticCurveTo(-4, -56 + wag * 2, 14, -33);
        ctx.fill();
        // body: round, shaded from a darker back to a pale belly
        const body = ctx.createLinearGradient(0, -36, 0, 36);
        body.addColorStop(0, '#e8742a');
        body.addColorStop(0.45, '#ff9a3c');
        body.addColorStop(1, '#ffd27a');
        ctx.fillStyle = body;
        ctx.beginPath();
        ctx.moveTo(-46, 0);
        ctx.bezierCurveTo(-40, -40, 34, -44, 50, -2);
        ctx.bezierCurveTo(52, 26, 20, 40, -6, 36);
        ctx.bezierCurveTo(-30, 32, -46, 18, -46, 0);
        ctx.fill();
        // spots along the back
        ctx.fillStyle = 'rgba(200,80,20,.35)';
        for (const [x, y, r] of [[-22, -18, 4], [-8, -24, 3], [6, -20, 3.5], [-30, -4, 3]]) {
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
        // gill curve
        ctx.strokeStyle = 'rgba(150,60,10,.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(30, 2, 20, Math.PI * 0.6, Math.PI * 1.35);
        ctx.stroke();
        // pectoral fin, paddling
        ctx.fillStyle = 'rgba(255,190,110,.9)';
        ctx.beginPath();
        ctx.ellipse(10, 14, 14, 6, 0.5 + Math.sin(B.t * 7) * 0.35, 0, Math.PI * 2);
        ctx.fill();
        // mouth: big lips that open wide
        ctx.fillStyle = '#c4501c';
        ctx.beginPath();
        ctx.ellipse(46, 6, 9, 4 + gulp * 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3a1406';
        ctx.beginPath();
        ctx.ellipse(47, 6, 6, 1 + gulp * 10, 0, 0, Math.PI * 2);
        ctx.fill();
        // eye, with a highlight
        ctx.fillStyle = '#fff8e8';
        ctx.beginPath();
        ctx.arc(26, -12, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#0b1820';
        ctx.beginPath();
        ctx.arc(28, -12, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(29.5, -14, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (B.x < -260 || B.x > w + 260) big = null;
      }

      // little yellow big-eyed fish, in schools; they scatter from the cursor
      const top = h * 0.14, floor = bed() - 60;
      const centres = [0, 1, 2].map((sc) => {
        const mates = fish.filter((o) => o.school === sc);
        return { x: mates.reduce((a, o) => a + o.x, 0) / mates.length, y: mates.reduce((a, o) => a + o.y, 0) / mates.length, vx: mates.reduce((a, o) => a + o.vx, 0) / mates.length };
      });
      for (const f of fish) {
        const c = centres[f.school];
        // stay together and swim the same way
        f.vx += (c.x - f.x) * 0.0006 + (c.vx - f.vx) * 0.02;
        f.vy += (c.y - f.y) * 0.0006 + Math.sin(t + f.s) * 0.005;
        if (m.active) {
          const dx = f.x - m.x, dy = f.y - m.y, d = Math.hypot(dx, dy);
          if (d < 110 && d > 0.1) {
            // dart away mostly sideways (a frightened fish turns and flees, it doesn't dive)
            const k = (1 - d / 110) * 0.35;
            f.vx += (dx / d) * k;
            f.vy += (dy / d) * k * 0.45;
          }
        }
        // keep off the sand and out of the surface: a soft push back that grows near the edge
        if (f.y > floor) f.vy -= (f.y - floor) * 0.004 + 0.02;
        if (f.y < top) f.vy += (top - f.y) * 0.004 + 0.02;
        f.vy *= 0.97;
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > 2.4) [f.vx, f.vy] = [(f.vx / sp) * 2.4, (f.vy / sp) * 2.4];
        if (Math.abs(f.vx) < 0.4) f.vx += Math.sign(f.vx || f.face) * 0.04;
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < -40) f.x = w + 40;
        if (f.x > w + 40) f.x = -40;
        f.y = Math.max(h * 0.08, Math.min(bed() - 20, f.y));
        f.face += ((f.vx >= 0 ? 1 : -1) - f.face) * 0.15;
        drawFish(ctx, f, t);
      }

      // seagrass: short blades swaying gently in the current (no cursor physics)
      ctx.strokeStyle = '#4fa070';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const gr of grass) {
        const base = sandY(gr.x) + 6;
        for (const dx of [-3, 0, 3]) {
          const sway = Math.sin(t * 1.1 + gr.seed + dx * 0.3) * 5;
          ctx.beginPath();
          ctx.moveTo(gr.x + dx, base);
          ctx.quadraticCurveTo(gr.x + dx + sway * 0.4, base - gr.hgt * 0.6, gr.x + dx + sway, base - gr.hgt);
          ctx.stroke();
        }
      }
      // glowing sea fans (pre-drawn with their glow; they pulse in brightness)
      for (const f of fans) {
        const spr = fanSprites[f.seed > 5 ? 0 : 1];
        if (!spr) break;
        const pulse = 0.5 + Math.sin(t * 1.5 + f.seed) * 0.3;
        ctx.globalAlpha = 0.55 + pulse * 0.35;
        const sw = spr.width * f.s, sh = spr.height * f.s;
        ctx.drawImage(spr, f.x - sw / 2, sandY(f.x) + 10 - sh + 14 * f.s, sw, sh);
      }
      ctx.globalAlpha = 1;

      // bubbles
      if (Math.random() < 0.08) bubbles.push({ x: rand(0, w), y: bed(), r: rand(1, 3.5), vy: rand(0.5, 1.4) });
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1;
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.vy;
        b.x += Math.sin(t * 2 + b.r * 3) * 0.3;
        if (b.y < -10) {
          bubbles.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (bubbles.length > 140) bubbles.splice(0, bubbles.length - 140);

      // scanner pulses
      for (let i = scans.length - 1; i >= 0; i--) {
        const s = scans[i];
        s.r += 6;
        const a = Math.max(0, 1 - s.r / 260);
        ctx.strokeStyle = teal;
        ctx.globalAlpha = a;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
        ctx.globalAlpha = a * 0.5;
        ctx.save();
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.clip();
        for (let gx = s.x - s.r; gx < s.x + s.r; gx += 14) {
          ctx.beginPath();
          ctx.moveTo(gx, s.y - s.r);
          ctx.lineTo(gx, s.y + s.r);
          ctx.stroke();
        }
        ctx.restore();
        ctx.globalAlpha = 1;
        if (s.r > 260) scans.splice(i, 1);
      }
    },
  };
}
