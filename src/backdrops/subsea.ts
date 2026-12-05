/**
 * Alien Sea: an alien ocean planet (turquoise shallows into the deep).
 * - sunlight shimmering on the surface (caustics) and shafts of light coming down
 * - the seabed: tall swaying vines with glowing seed pods, pink coral tubes, fans that glow in the dark
 * - a huge crashed starship half-buried in the haze, its lights blinking
 * - schools of round, big-eyed alien fish that scatter from the cursor; bubbles rising from vents
 * - rarely: an enormous leviathan's shadow gliding through the deep
 * - click: a scanner pulse (ring + grid sweep) and a burst of bubbles
 */
import { badgeEvent, rand, type Effect } from './kit';

interface Fish { x: number; y: number; vx: number; vy: number; s: number; hue: string; school: number }

export default function subsea(colors: string[]): Effect {
  const [teal, glow, coral] = colors;
  let w = 0, h = 0;
  let back: HTMLCanvasElement | null = null;
  let vines: { x: number; hgt: number; seed: number; pods: number[] }[] = [];
  let fans: { x: number; s: number; seed: number }[] = [];
  let fish: Fish[] = [];
  let bubbles: { x: number; y: number; r: number; vy: number }[] = [];
  let scans: { x: number; y: number; r: number }[] = [];
  let leviathan: { x: number; dir: number; y: number } | null = null;
  let nextLev = rand(25, 45);
  const bed = () => h - Math.max(60, h * 0.13);

  const buildBack = () => {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const g = back.getContext('2d')!;
    const sea = g.createLinearGradient(0, 0, 0, h);
    sea.addColorStop(0, '#2fc4cf');
    sea.addColorStop(0.25, '#118aa0');
    sea.addColorStop(0.6, '#08506a');
    sea.addColorStop(1, '#031a2b');
    g.fillStyle = sea;
    g.fillRect(0, 0, w, h);
    // the wreck: a huge angular hull, half-buried, hazy with distance
    const wx = w * (w > h ? 0.72 : 0.6), wy = bed() - h * 0.04, ws = Math.min(w, h) * 0.9;
    g.globalAlpha = 0.35;
    g.fillStyle = '#0a3a4c';
    g.beginPath();
    g.moveTo(wx - ws * 0.5, wy);
    g.lineTo(wx - ws * 0.38, wy - ws * 0.22);
    g.lineTo(wx + ws * 0.05, wy - ws * 0.3);
    g.lineTo(wx + ws * 0.28, wy - ws * 0.18);
    g.lineTo(wx + ws * 0.22, wy - ws * 0.42); // the broken tower
    g.lineTo(wx + ws * 0.3, wy - ws * 0.44);
    g.lineTo(wx + ws * 0.36, wy - ws * 0.16);
    g.lineTo(wx + ws * 0.55, wy);
    g.closePath();
    g.fill();
    g.globalAlpha = 1;
    // the seabed: dunes of pale sand with darker rock
    g.fillStyle = '#0d3a44';
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w + 20; x += 20) g.lineTo(x, bed() - Math.sin(x * 0.008) * 18 - Math.sin(x * 0.02) * 6);
    g.lineTo(w, h);
    g.closePath();
    g.fill();
    g.fillStyle = '#06222c';
    g.fillRect(0, bed() + 20, w, h);
  };

  const newFish = (school: number, x: number, y: number): Fish => ({
    x: x + rand(-40, 40), y: y + rand(-25, 25), vx: rand(0.4, 1) * (Math.random() < 0.5 ? 1 : -1), vy: 0, s: rand(5, 9),
    hue: ['#ffcf6a', '#ff8fb0', '#8ff0e0'][school % 3], school,
  });

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildBack();
      vines = Array.from({ length: Math.round(w / 90) }, () => ({ x: rand(0, w), hgt: rand(h * 0.25, h * 0.6), seed: rand(0, 10), pods: Array.from({ length: 4 }, () => rand(0.3, 0.9)) }));
      fans = Array.from({ length: Math.round(w / 140) }, () => ({ x: rand(0, w), s: rand(0.7, 1.3), seed: rand(0, 10) }));
      fish = [];
      for (let sc = 0; sc < 3; sc++) {
        const cx = rand(w * 0.1, w * 0.9), cy = rand(h * 0.2, h * 0.65);
        for (let i = 0; i < 7; i++) fish.push(newFish(sc, cx, cy));
      }
      bubbles = Array.from({ length: 30 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(1, 4), vy: rand(0.4, 1.2) }));
    },
    click(x, y) {
      scans.push({ x, y, r: 0 });
      for (let i = 0; i < 12; i++) bubbles.push({ x: x + rand(-12, 12), y: y + rand(-8, 8), r: rand(1.5, 4.5), vy: rand(0.8, 2) });
    },
    frame({ ctx, t, mouse: m }) {
      if (back) ctx.drawImage(back, 0, 0);
      // caustics: wavy bright lines near the surface
      ctx.strokeStyle = 'rgba(210,255,250,0.22)';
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
        const lg = ctx.createLinearGradient(0, 0, 0, h * 0.8);
        lg.addColorStop(0, 'rgba(220,255,250,0.13)');
        lg.addColorStop(1, 'rgba(220,255,250,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(w * fx - 30 + sway, 0);
        ctx.lineTo(w * fx + 30 + sway, 0);
        ctx.lineTo(w * fx + 120 + sway * 2, h * 0.8);
        ctx.lineTo(w * fx - 20 + sway * 2, h * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      // the wreck's lights blink
      const wx = w * (w > h ? 0.72 : 0.6), wy = bed() - h * 0.04, ws = Math.min(w, h) * 0.9;
      for (const [lx, ly, ph] of [[0.26, -0.41, 0], [0.05, -0.29, 1.3], [-0.3, -0.2, 2.1]] as [number, number, number][]) {
        ctx.globalAlpha = Math.sin(t * 2 + ph) > 0.6 ? 0.9 : 0.15;
        ctx.fillStyle = '#ffb14a';
        ctx.beginPath();
        ctx.arc(wx + lx * ws, wy + ly * ws, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // the leviathan: rare, huge, slow, a dark shape in the deep
      nextLev -= 1 / 60;
      if (!leviathan && nextLev <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        leviathan = { x: dir > 0 ? -w * 0.6 : w * 1.6, dir, y: rand(h * 0.35, h * 0.6) };
        nextLev = rand(50, 90);
      }
      if (leviathan) {
        const L = leviathan, len = Math.min(w * 0.7, 700);
        L.x += L.dir * 0.9;
        // it swims right over your cursor: you've been eaten (badge)
        if (m.active && Math.hypot(m.x - L.x, m.y - L.y) < 60) badgeEvent('snack');
        ctx.save();
        ctx.translate(L.x, L.y);
        ctx.scale(L.dir, 1);
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = '#021018';
        ctx.beginPath();
        // a long tapering body that undulates, with a broad head and fins
        ctx.moveTo(0, 0);
        for (let i = 0; i <= 20; i++) {
          const k = i / 20;
          ctx.lineTo(-k * len, Math.sin(t * 1.2 - k * 5) * 14 * k - (1 - k) * 26);
        }
        for (let i = 20; i >= 0; i--) {
          const k = i / 20;
          ctx.lineTo(-k * len, Math.sin(t * 1.2 - k * 5) * 14 * k + (1 - k) * 22);
        }
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-len * 0.15, 10);
        ctx.lineTo(-len * 0.28, 55 + Math.sin(t * 2) * 6);
        ctx.lineTo(-len * 0.3, 14);
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 1;
        if (L.x < -w * 0.8 || L.x > w * 1.8) leviathan = null;
      }

      // fish: schools that swim and wrap round, scatter away from the cursor
      for (const f of fish) {
        const mates = fish.filter((o) => o.school === f.school);
        const cx = mates.reduce((a, o) => a + o.x, 0) / mates.length, cy = mates.reduce((a, o) => a + o.y, 0) / mates.length;
        f.vx += (cx - f.x) * 0.0006;
        f.vy += (cy - f.y) * 0.0006 + Math.sin(t + f.s) * 0.005;
        if (m.active) {
          const d = Math.hypot(f.x - m.x, f.y - m.y);
          if (d < 110) {
            f.vx += ((f.x - m.x) / d) * 0.25;
            f.vy += ((f.y - m.y) / d) * 0.25;
          }
        }
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > 2.4) [f.vx, f.vy] = [(f.vx / sp) * 2.4, (f.vy / sp) * 2.4];
        if (sp < 0.5) f.vx += Math.sign(f.vx || 1) * 0.05;
        f.x += f.vx;
        f.y += f.vy;
        if (f.x < -30) f.x = w + 30;
        if (f.x > w + 30) f.x = -30;
        f.y = Math.max(h * 0.12, Math.min(bed() - 20, f.y));
        // round body, tail, big eye
        const dir = f.vx >= 0 ? 1 : -1;
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.scale(dir, 1);
        ctx.fillStyle = f.hue;
        ctx.beginPath();
        ctx.ellipse(0, 0, f.s, f.s * 0.8, 0, 0, Math.PI * 2);
        ctx.moveTo(-f.s * 0.8, 0);
        ctx.lineTo(-f.s * 1.7, -f.s * 0.6 + Math.sin(t * 10 + f.s) * 1.5);
        ctx.lineTo(-f.s * 1.7, f.s * 0.6 + Math.sin(t * 10 + f.s) * 1.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(f.s * 0.35, -f.s * 0.15, f.s * 0.38, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#071820';
        ctx.beginPath();
        ctx.arc(f.s * 0.45, -f.s * 0.15, f.s * 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // seabed life: vines with glowing pods, coral tubes, glowing fans
      for (const v of vines) {
        const base = bed() + 6;
        ctx.strokeStyle = '#2f6b3a';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(v.x, base);
        const seg = 12;
        const pts: [number, number][] = [];
        for (let i = 1; i <= seg; i++) {
          const k = i / seg;
          const px = v.x + Math.sin(t * 0.7 + v.seed + k * 3) * 14 * k + (m.active && Math.abs(m.x - v.x) < 80 ? m.vx * k * 0.8 : 0);
          const py = base - v.hgt * k;
          ctx.lineTo(px, py);
          pts.push([px, py]);
        }
        ctx.stroke();
        for (const pk of v.pods) {
          const [px, py] = pts[Math.min(seg - 1, Math.floor(pk * seg))];
          ctx.fillStyle = '#f2e36a';
          ctx.shadowColor = '#f2e36a';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(px + 5, py, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      for (const f of fans) {
        const base = bed() + 10, s = f.s * Math.max(0.8, w / 900);
        ctx.fillStyle = coral;
        for (const dx of [-8, 0, 8]) ctx.fillRect(f.x + dx * s - 3 * s, base - (26 + Math.abs(dx) * -1.2) * s, 6 * s, (26 + Math.abs(dx) * -1.2) * s); // coral tubes
        const pulse = 0.5 + Math.sin(t * 1.5 + f.seed) * 0.3;
        ctx.globalAlpha = 0.5 + pulse * 0.4;
        ctx.fillStyle = glow;
        ctx.shadowColor = glow;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.moveTo(f.x + 22 * s, base);
        ctx.arc(f.x + 22 * s, base, 18 * s, Math.PI * 1.1, Math.PI * 1.9);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
      }

      // bubbles rising (from vents along the bed, and from clicks)
      if (Math.random() < 0.1) bubbles.push({ x: rand(0, w), y: bed() + 10, r: rand(1, 3.5), vy: rand(0.5, 1.4) });
      ctx.strokeStyle = 'rgba(220,255,250,0.6)';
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
