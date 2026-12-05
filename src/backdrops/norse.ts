/**
 * Ragnarök: the cold Norse north (ash grey, blood red, frost blue).
 * - layered mountains, a misty sea where the coils of a giant world-serpent slowly heave up and sink
 * - snow and red embers drifting together; the cursor stirs them
 * - runestones at the edges, their runes (Elder Futhark) glowing frost blue
 * - click: a frost axe spins in from the side, bites into the spot with a burst of frost cracks, then flies
 *   back to the thrower's hand
 */
import { bit, pick, rand, stepBits, type Bit, type Effect } from './kit';

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

export default function norse(colors: string[]): Effect {
  const [red, frost] = colors;
  let w = 0, h = 0;
  let land: HTMLCanvasElement | null = null;
  let flakes: { x: number; y: number; vx: number; vy: number; r: number; ember: boolean; seed: number }[] = [];
  let stones: { x: number; w: number; h: number; runes: string[]; seed: number }[] = [];
  let cracks: Bit[] = [];
  let axe: { phase: 'in' | 'stuck' | 'back'; t: number; sx: number; sy: number; tx: number; ty: number; x: number; y: number; rot: number } | null = null;
  let frostMarks: { x: number; y: number; life: number; lines: [number, number][] }[] = [];
  const sea = () => h * 0.62;

  const buildLand = () => {
    land = document.createElement('canvas');
    land.width = w;
    land.height = h;
    const g = land.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, sea());
    sky.addColorStop(0, '#0d1116');
    sky.addColorStop(0.6, '#1c2630');
    sky.addColorStop(1, '#3a4652');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // a cold pale sun behind the clouds
    const sun = g.createRadialGradient(w * 0.7, h * 0.25, 0, w * 0.7, h * 0.25, h * 0.35);
    sun.addColorStop(0, 'rgba(220,235,245,0.28)');
    sun.addColorStop(1, 'rgba(220,235,245,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    // three ranges of jagged mountains, nearer = darker
    [['#3b4651', 0.36, 0.1], ['#2a333c', 0.46, 0.08], ['#1b2229', 0.55, 0.06]].forEach(([c, base, amp], li) => {
      g.fillStyle = c as string;
      g.beginPath();
      g.moveTo(0, h);
      let x = 0;
      while (x <= w + 40) {
        const peak = h * (base as number) - Math.abs(Math.sin(x * 0.011 + li * 2)) * h * (amp as number) - rand(0, h * 0.03);
        g.lineTo(x, peak);
        // snow caps on the far range
        x += rand(30, 70);
      }
      g.lineTo(w, h);
      g.closePath();
      g.fill();
    });
    // the sea: dark, with a band of mist on it
    const sg = g.createLinearGradient(0, sea(), 0, h);
    sg.addColorStop(0, '#1d2a33');
    sg.addColorStop(1, '#0b1014');
    g.fillStyle = sg;
    g.fillRect(0, sea(), w, h - sea());
    const mist = g.createLinearGradient(0, sea() - 30, 0, sea() + 60);
    mist.addColorStop(0, 'rgba(200,215,225,0)');
    mist.addColorStop(0.5, 'rgba(200,215,225,0.16)');
    mist.addColorStop(1, 'rgba(200,215,225,0)');
    g.fillStyle = mist;
    g.fillRect(0, sea() - 30, w, 90);
  };

  /** One arching coil of the serpent: a thick scaled curve rising out of the water. */
  const coil = (ctx: CanvasRenderingContext2D, cx: number, span: number, height: number) => {
    const y0 = sea() + 6;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#16282b';
    ctx.lineWidth = Math.max(14, span * 0.16);
    ctx.beginPath();
    ctx.moveTo(cx - span / 2, y0);
    ctx.quadraticCurveTo(cx, y0 - height * 2, cx + span / 2, y0);
    ctx.stroke();
    // scale ridges along the top
    ctx.strokeStyle = 'rgba(127,211,255,0.18)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const x = (1 - t) * (1 - t) * (cx - span / 2) + 2 * (1 - t) * t * cx + t * t * (cx + span / 2);
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 - height * 2) + t * t * y0;
      if (y > y0 - 4) continue;
      ctx.beginPath();
      ctx.moveTo(x - 6, y - Math.max(7, span * 0.08));
      ctx.lineTo(x, y - Math.max(12, span * 0.12));
      ctx.lineTo(x + 6, y - Math.max(7, span * 0.08));
      ctx.stroke();
    }
    ctx.restore();
  };

  /** A bearded axe, drawn around its centre of spin. */
  const drawAxe = (ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, s: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.fillStyle = '#5a3a24'; // haft
    ctx.fillRect(-3, -6, 6, 52);
    ctx.fillStyle = '#3a2416';
    for (let i = 0; i < 4; i++) ctx.fillRect(-3.5, 26 + i * 5, 7, 2); // leather grip
    // the head: a bearded blade with a frost-blue edge
    const g = ctx.createLinearGradient(-26, -20, 22, 10);
    g.addColorStop(0, '#9aa6b0');
    g.addColorStop(1, '#d9e4ec');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-3, -14);
    ctx.lineTo(18, -22);
    ctx.quadraticCurveTo(26, -6, 20, 14);
    ctx.lineTo(10, 6);
    ctx.lineTo(-3, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = frost;
    ctx.lineWidth = 2.5;
    ctx.shadowColor = frost;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(18, -22);
    ctx.quadraticCurveTo(26, -6, 20, 14);
    ctx.stroke();
    ctx.shadowBlur = 0;
    // a knot pattern on the cheek of the blade
    ctx.strokeStyle = 'rgba(40,60,75,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(8, -6, 4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildLand();
      flakes = Array.from({ length: Math.min(130, Math.round((w * h) / 9000)) }, () => ({
        x: rand(0, w), y: rand(0, h), vx: rand(-0.3, 0.3), vy: rand(0.3, 1.1), r: rand(0.8, 2.4), ember: Math.random() < 0.22, seed: rand(0, 10),
      }));
      const sw = Math.max(34, Math.min(60, w * 0.05));
      stones = [
        { x: w * 0.06, w: sw, h: sw * 2.6, runes: Array.from({ length: 5 }, () => pick([...RUNES])), seed: 1 },
        { x: w * 0.94, w: sw * 0.9, h: sw * 2.1, runes: Array.from({ length: 4 }, () => pick([...RUNES])), seed: 4 },
      ];
    },
    click(x, y) {
      const fromLeft = x > w / 2;
      const sx = fromLeft ? -60 : w + 60, sy = h * 0.75;
      axe = { phase: 'in', t: 0, sx, sy, tx: x, ty: y, x: sx, y: sy, rot: 0 };
    },
    frame({ ctx, t, mouse: m }) {
      if (land) ctx.drawImage(land, 0, 0);
      // the serpent: three coils heaving slowly (out of phase)
      const span = Math.min(w * 0.22, 260);
      [[0.3, 0], [0.52, 1.7], [0.74, 3.4]].forEach(([fx, ph]) => {
        const hgt = Math.max(0, Math.sin(t * 0.25 + ph)) * span * 0.32;
        if (hgt > 2) coil(ctx, w * fx, span * (0.7 + fx * 0.3), hgt);
      });

      // runestones
      for (const st of stones) {
        const top = h - st.h - h * 0.04;
        ctx.fillStyle = '#20262c';
        ctx.beginPath();
        ctx.moveTo(st.x - st.w / 2, h);
        ctx.lineTo(st.x - st.w / 2 + 4, top + st.w * 0.3);
        ctx.quadraticCurveTo(st.x, top - st.w * 0.15, st.x + st.w / 2 - 3, top + st.w * 0.3);
        ctx.lineTo(st.x + st.w / 2, h);
        ctx.closePath();
        ctx.fill();
        const glow = 0.45 + Math.sin(t * 1.5 + st.seed) * 0.3 + (m.active && Math.abs(m.x - st.x) < 120 ? 0.4 : 0);
        ctx.font = `${Math.round(st.w * 0.42)}px "Segoe UI Historic", "Noto Sans Runic", serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = frost;
        ctx.shadowColor = frost;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = Math.min(1, glow);
        st.runes.forEach((r, i) => ctx.fillText(r, st.x, top + st.w * 0.75 + i * st.w * 0.48));
        ctx.shadowBlur = 0;
        ctx.globalAlpha = 1;
        ctx.textAlign = 'left';
      }

      // snow + embers; the cursor stirs them
      for (const f of flakes) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(f.x - m.x, f.y - m.y) / 140) : 0;
        f.vx += m.vx * near * 0.03 + Math.sin(t * 0.8 + f.seed) * 0.01;
        f.vx *= 0.97;
        f.x += f.vx;
        f.y += f.ember ? -f.vy * 0.6 : f.vy;
        if (f.y > h + 5) Object.assign(f, { y: -5, x: rand(0, w) });
        if (f.y < -5) Object.assign(f, { y: h + 5, x: rand(0, w) });
        ctx.globalAlpha = f.ember ? 0.7 + Math.sin(t * 6 + f.seed) * 0.3 : 0.7;
        ctx.fillStyle = f.ember ? red : '#e8eef2';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * (f.ember ? 0.8 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // the axe throw
      if (axe) {
        const a = axe;
        a.t += 1 / 60;
        if (a.phase === 'in') {
          const k = Math.min(1, a.t / 0.45);
          a.x = a.sx + (a.tx - a.sx) * k;
          a.y = a.sy + (a.ty - a.sy) * k - Math.sin(k * Math.PI) * 60;
          a.rot += 0.55;
          if (k >= 1) {
            a.phase = 'stuck';
            a.t = 0;
            a.rot = a.sx < a.tx ? 0.5 : -0.5;
            frostMarks.push({ x: a.tx, y: a.ty, life: 1, lines: Array.from({ length: 9 }, () => [rand(0, Math.PI * 2), rand(20, 60)] as [number, number]) });
            for (let i = 0; i < 24; i++) {
              const an = rand(0, Math.PI * 2), sp = rand(1, 5);
              cracks.push(bit({ x: a.tx, y: a.ty, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp, decay: rand(0.02, 0.04), r: rand(1, 2.5), c: frost }));
            }
          }
        } else if (a.phase === 'stuck') {
          a.x = a.tx + Math.sin(a.t * 60) * Math.max(0, 0.3 - a.t) * 4; // a little shudder as it bites in
          if (a.t > 1.1) [a.phase, a.t] = ['back', 0];
        } else {
          const k = Math.min(1, a.t / 0.5);
          a.x = a.tx + (a.sx - a.tx) * k;
          a.y = a.ty + (a.sy - a.ty) * k - Math.sin(k * Math.PI) * 80;
          a.rot -= 0.55;
          if (k >= 1) axe = null;
        }
        if (axe) {
          if (a.phase !== 'stuck') {
            ctx.strokeStyle = frost; // frost trail
            ctx.globalAlpha = 0.35;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(a.x, a.y, 26, a.rot, a.rot + 1.4);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          drawAxe(ctx, a.x, a.y, a.rot, Math.max(0.9, Math.min(1.4, w / 700)));
        }
      }
      for (let i = frostMarks.length - 1; i >= 0; i--) {
        const fm = frostMarks[i];
        fm.life -= 0.01;
        ctx.globalAlpha = Math.max(0, fm.life) * 0.8;
        ctx.strokeStyle = frost;
        ctx.lineWidth = 1.5;
        for (const [an, len] of fm.lines) {
          ctx.beginPath();
          ctx.moveTo(fm.x, fm.y);
          const mx = fm.x + Math.cos(an) * len * 0.5 + rand(-1, 1), my = fm.y + Math.sin(an) * len * 0.5;
          ctx.lineTo(mx, my);
          ctx.lineTo(fm.x + Math.cos(an + 0.2) * len, fm.y + Math.sin(an + 0.2) * len);
          ctx.stroke();
        }
        if (fm.life <= 0) frostMarks.splice(i, 1);
      }
      cracks = stepBits(cracks, 0.05, 0.96);
      for (const c of cracks) {
        ctx.globalAlpha = c.life;
        ctx.fillStyle = c.c;
        ctx.fillRect(c.x, c.y, c.r * 2, c.r * 2);
      }
      ctx.globalAlpha = 1;
    },
  };
}
