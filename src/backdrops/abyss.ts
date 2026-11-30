/**
 * Abyss: the deep sea.
 * - light rays from above, drifting bubbles and marine snow
 * - a dark school of little fish drifts slowly across the background now and then
 * - jellyfish drifting up; hover one and it lights up and pulses faster
 * - a small anglerfish swims by now and then; bring the cursor near its lure and it snaps at it
 * - click: a burst of bubbles
 */
import { badgeEvent, bit, rand, pick, stepBits, type Bit, type Effect } from './kit';

interface Fish { ox: number; oy: number; phase: number; size: number }
interface School { x: number; y: number; dir: number; speed: number; depth: number; fish: Fish[] }
interface Jelly { x: number; y: number; r: number; phase: number; hue: string; glow: number }

export default function abyss(colors: string[]): Effect {
  let w = 0, h = 0;
  let bubbles: Bit[] = [];
  let snow: { x: number; y: number; s: number }[] = [];
  let schools: School[] = [];
  let nextSchool = 3;
  let jellies: Jelly[] = [];
  let angler: { x: number; y: number; dir: number; lunge: number; mouth: number } | null = null;
  let nextAngler = 8;

  const newJelly = (initial: boolean): Jelly => ({ x: rand(0, w), y: initial ? rand(h * 0.2, h) : h + 80, r: rand(16, 30), phase: rand(0, 6), hue: pick(['#7fe6ff', '#b18cff', '#ff9ad5']), glow: 0 });

  const drawFishShape = (ctx: CanvasRenderingContext2D, x: number, y: number, dir: number, size: number, color: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir, 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, size, size * 0.45, 0, 0, Math.PI * 2);
    ctx.moveTo(-size * 0.8, 0);
    ctx.lineTo(-size * 1.5, -size * 0.45);
    ctx.lineTo(-size * 1.5, size * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      snow = Array.from({ length: Math.round((w * h) / 9000) }, () => ({ x: rand(0, w), y: rand(0, h), s: rand(0.3, 1.2) }));
      jellies = Array.from({ length: Math.max(2, Math.round(w / 500)) }, () => newJelly(true));
    },
    click(x, y) {
      for (let i = 0; i < 26; i++) bubbles.push(bit({ x: x + rand(-10, 10), y: y + rand(-10, 10), vx: rand(-1.5, 1.5), vy: rand(-3.5, -0.8), decay: rand(0.006, 0.012), r: rand(2, 8), c: pick(colors) }));
    },
    frame({ ctx, t, mouse: m }) {
      // light rays
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const x = (w * (i + 0.5)) / 5 + Math.sin(t * 0.2 + i) * 60;
        const g = ctx.createLinearGradient(x, 0, x + 120, h * 0.8);
        g.addColorStop(0, 'rgba(120,220,255,0.07)');
        g.addColorStop(1, 'rgba(120,220,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x - 40, 0);
        ctx.lineTo(x + 40, 0);
        ctx.lineTo(x + 220, h);
        ctx.lineTo(x + 60, h);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // marine snow
      ctx.fillStyle = '#cfefff';
      for (const s of snow) {
        s.y += s.s * 0.25;
        s.x += Math.sin(t + s.y * 0.01) * 0.1;
        if (s.y > h) s.y = -2;
        ctx.globalAlpha = 0.25 * s.s;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }

      // ambient bubbles
      if (Math.random() < 0.08) bubbles.push(bit({ x: rand(0, w), y: h + 10, vy: -rand(0.4, 1.2), decay: 0.0015, r: rand(1.5, 5), c: pick(colors) }));
      bubbles = stepBits(bubbles, -0.01, 0.99);
      for (const b of bubbles) {
        b.x += Math.sin(t * 2 + b.r) * 0.3;
        ctx.globalAlpha = Math.min(1, b.life * 1.4) * 0.6;
        ctx.strokeStyle = b.c;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha *= 0.7;
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
        ctx.fill();
      }

      // jellyfish
      for (let i = 0; i < jellies.length; i++) {
        const j = jellies[i];
        const hover = m.active && Math.hypot(m.x - j.x, m.y - j.y) < j.r * 2;
        j.glow += ((hover ? 1 : 0) - j.glow) * 0.08;
        const speed = 1 + j.glow * 1.5;
        j.phase += 0.03 * speed;
        const pulse = Math.max(0, Math.sin(j.phase));
        j.y -= 0.15 + pulse * 0.6;
        j.x += Math.sin(j.phase * 0.3) * 0.2;
        if (j.y < -100) jellies[i] = newJelly(false);
        const bell = j.r * (1 - pulse * 0.15);
        ctx.globalAlpha = 0.25 + j.glow * 0.5;
        ctx.fillStyle = j.hue;
        ctx.shadowColor = j.hue;
        ctx.shadowBlur = 10 + j.glow * 30;
        ctx.beginPath();
        ctx.ellipse(j.x, j.y, bell, bell * 0.7, 0, Math.PI, 0);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = j.hue;
        ctx.lineWidth = 1.2;
        ctx.globalAlpha = 0.25 + j.glow * 0.4;
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath();
          ctx.moveTo(j.x + k * bell * 0.3, j.y);
          for (let s = 1; s <= 6; s++) ctx.lineTo(j.x + k * bell * 0.3 + Math.sin(j.phase * 1.5 + s + k) * 4, j.y + s * j.r * 0.35);
          ctx.stroke();
        }
      }

      // fish schools: dark silhouettes in the distance, drifting slowly across (they ignore the cursor)
      nextSchool -= 1 / 60;
      if (nextSchool <= 0 && schools.length < 2) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        const depth = rand(0.5, 1);
        const n = Math.round(rand(14, 24));
        schools.push({
          x: dir > 0 ? -160 : w + 160, y: rand(h * 0.2, h * 0.75), dir, speed: rand(0.25, 0.45) * depth, depth,
          fish: Array.from({ length: n }, () => ({ ox: rand(-110, 110), oy: rand(-38, 38), phase: rand(0, 6.28), size: rand(2.6, 4) * depth })),
        });
        nextSchool = rand(14, 26);
      }
      for (let i = schools.length - 1; i >= 0; i--) {
        const sc = schools[i];
        sc.x += sc.dir * sc.speed;
        const sway = Math.sin(t * 0.35 + sc.depth * 5) * 18;
        ctx.globalAlpha = 0.28 + sc.depth * 0.2;
        for (const f of sc.fish) {
          // each fish weaves a little within the school
          const fx = sc.x + f.ox + Math.sin(t * 0.6 + f.phase) * 8;
          const fy = sc.y + sway + f.oy + Math.cos(t * 0.8 + f.phase) * 5;
          drawFishShape(ctx, fx, fy, sc.dir, f.size, '#061823');
        }
        if (sc.x < -300 || sc.x > w + 300) schools.splice(i, 1);
      }

      // the anglerfish: small, a simple silhouette with a glowing lure
      nextAngler -= 1 / 60;
      if (!angler && nextAngler <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        angler = { x: dir > 0 ? -60 : w + 60, y: rand(h * 0.45, h * 0.85), dir, lunge: 0, mouth: 0 };
        nextAngler = rand(25, 45);
      }
      if (angler) {
        const a = angler;
        const S = 0.34; // overall size
        const bob = Math.sin(t * 3) * 4;
        const lureX = a.x + a.dir * 70 * S, lureY = a.y + (-48 + bob) * S;
        const near = m.active && Math.hypot(m.x - lureX, m.y - lureY) < 70;
        if (near && a.lunge <= 0) a.lunge = 1;
        if (a.lunge > 0) {
          a.lunge -= 0.03;
          a.mouth = Math.sin(a.lunge * Math.PI);
          a.x += a.dir * (0.6 + a.mouth * 3);
          // the jaws snap shut on the cursor: you got eaten
          const mx = a.x + a.dir * 62 * S, my = a.y + 6 * S;
          if (m.active && a.lunge < 0.4 && Math.hypot(m.x - mx, m.y - my) < 26) badgeEvent('snack');
        } else {
          a.mouth *= 0.9;
          a.x += a.dir * 0.5;
          a.y += Math.sin(t * 0.8) * 0.15;
        }
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.scale(a.dir * S, S);
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = '#071722';
        ctx.beginPath();
        ctx.ellipse(0, 0, 70, 46, 0, 0, Math.PI * 2); // body
        ctx.moveTo(-60, 0);
        ctx.lineTo(-108, -30);
        ctx.lineTo(-108, 30); // tail
        ctx.closePath();
        ctx.fill();
        // mouth: a dark wedge that opens when it snaps
        const open = 4 + a.mouth * 22;
        ctx.fillStyle = '#01050a';
        ctx.beginPath();
        ctx.moveTo(34, 4);
        ctx.lineTo(72, 4 - open * 0.5);
        ctx.lineTo(72, 4 + open);
        ctx.closePath();
        ctx.fill();
        // eye
        ctx.fillStyle = 'rgba(214,246,255,0.8)';
        ctx.beginPath();
        ctx.arc(32, -16, 5, 0, Math.PI * 2);
        ctx.fill();
        // lure stalk
        ctx.strokeStyle = 'rgba(120,200,240,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(20, -40);
        ctx.quadraticCurveTo(50, -80, 70, -48 + bob);
        ctx.stroke();
        ctx.restore();
        const lg = ctx.createRadialGradient(lureX, lureY, 0, lureX, lureY, 22);
        lg.addColorStop(0, 'rgba(200,255,240,0.95)');
        lg.addColorStop(0.2, 'rgba(120,255,220,0.45)');
        lg.addColorStop(1, 'rgba(120,255,220,0)');
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = lg;
        ctx.fillRect(lureX - 22, lureY - 22, 44, 44);
        if (a.x < -120 || a.x > w + 120) angler = null;
      }
      ctx.globalAlpha = 1;
    },
  };
}
