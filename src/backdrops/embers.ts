/**
 * Crimson: rising embers over a fire that's out of sight: its glow along the bottom, dark smoke drifting through.
 * - moving the cursor sheds a trail of sparks that fall and fade
 * - hold the mouse button: embers swirl in and glowing motes gather round the cursor, charging up over five
 *   seconds; release and they scatter (fully charged: fireworks all over the sky, the firestorm badge)
 * - click: an ember firework: a white-hot flash, streaking sparks that cool from gold to crimson, a crackle after
 */
import { badgeEvent, bit, drawGlow, drawHaze, drawRing, drawStreak, haze, layer, put, type Layer, rand, pick, stepBits, type Bit, type Effect } from './kit';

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
  let shells: { x: number; y: number; ty: number; vy: number }[] = []; // …each a rocket climbing to where it bursts
  let flashes: { x: number; y: number; life: number; size: number }[] = [];
  let gulps: { r: number }[] = []; // rings of light drawn in towards a held cursor
  let nextGulp = 0;
  let air: Layer | null = null; // the glow and both smokes, mixed small and stretched once
  const CHARGE = 5; // seconds to full
  const spawn = (initial: boolean): Ember => ({
    x: rand(0, w), y: initial ? rand(0, h) : h + 10, vx: 0, vy: -rand(0.3, 0.9), r: rand(0.8, 2.4), a: rand(0.4, 0.95), seed: Math.random() * 100, c: pick(colors), z: Math.random() < 0.1 ? 2.6 : 1,
  });

  const boom = (x: number, y: number, size = 1) => {
    flashes.push({ x, y, life: 1, size });
    const c = pick(colors);
    for (let i = 0; i < 40; i++) {
      // two shells of sparks, one inside the other, so it reads as a ball and not a wheel
      const a = (i / 40) * Math.PI * 2 + rand(-0.12, 0.12), s = (i % 3 ? rand(4.6, 7) : rand(1.6, 3.6)) * size;
      sparks.push(bit({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 0.6, decay: rand(0.011, 0.02), r: rand(0.8, 1.5), c: i % 4 ? c : pick(colors), kind: i % 5 ? 1 : 2 }));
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
      }, 0.25);
      air = layer(w, h, () => {}, 0.25);
      smoke = [haze(320, 180, 6, '#c22c48', 0.38, 0.86, 5), haze(320, 180, 7, '#0b0406', 0.4, 0.8, 5)];
      list = Array.from({ length: Math.min(110, Math.round((w * h) / 15000)) }, () => spawn(true));
    },
    click(x, y) {
      boom(x, y);
    },
    frame({ ctx, t, dt, mouse: m, paint }) {
      if (paint && air) {
        const g = air.getContext('2d')!;
        g.clearRect(0, 0, w, h);
        put(g, glow);
        if (heat > 0) (g.globalAlpha = heat * 0.7), put(g, glow), (g.globalAlpha = 1); // the fire below answers the charge
        drawHaze(g, smoke[0], t * 9 - m.nx * 20, h * 0.12, w * 1.3, h * 0.95, 0.38 + Math.sin(t * 0.7) * 0.06);
        drawHaze(g, smoke[1], -t * 14 - m.nx * 40, h * 0.3, w * 1.7, h * 0.8, 0.55);
        put(ctx, air);
      }
      // cursor spark trail
      const speed = Math.hypot(m.vx, m.vy);
      if (m.active && speed > 2 && Math.random() < Math.min(1, speed / 12)) {
        sparks.push(bit({ x: m.x, y: m.y, vx: rand(-0.6, 0.6) - m.vx * 0.05, vy: rand(-1, 0.2), decay: rand(0.02, 0.04), r: rand(0.6, 1.3), c: pick(colors), kind: 1 }));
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
          sparks.push(bit({ x, y, vx: Math.cos(o.a) * s, vy: Math.sin(o.a) * s, decay: rand(0.015, 0.03), r: o.s, c: o.c, kind: 1 }));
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
          const x = m.x + Math.cos(o.a) * o.r, y = m.y + Math.sin(o.a) * o.r, way = o.ring % 2 ? -1 : 1;
          // each mote drags a tail round its orbit, longer the hotter it gets
          for (let q = 1; q < 3; q++) {
            const b = o.a - way * q * (0.07 + heat * 0.09);
            drawStreak(ctx, m.x + Math.cos(b) * o.r, m.y + Math.sin(b) * o.r, -Math.sin(b) * way, Math.cos(b) * way, 5 + heat * 13, o.s * 0.75, o.c, (0.3 + heat * 0.4) / q);
          }
          drawGlow(ctx, x, y, o.s * (1 + pulse * 0.4), o.c, 0.45 + heat * 0.5);
        }
        // rings of light fall into the cursor, faster and faster
        if (t > nextGulp) gulps.push({ r: 150 }), (nextGulp = t + 0.95 - heat * 0.65);
        for (const g of gulps) {
          g.r -= dt * (110 + heat * 240) * (0.4 + g.r / 150);
          drawRing(ctx, m.x, m.y, Math.max(1, g.r), '#ff6a4a', Math.min(1, (150 - g.r) / 60) * (0.12 + heat * 0.3));
        }
        gulps = gulps.filter((g) => g.r > 14);
        drawGlow(ctx, m.x, m.y, 10 + heat * 22 + pulse * 5, colors[0], 0.1 + heat * 0.3);
        drawGlow(ctx, m.x, m.y, 2 + heat * 4 + pulse * 2, colors[0], 0.3 + heat * 0.6);
        drawGlow(ctx, m.x, m.y, 0.8 + heat * 1.4, '#ffe6b8', heat);
        if (full) {
          // a corona of flame tongues, each licking at its own pace: ready
          for (let i = 0; i < 16; i++) {
            const a = t * 0.7 + (i / 16) * Math.PI * 2, r = 60 + pulse * 4, lick = 16 + Math.sin(t * 11 + i * 2.4) * 8;
            const ux = Math.cos(a), uy = Math.sin(a);
            drawStreak(ctx, m.x + ux * (r + lick), m.y + uy * (r + lick), ux, uy, lick + 8, 1.7, i % 2 ? '#ff9a4a' : '#ffd08a', 0.45 + pulse * 0.4);
          }
          drawRing(ctx, m.x, m.y, 58 + pulse * 4, '#ffd08a', 0.35 + pulse * 0.35);
        }
      } else if (gulps.length) gulps = [];
      if (queued.length) {
        for (const q of queued) if (t >= q.at) shells.push({ x: q.x, y: h + 10, ty: q.y, vy: -(h - q.y) / 26 });
        queued = queued.filter((q) => t < q.at);
      }
      for (const s of shells) {
        s.y += s.vy;
        s.x += Math.sin(s.y * 0.05) * 0.5;
        drawStreak(ctx, s.x, s.y, 0, -1, 70, 1.6, '#ffb06a', 0.8);
        drawGlow(ctx, s.x, s.y, 1.6, '#ffe6b8');
        if (s.y <= s.ty) boom(s.x, s.y, 1.15);
      }
      shells = shells.filter((s) => s.y > s.ty);
      for (const g of rings) {
        g.r += dt * 420;
        drawRing(ctx, g.x, g.y, g.r, '#ff7a4a', g.a * (1 - g.r / 320) * 0.5);
        const a = Math.max(0, g.a * (1 - g.r / 320)), n = 28;
        for (let i = 0; i < n; i++) {
          const ang = (i / n) * Math.PI * 2;
          drawGlow(ctx, g.x + Math.cos(ang) * g.r, g.y + Math.sin(ang) * g.r, 1.1, colors[i % colors.length], a);
        }
      }
      rings = rings.filter((g) => g.r < 320);

      sparks = stepBits(sparks, 0.06, 0.985);
      for (const f of flashes) {
        f.life -= dt * 2.6;
        const l = Math.max(0, f.life), q = 1 - l;
        drawGlow(ctx, f.x, f.y, (9 + q * 16) * f.size, colors[0], l * 0.55);
        drawGlow(ctx, f.x, f.y, 7 * l * f.size, '#fff0cc', l);
        // a hot glint, wide and flat, like light caught in a lens
        drawStreak(ctx, f.x + 90 * l * f.size, f.y, 1, 0, 180 * l * f.size, 1.6, '#ffe6b8', l * 0.8);
      }
      flashes = flashes.filter((f) => f.life > 0);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i], v = Math.hypot(s.vx, s.vy);
        // gold while they're fresh, then their own colour, guttering at the end
        const c = s.kind && s.life > 0.66 ? '#ffd890' : s.c, a = s.life < 0.3 ? s.life * 3.3 * (0.6 + Math.random() * 0.4) : 1;
        if (s.kind && v > 0.5) drawStreak(ctx, s.x, s.y, s.vx, s.vy, 8 + v * 11, s.r * 1.5, c, a);
        glowDot(ctx, s.x, s.y, s.r * (s.kind && v > 1 ? 0.5 : 0.8), c, a);
        // some crackle: a pinch of tiny sparks as they die
        if (s.kind === 2 && s.life < 0.25) {
          s.kind = 1;
          for (let q = 0; q < 4; q++) sparks.push(bit({ x: s.x, y: s.y, vx: rand(-1.6, 1.6), vy: rand(-1.6, 1.2), decay: rand(0.05, 0.08), r: 0.6, c: '#ffe2a8' }));
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
