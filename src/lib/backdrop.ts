/**
 * Animated site background on a 2D canvas, one effect per theme, all reacting to the pointer.
 * Cheap on purpose: ~60-130 particles, capped pixel ratio, paused when the tab is hidden,
 * a single still frame for prefers-reduced-motion.
 */
import type { BackdropKind } from './theme';

interface P {
  x: number; y: number; vx: number; vy: number; r: number; a: number; seed: number; c: string; z: number;
}
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
const GLYPHS = 'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/*+=';

export function startBackdrop(canvas: HTMLCanvasElement, kind: BackdropKind, colors: string[]): () => void {
  const ctx = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let w = 0, h = 0, dpr = 1;
  const mouse = { x: -9999, y: -9999, active: false, nx: 0, ny: 0 };
  let parts: P[] = [];
  let cols: { y: number; speed: number; chars: string[] }[] = [];
  const colW = 18;
  let shooting: { x: number; y: number; vx: number; vy: number; life: number } | null = null;

  const count = () => Math.min(kind === 'stars' ? 170 : 120, Math.round((w * h) / (kind === 'stars' ? 9000 : 14000)));

  const spawn = (initial: boolean): P => {
    const base: P = { x: rand(0, w), y: rand(0, h), vx: 0, vy: 0, r: 1, a: 1, seed: Math.random() * 1000, c: pick(colors), z: Math.random() };
    switch (kind) {
      case 'embers':
        return { ...base, y: initial ? rand(0, h) : h + 10, vy: -rand(0.25, 0.9), r: rand(0.8, 2.4), a: rand(0.35, 0.9) };
      case 'bubbles':
        return { ...base, y: initial ? rand(0, h) : h + 20, vy: -rand(0.2, 0.7), r: rand(2, 7), a: rand(0.15, 0.45) };
      case 'fireflies':
        return { ...base, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), r: rand(1.2, 2.6), a: 0 };
      case 'snow':
        return { ...base, y: initial ? rand(0, h) : -10, vy: rand(0.35, 1.2), vx: rand(-0.2, 0.2), r: rand(0.8, 2.8), a: rand(0.4, 0.95) };
      case 'stars':
      default:
        return { ...base, r: rand(0.3, 1.6) * (0.5 + base.z), a: rand(0.3, 1) };
    }
  };

  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (kind === 'rain') {
      cols = Array.from({ length: Math.ceil(w / colW) }, () => ({ y: rand(-h, h), speed: rand(1.5, 4), chars: Array.from({ length: 24 }, () => pick([...GLYPHS])) }));
    } else {
      parts = Array.from({ length: count() }, () => spawn(true));
    }
  };

  const onMove = (e: PointerEvent) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
    mouse.nx = e.clientX / w - 0.5;
    mouse.ny = e.clientY / h - 0.5;
  };
  const onLeave = () => {
    mouse.active = false;
    mouse.x = mouse.y = -9999;
  };

  const push = (p: P, radius: number, strength: number) => {
    const dx = p.x - mouse.x, dy = p.y - mouse.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < radius * radius && d2 > 1) {
      const d = Math.sqrt(d2), f = (1 - d / radius) * strength;
      p.vx += (dx / d) * f;
      p.vy += (dy / d) * f;
    }
  };

  let t = 0;
  const frame = () => {
    t += 1;
    ctx.clearRect(0, 0, w, h);

    // soft glow that follows the cursor
    if (mouse.active && kind !== 'rain') {
      const g = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 220);
      g.addColorStop(0, colors[colors.length - 1] + '22');
      g.addColorStop(1, colors[colors.length - 1] + '00');
      ctx.fillStyle = g;
      ctx.fillRect(mouse.x - 220, mouse.y - 220, 440, 440);
    }

    if (kind === 'rain') {
      ctx.font = `14px ui-monospace, Menlo, monospace`;
      cols.forEach((c, i) => {
        const x = i * colW + 4;
        const near = mouse.active ? Math.max(0, 1 - Math.abs(x - mouse.x) / 140) : 0;
        c.y += c.speed * (1 + near * 1.5);
        if (c.y - c.chars.length * 18 > h) {
          c.y = rand(-200, 0);
          c.speed = rand(1.5, 4);
        }
        if (Math.random() < 0.02) c.chars[Math.floor(Math.random() * c.chars.length)] = pick([...GLYPHS]);
        c.chars.forEach((ch, j) => {
          const y = c.y - j * 18;
          if (y < -18 || y > h + 18) return;
          const fade = 1 - j / c.chars.length;
          ctx.fillStyle = j === 0 ? '#d6ffe4' : colors[0];
          ctx.globalAlpha = (j === 0 ? 0.9 : fade * 0.32) * (0.5 + near * 0.9);
          ctx.fillText(ch, x, y);
        });
      });
      ctx.globalAlpha = 1;
      return;
    }

    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      switch (kind) {
        case 'embers': {
          push(p, 130, 0.35);
          p.vx += Math.sin((t + p.seed) * 0.02) * 0.01;
          p.vx *= 0.96;
          p.vy = p.vy * 0.97 - 0.02;
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10 || p.x < -20 || p.x > w + 20) parts[i] = spawn(false);
          const flick = 0.6 + Math.sin((t + p.seed) * 0.15) * 0.4;
          ctx.globalAlpha = p.a * flick;
          ctx.fillStyle = p.c;
          ctx.shadowColor = p.c;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          break;
        }
        case 'bubbles': {
          push(p, 110, 0.5);
          p.vx = p.vx * 0.94 + Math.sin((t + p.seed) * 0.03) * 0.03;
          p.vy = p.vy * 0.98 - 0.01;
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -20) parts[i] = spawn(false);
          ctx.globalAlpha = p.a;
          ctx.strokeStyle = p.c;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = p.a * 0.6;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(p.x - p.r * 0.35, p.y - p.r * 0.35, p.r * 0.22, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'fireflies': {
          // drift, and gather gently around the cursor
          if (mouse.active) {
            const dx = mouse.x - p.x, dy = mouse.y - p.y, d = Math.hypot(dx, dy);
            if (d < 260 && d > 30) {
              p.vx += (dx / d) * 0.012;
              p.vy += (dy / d) * 0.012;
            }
          }
          p.vx += Math.sin((t + p.seed) * 0.013) * 0.01;
          p.vy += Math.cos((t + p.seed * 1.3) * 0.011) * 0.01;
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x = (p.x + p.vx + w) % w;
          p.y = (p.y + p.vy + h) % h;
          const blink = Math.max(0, Math.sin((t + p.seed) * 0.03));
          ctx.globalAlpha = blink * 0.9;
          ctx.fillStyle = p.c;
          ctx.shadowColor = p.c;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
          break;
        }
        case 'snow': {
          push(p, 120, 0.4);
          p.vx = p.vx * 0.96 + Math.sin((t + p.seed) * 0.01) * 0.02;
          p.vy = p.vy * 0.98 + 0.02 * (0.5 + p.r / 3);
          p.x += p.vx;
          p.y += p.vy;
          if (p.y > h + 10 || p.x < -20 || p.x > w + 20) parts[i] = spawn(false);
          ctx.globalAlpha = p.a;
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'stars': {
          // parallax: nearer stars (z) move more with the cursor
          const ox = -mouse.nx * 40 * p.z, oy = -mouse.ny * 30 * p.z;
          p.x += 0.02 + p.z * 0.05; // slow drift
          if (p.x > w + 5) p.x = -5;
          const tw = 0.55 + Math.sin((t + p.seed) * (0.02 + p.z * 0.03)) * 0.45;
          ctx.globalAlpha = p.a * tw;
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x + ox, p.y + oy, p.r, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }
    }
    ctx.globalAlpha = 1;

    if (kind === 'stars') {
      if (!shooting && Math.random() < 0.004) shooting = { x: rand(0, w * 0.7), y: rand(0, h * 0.4), vx: rand(7, 11), vy: rand(2, 4), life: 1 };
      if (shooting) {
        const s = shooting;
        ctx.strokeStyle = colors[1];
        ctx.globalAlpha = s.life;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.lineTo(s.x - s.vx * 8, s.y - s.vy * 8);
        ctx.stroke();
        s.x += s.vx;
        s.y += s.vy;
        s.life -= 0.02;
        if (s.life <= 0) shooting = null;
        ctx.globalAlpha = 1;
      }
    }
  };

  resize();
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (!document.hidden) frame();
  };
  if (reduced) frame();
  else loop();
  addEventListener('resize', resize);
  addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerleave', onLeave);
    ctx.clearRect(0, 0, w, h);
  };
}
