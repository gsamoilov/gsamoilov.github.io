/**
 * Abyss: the deep sea.
 * - light rays from above, drifting bubbles and marine snow
 * - a school of little fish that follows the cursor at a polite distance
 * - jellyfish drifting up; hover one and it lights up and pulses faster
 * - an anglerfish swims by now and then; bring the cursor near its lure and it lunges for it
 * - click: a burst of bubbles
 */
import { bit, rand, pick, stepBits, type Bit, type Effect } from './kit';

interface Fish { x: number; y: number; vx: number; vy: number }
interface Jelly { x: number; y: number; r: number; phase: number; hue: string; glow: number }

export default function abyss(colors: string[]): Effect {
  let w = 0, h = 0;
  let bubbles: Bit[] = [];
  let snow: { x: number; y: number; s: number }[] = [];
  let school: Fish[] = [];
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
      school = Array.from({ length: 14 }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(-1, 1), vy: rand(-1, 1) }));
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

      // the school follows the cursor (or wanders when there's no cursor)
      const tx = m.active ? m.x : w / 2 + Math.cos(t * 0.2) * w * 0.3;
      const ty = m.active ? m.y : h / 2 + Math.sin(t * 0.3) * h * 0.25;
      for (const f of school) {
        const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1;
        const want = d > 90 ? 0.05 : -0.05; // keep a polite distance
        f.vx += (dx / d) * want + rand(-0.08, 0.08);
        f.vy += (dy / d) * want + rand(-0.08, 0.08);
        const sp = Math.hypot(f.vx, f.vy);
        if (sp > 3) {
          f.vx *= 3 / sp;
          f.vy *= 3 / sp;
        }
        f.x += f.vx;
        f.y += f.vy;
        ctx.globalAlpha = 0.55;
        drawFishShape(ctx, f.x, f.y, f.vx >= 0 ? 1 : -1, 5, colors[0]);
      }

      // the anglerfish
      nextAngler -= 1 / 60;
      if (!angler && nextAngler <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        angler = { x: dir > 0 ? -120 : w + 120, y: rand(h * 0.4, h * 0.85), dir, lunge: 0, mouth: 0 };
        nextAngler = rand(20, 40);
      }
      if (angler) {
        const a = angler;
        const lureX = a.x + a.dir * 70, lureY = a.y - 48 + Math.sin(t * 3) * 4;
        const near = m.active && Math.hypot(m.x - lureX, m.y - lureY) < 140;
        if (near && a.lunge <= 0) a.lunge = 1;
        if (a.lunge > 0) {
          a.lunge -= 0.02;
          a.mouth = Math.sin(a.lunge * Math.PI);
          a.x += a.dir * (1 + a.mouth * 7);
          if (m.active) a.y += (m.y - a.y) * 0.04;
        } else {
          a.mouth *= 0.9;
          a.x += a.dir * 0.8;
          a.y += Math.sin(t * 0.8) * 0.3;
        }
        ctx.save();
        ctx.translate(a.x, a.y);
        ctx.scale(a.dir, 1);
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = '#0a1a26';
        ctx.strokeStyle = 'rgba(120,200,240,0.35)';
        ctx.lineWidth = 1.5;
        // body
        ctx.beginPath();
        ctx.ellipse(0, 0, 70, 46, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // tail
        ctx.beginPath();
        ctx.moveTo(-60, 0);
        ctx.lineTo(-110, -30);
        ctx.lineTo(-100, 0);
        ctx.lineTo(-110, 30);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // jaw (opens on lunge) with teeth
        const open = 6 + a.mouth * 26;
        ctx.fillStyle = '#02070c';
        ctx.beginPath();
        ctx.moveTo(30, -8);
        ctx.lineTo(74, -8 - open * 0.4);
        ctx.lineTo(74, 8 + open);
        ctx.lineTo(30, 10);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#e8f4ff';
        for (let k = 0; k < 5; k++) {
          const tx2 = 38 + k * 8;
          ctx.beginPath();
          ctx.moveTo(tx2, -6 - open * 0.25 * (k / 5));
          ctx.lineTo(tx2 + 3, 2);
          ctx.lineTo(tx2 + 6, -6 - open * 0.25 * (k / 5));
          ctx.fill();
        }
        // eye
        ctx.fillStyle = '#d6f6ff';
        ctx.beginPath();
        ctx.arc(30, -18, 5, 0, Math.PI * 2);
        ctx.fill();
        // lure stalk + light
        ctx.strokeStyle = 'rgba(120,200,240,0.6)';
        ctx.beginPath();
        ctx.moveTo(20, -40);
        ctx.quadraticCurveTo(50, -80, 70, -48 + Math.sin(t * 3) * 4);
        ctx.stroke();
        ctx.restore();
        const lg = ctx.createRadialGradient(lureX, lureY, 0, lureX, lureY, 50);
        lg.addColorStop(0, 'rgba(200,255,240,0.9)');
        lg.addColorStop(0.15, 'rgba(120,255,220,0.5)');
        lg.addColorStop(1, 'rgba(120,255,220,0)');
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = lg;
        ctx.fillRect(lureX - 50, lureY - 50, 100, 100);
        if (a.x < -200 || a.x > w + 200) angler = null;
      }
      ctx.globalAlpha = 1;
    },
  };
}
