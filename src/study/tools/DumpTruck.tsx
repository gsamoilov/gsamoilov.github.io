// Easter egg: type 67, 80085 or 8008135 in the calculator and a dump truck pulls up and tips a load of 😂 onto the screen.
import { useEffect, useRef } from 'preact/hooks';

export const EGGS = ['67', '80085', '8008135'];

type Ball = { x: number; y: number; vx: number; vy: number; a: number };
const R = 17; // emoji radius, px
const COUNT = 320;
// timeline, seconds
const ARRIVE = 1.6, TILT = 2.5, POUR_END = 6, LOWER = 6.8, LEAVE = 8.6, FADE = 10, END = 11;
const ease = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - (1 - t) ** 3);

export function DumpTruck({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = canvas.current!;
    const g = c.getContext('2d')!;
    const dpr = devicePixelRatio || 1;
    const W = innerWidth, H = innerHeight;
    c.width = W * dpr;
    c.height = H * dpr;
    g.scale(dpr, dpr);
    const k = Math.min(1, W / 900); // the truck shrinks on small screens
    // one 😂 drawn once, then stamped for every ball
    const face = document.createElement('canvas');
    face.width = face.height = Math.ceil(R * 2 * dpr);
    const f = face.getContext('2d')!;
    f.scale(dpr, dpr);
    f.font = `${R * 2 - 2}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
    f.textAlign = 'center';
    f.textBaseline = 'middle';
    f.fillText('😂', R, R + 1);

    const balls: Ball[] = [];
    const stopX = W - 470 * k; // where the truck's back end stops
    let start = 0, raf = 0, last = 0;

    // the truck, facing left, cab on the right; the bed tips up around its back-bottom corner
    const truckX = (t: number) => (t < LEAVE ? stopX + (W + 40 - stopX) * (1 - ease(t / ARRIVE)) : stopX + (t - LEAVE) ** 2 * 400);
    const tilt = (t: number) => 0.85 * (t < LOWER ? ease((t - ARRIVE) / (TILT - ARRIVE)) : 1 - ease((t - LOWER) / 0.8));
    const pivot = (x: number) => ({ px: x, py: H - 62 * k });
    function drawTruck(x: number, a: number) {
      const base = H - 62 * k;
      g.save();
      // chassis and wheels
      g.fillStyle = '#2b2b2b';
      g.fillRect(x - 10 * k, base, 450 * k, 18 * k);
      for (const wx of [40, 110, 370]) {
        g.fillStyle = '#1d1d1d';
        g.beginPath(), g.arc(x + wx * k, H - 30 * k, 30 * k, 0, 7), g.fill();
        g.fillStyle = '#9a9a9a';
        g.beginPath(), g.arc(x + wx * k, H - 30 * k, 12 * k, 0, 7), g.fill();
      }
      // cab
      g.fillStyle = '#2f7d32';
      g.fillRect(x + 320 * k, base - 140 * k, 125 * k, 140 * k);
      g.fillStyle = '#bfe3f2';
      g.fillRect(x + 370 * k, base - 128 * k, 62 * k, 52 * k);
      g.fillStyle = '#245f27';
      g.fillRect(x + 320 * k, base - 20 * k, 125 * k, 8 * k);
      // tipping bed
      const { px, py } = pivot(x);
      g.translate(px, py);
      g.rotate(-a);
      g.fillStyle = '#3c9a3f';
      g.fillRect(0, -120 * k, 310 * k, 120 * k);
      g.fillStyle = '#2f7d32';
      for (let i = 1; i < 7; i++) g.fillRect(i * 44 * k, -120 * k, 6 * k, 120 * k);
      g.fillStyle = '#b9c2b9';
      g.fillRect(0, -126 * k, 310 * k, 8 * k);
      // a few faces peeking over the top while it's loaded
      if (balls.length < COUNT) for (let i = 0; i < 8; i++) g.drawImage(face, (14 + i * 36) * k, -136 * k, R * 2 * k, R * 2 * k);
      g.restore();
    }

    function step(dt: number) {
      for (const b of balls) {
        b.vy += 1800 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.a += (b.vx * dt) / R;
        if (b.y > H - R) (b.y = H - R), (b.vy *= -0.25), (b.vx *= 0.96);
        if (b.x < R) (b.x = R), (b.vx *= -0.4);
        if (b.x > W - R) (b.x = W - R), (b.vx *= -0.4);
      }
      // push overlapping faces apart and trade their speed along the line between them
      // shortcut: every pair each step (about 50k checks at 320 faces), fine here; use a grid for thousands
      for (let i = 0; i < balls.length; i++) {
        const p = balls[i];
        for (let j = i + 1; j < balls.length; j++) {
          const q = balls[j];
          const dx = q.x - p.x, dy = q.y - p.y, d2 = dx * dx + dy * dy;
          if (d2 >= 4 * R * R || d2 === 0) continue;
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (2 * R - d) / 2;
          p.x -= nx * push, p.y -= ny * push, q.x += nx * push, q.y += ny * push;
          const rel = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
          if (rel < 0) {
            const imp = -rel * 0.6;
            p.vx -= imp * nx, p.vy -= imp * ny, q.vx += imp * nx, q.vy += imp * ny;
          }
        }
      }
    }

    const frame = (now: number) => {
      if (!start) start = last = now;
      const t = (now - start) / 1000;
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const x = truckX(t), a = tilt(t);
      // pour from the bed's open back while it's tipped up
      if (t > TILT - 0.3 && t < POUR_END && balls.length < COUNT) {
        const { px, py } = pivot(x);
        const n = Math.min(COUNT - balls.length, Math.ceil((COUNT / (POUR_END - TILT)) * dt));
        for (let i = 0; i < n; i++) {
          const h = Math.random() * 110 * k; // somewhere up the open back
          balls.push({ x: px - R - Math.random() * 6 - h * Math.sin(a), y: py - R - h * Math.cos(a), vx: -60 - Math.random() * 200, vy: -40 + Math.random() * 120, a: Math.random() * 6 });
        }
      }
      for (let s = 0; s < 3; s++) step(dt / 3);
      g.clearRect(0, 0, W, H);
      g.globalAlpha = 1 - Math.max(0, Math.min(1, (t - FADE) / (END - FADE)));
      if (t < LEAVE + 2) drawTruck(x, a);
      for (const b of balls) {
        g.save();
        g.translate(b.x, b.y);
        g.rotate(b.a);
        g.drawImage(face, -R, -R, R * 2, R * 2);
        g.restore();
      }
      if (t < END) raf = requestAnimationFrame(frame);
      else onDone();
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);
  return <canvas ref={canvas} class="dump-truck" aria-hidden="true" />;
}
