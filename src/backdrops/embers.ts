/**
 * Crimson: rising embers over a fire that's out of sight: its glow along the bottom, dark smoke drifting through.
 * - moving the cursor sheds a trail of sparks that fall and fade
 * - hold the mouse button: embers swirl in and glowing motes gather round the cursor, charging up over five
 *   seconds; release and they scatter (fully charged: fireworks all over the sky, the firestorm badge)
 * - click: an ember firework
 */
import { badgeEvent, bit, drawGlow, drawHaze, haze, layer, put, type Layer, rand, pick, stepBits, type Bit, type Effect } from './kit';

interface Ember { x: number; y: number; vx: number; vy: number; r: number; a: number; seed: number; c: string; z: number /* 1, or a big soft ember close to the eye */ }

export default function embers(colors: string[]): Effect {
  let w = 0, h = 0;
  let list: Ember[] = [];
  let sparks: Bit[] = [];
  let glow: Layer | null = null; // the fire's light from below
  let smoke: HTMLCanvasElement[] = [];
  let wasDown = false;
  let heat = 0; // 0 → 1 over five seconds while the button is held
  let motes: { a: number; r: number; v: number; ring: number; c: string; s: number }[] = []; // the charge
  let rings: { x: number; y: number; r: number; a: number }[] = []; // the blast when it's let go (a ring of dots)
  let queued: { at: number; x: number; y: number }[] = []; // the firestorm's fireworks, staggered
  const CHARGE = 5; // seconds to full
  const spawn = (initial: boolean): Ember => ({
    x: rand(0, w), y: initial ? rand(0, h) : h + 10, vx: 0, vy: -rand(0.3, 0.9), r: rand(0.8, 2.4), a: rand(0.4, 0.95), seed: Math.random() * 100, c: pick(colors), z: Math.random() < 0.1 ? 2.6 : 1,
  });

  const boom = (x: number, y: number) => {
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rand(-0.1, 0.1), s = rand(2, 6.5);
      sparks.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, decay: rand(0.012, 0.025), r: rand(1, 2.4), c: pick(colors) }));
    }
  };

  const glowDot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, a: number) => drawGlow(ctx, x, y, r, c, a);

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      glow = layer(w, h, (g) => {
        for (const [x, r, a] of [[0.5, 0.75, 0.3], [0.12, 0.5, 0.22], [0.9, 0.55, 0.26]]) {
          const R = Math.max(w, h) * r, gr = g.createRadialGradient(0, 0, 0, 0, 0, R);
          gr.addColorStop(0, `rgba(217,58,60,${a})`);
          gr.addColorStop(0.45, `rgba(150,24,52,${a * 0.45})`);
          gr.addColorStop(1, 'rgba(110,16,40,0)');
          g.save();
          g.translate(w * x, h * 1.08);
          g.scale(1, 0.62);
          g.fillStyle = gr;
          g.fillRect(-R, -R, R * 2, R * 2);
          g.restore();
        }
      }, 0.5);
      smoke = [haze(320, 180, 6, '#c22c48', 0.38, 0.86, 5), haze(320, 180, 7, '#0b0406', 0.4, 0.8, 5)];
      list = Array.from({ length: Math.min(110, Math.round((w * h) / 15000)) }, () => spawn(true));
    },
    click(x, y) {
      boom(x, y);
    },
    frame({ ctx, t, dt, mouse: m }) {
      put(ctx, glow);
      drawHaze(ctx, smoke[0], t * 9 - m.nx * 20, h * 0.12, w * 1.3, h * 0.95, 0.38 + Math.sin(t * 0.7) * 0.06);
      drawHaze(ctx, smoke[1], -t * 14 - m.nx * 40, h * 0.3, w * 1.7, h * 0.8, 0.55);
      // cursor spark trail
      const speed = Math.hypot(m.vx, m.vy);
      if (m.active && speed > 2 && Math.random() < Math.min(1, speed / 12)) {
        sparks.push(bit({ x: m.x, y: m.y, vx: rand(-0.6, 0.6) - m.vx * 0.05, vy: rand(-1, 0.2), decay: rand(0.02, 0.04), r: rand(0.8, 1.8), c: pick(colors) }));
      }
      // vortex while held; scatter on release
      const released = wasDown && !m.down;
      wasDown = m.down;
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (m.down && m.active) {
          const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d < 320) {
            const pull = 0.25 * (1 - d / 320);
            p.vx += (dx / d) * pull + (-dy / d) * 0.6 * (1 - d / 320);
            p.vy += (dy / d) * pull + (dx / d) * 0.6 * (1 - d / 320);
          }
        } else if (released) {
          const dx = p.x - m.x, dy = p.y - m.y, d = Math.hypot(dx, dy) || 1;
          if (d < 320) {
            p.vx += (dx / d) * 6 * (1 - d / 320);
            p.vy += (dy / d) * 6 * (1 - d / 320);
          }
        }
        p.vx = p.vx * 0.95 + Math.sin(t * 1.2 + p.seed) * 0.02;
        p.vy = p.vy * 0.96 - 0.03;
        p.x += p.vx * p.z;
        p.y += p.vy * p.z;
        if (p.y < -12 || p.x < -30 || p.x > w + 30) list[i] = spawn(false);
        glowDot(ctx, p.x, p.y, p.r * p.z, p.c, (p.a * (0.6 + Math.sin(t * 9 + p.seed) * 0.4)) / p.z);
      }

      // the charge: glowing motes drift in from all round and settle into three loose orbits that tighten
      // and quicken; the core at the cursor swells, and once full it pulses
      const holding = m.down && m.active;
      if (released) {
        // the motes fly out; fully charged, the sky goes up in fireworks
        for (const o of motes) {
          const x = m.x + Math.cos(o.a) * o.r, y = m.y + Math.sin(o.a) * o.r, s = 2 + heat * 5;
          sparks.push(bit({ x, y, vx: Math.cos(o.a) * s, vy: Math.sin(o.a) * s, decay: rand(0.015, 0.03), r: o.s, c: o.c }));
        }
        motes = [];
        if (heat > 0.25) rings.push({ x: m.x, y: m.y, r: 16, a: heat });
        if (heat >= 1) {
          badgeEvent('firestorm');
          for (let i = 0; i < 12; i++) queued.push({ at: t + 0.1 + i * 0.12 + rand(0, 0.1), x: rand(w * 0.08, w * 0.92), y: rand(h * 0.08, h * 0.6) });
        }
      }
      heat = holding ? Math.min(1, heat + dt / CHARGE) : 0;
      if (holding) {
        if (motes.length < 12 + heat * 42 && Math.random() < 0.5) {
          motes.push({ a: rand(0, Math.PI * 2), r: rand(110, 190), v: rand(0.6, 1.1), ring: Math.floor(rand(0, 3)), c: pick(['#ffd08a', ...colors]), s: rand(0.7, 1.4) });
        }
        const full = heat >= 1, pulse = full ? 0.5 + 0.5 * Math.sin(t * 9) : 0;
        for (const o of motes) {
          const target = (22 + o.ring * 16) * (1 - heat * 0.35);
          o.r += (target - o.r) * dt * 1.8;
          o.a += dt * o.v * (1.2 + heat * 2.4) * (o.ring % 2 ? -1 : 1);
          const x = m.x + Math.cos(o.a) * o.r, y = m.y + Math.sin(o.a) * o.r;
          drawGlow(ctx, x, y, o.s * (1 + pulse * 0.4), o.c, 0.45 + heat * 0.5);
        }
        drawGlow(ctx, m.x, m.y, 2 + heat * 4 + pulse * 2, colors[0], 0.3 + heat * 0.6);
        drawGlow(ctx, m.x, m.y, 0.8 + heat * 1.4, '#ffe6b8', heat);
        if (full) {
          // a crown of evenly spaced dots, slowly turning: ready
          for (let i = 0; i < 12; i++) {
            const a = t * 0.8 + (i / 12) * Math.PI * 2, r = 62 + pulse * 4;
            drawGlow(ctx, m.x + Math.cos(a) * r, m.y + Math.sin(a) * r, 0.9, '#ffd08a', 0.5 + pulse * 0.5);
          }
        }
      }
      if (queued.length) {
        for (const q of queued) if (t >= q.at) boom(q.x, q.y);
        queued = queued.filter((q) => t < q.at);
      }
      for (const g of rings) {
        g.r += dt * 420;
        const a = Math.max(0, g.a * (1 - g.r / 320)), n = 28;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2;
          drawGlow(ctx, g.x + Math.cos(ang) * g.r, g.y + Math.sin(ang) * g.r, 1.1, colors[i % colors.length], a);
        }
      }
      rings = rings.filter((g) => g.r < 320);

      sparks = stepBits(sparks, 0.06, 0.985);
      for (const s of sparks) glowDot(ctx, s.x, s.y, s.r, s.c, s.life);
      ctx.globalAlpha = 1;
    },
  };
}
