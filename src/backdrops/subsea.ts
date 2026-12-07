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

interface Fish { x: number; y: number; vx: number; vy: number; s: number; school: number }

/**
 * A little reef fish: a tapered body with a darker back and pale belly, a forked tail that wags (the body
 * bends with it), a dorsal and a pectoral fin, and a bright eye near the front. Tilts with its swim direction.
 */
function drawFish(ctx: CanvasRenderingContext2D, f: Fish, t: number) {
  const dir = f.vx >= 0 ? 1 : -1, s = f.s;
  const wag = Math.sin(t * 12 + s * 3) * s * 0.18;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.scale(dir, 1);
  ctx.rotate(Math.atan2(f.vy, Math.abs(f.vx) + 0.001) * 0.6);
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

export default function subsea(colors: string[]): Effect {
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
  const bed = () => h - Math.max(50, h * 0.11);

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
    for (let x = 0; x <= w + 20; x += 20) g.lineTo(x, bed() - Math.sin(x * 0.008) * 14 - Math.sin(x * 0.021) * 5);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(120,100,60,0.18)';
    for (let i = 0; i < w / 6; i++) g.fillRect(rand(0, w), rand(bed(), h), 2, 1); // grains
    // coral: brain domes, table coral, tube coral (stay put; the glowing fans are animated)
    const k = Math.max(0.8, Math.min(1.4, w / 900));
    for (let i = 0; i < Math.round(w / 150); i++) {
      const x = rand(0, w), y = bed() + rand(0, 14);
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
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildBack();
      grass = Array.from({ length: Math.round(w / 18) }, () => ({ x: rand(0, w), hgt: rand(14, 34), seed: rand(0, 10) }));
      fans = Array.from({ length: Math.round(w / 220) }, () => ({ x: rand(0, w), s: rand(0.7, 1.2), seed: rand(0, 10) }));
      fish = [];
      for (let sc = 0; sc < 3; sc++) {
        const cx = rand(w * 0.1, w * 0.9), cy = rand(h * 0.25, h * 0.7);
        for (let i = 0; i < 6; i++) fish.push({ x: cx + rand(-40, 40), y: cy + rand(-25, 25), vx: rand(0.5, 1) * (sc % 2 ? -1 : 1), vy: 0, s: rand(7, 11), school: sc });
      }
      bubbles = Array.from({ length: 25 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 4), vy: rand(0.4, 1.2) }));
    },
    click(x, y) {
      scans.push({ x, y, r: 0 });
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
      // light shafts
      for (const fx of [0.2, 0.5, 0.78]) {
        const sway = Math.sin(t * 0.3 + fx * 7) * 30;
        const lg = ctx.createLinearGradient(0, 0, 0, h * 0.85);
        lg.addColorStop(0, 'rgba(255,255,250,0.16)');
        lg.addColorStop(1, 'rgba(255,255,250,0)');
        ctx.fillStyle = lg;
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
      for (const f of fish) {
        const mates = fish.filter((o) => o.school === f.school);
        const cx = mates.reduce((a, o) => a + o.x, 0) / mates.length, cy = mates.reduce((a, o) => a + o.y, 0) / mates.length;
        f.vx += (cx - f.x) * 0.0006;
        f.vy += (cy - f.y) * 0.0006 + Math.sin(t + f.s) * 0.005;
        if (m.active) {
          const d = Math.hypot(f.x - m.x, f.y - m.y);
          if (d < 100) {
            f.vx += ((f.x - m.x) / d) * 0.22;
            f.vy += ((f.y - m.y) / d) * 0.22;
          }
        }
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > 2.2) [f.vx, f.vy] = [(f.vx / sp) * 2.2, (f.vy / sp) * 2.2];
        if (sp < 0.5) f.vx += Math.sign(f.vx || 1) * 0.05;
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < -30) f.x = w + 30;
        if (f.x > w + 30) f.x = -30;
        f.y = Math.max(h * 0.12, Math.min(bed() - 30, f.y));
        drawFish(ctx, f, t);
      }

      // seagrass: short blades swaying gently in the current (no cursor physics)
      ctx.strokeStyle = '#4fa070';
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (const gr of grass) {
        const base = bed() + 8;
        for (const dx of [-3, 0, 3]) {
          const sway = Math.sin(t * 1.1 + gr.seed + dx * 0.3) * 5;
          ctx.beginPath();
          ctx.moveTo(gr.x + dx, base);
          ctx.quadraticCurveTo(gr.x + dx + sway * 0.4, base - gr.hgt * 0.6, gr.x + dx + sway, base - gr.hgt);
          ctx.stroke();
        }
      }
      // glowing sea fans
      for (const f of fans) {
        const base = bed() + 12, s = f.s * Math.max(0.8, w / 900);
        const pulse = 0.5 + Math.sin(t * 1.5 + f.seed) * 0.3;
        ctx.globalAlpha = 0.55 + pulse * 0.35;
        ctx.fillStyle = f.seed > 5 ? glow : coralPink;
        ctx.shadowColor = ctx.fillStyle as string;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(f.x, base);
        ctx.arc(f.x, base, 22 * s, Math.PI * 1.1, Math.PI * 1.9);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      // bubbles
      if (Math.random() < 0.08) bubbles.push({ x: rand(0, w), y: bed() + 10, r: rand(1, 3.5), vy: rand(0.5, 1.4) });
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
