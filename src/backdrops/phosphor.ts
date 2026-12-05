/**
 * Lightbulb: a quiet blue world at night (deep blues and glowing cyan phosphor; the only warm light is the save
 * point's bulb).
 * - layered blue hills under a starry sky, a tall dark tower far away with a faint light at the top
 * - glowing phosphor plants along the ground: they pulse, and brighten when the cursor passes
 * - little glowing specks of phosphor float up; near the cursor they drift towards it
 * - click: a wave of light runs through the phosphor, with a burst of square specks
 */
import { rand, type Effect } from './kit';

export default function phosphor(colors: string[]): Effect {
  const [cyan, blue] = colors;
  let w = 0, h = 0;
  let land: HTMLCanvasElement | null = null;
  let stars: { x: number; y: number; s: number }[] = [];
  let plants: { x: number; y: number; hgt: number; seed: number; glow: number }[] = [];
  let specks: { x: number; y: number; vx: number; vy: number; s: number; life: number }[] = [];
  const waves: { x: number; y: number; r: number }[] = [];
  const ground = () => h - Math.max(50, h * 0.12);

  const buildLand = () => {
    land = document.createElement('canvas');
    land.width = w;
    land.height = h;
    const g = land.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040a24');
    sky.addColorStop(0.6, '#0b1d52');
    sky.addColorStop(1, '#13307a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // the tower: tall, thin, far away (a single slim silhouette)
    const tx = w * (w > h ? 0.7 : 0.62), base = ground() - h * 0.08, th = h * 0.55;
    g.fillStyle = '#0a1640';
    g.beginPath();
    g.moveTo(tx - 14, base);
    g.lineTo(tx - 6, base - th);
    g.lineTo(tx + 6, base - th);
    g.lineTo(tx + 14, base);
    g.closePath();
    g.fill();
    g.fillRect(tx - 12, base - th - 10, 24, 10);
    // rolling hills, back to front
    [['#0d1f5c', 0.1, 0.05], ['#0a1849', 0.05, 0.035], ['#07123a', 0, 0.025]].forEach(([c, up, amp], i) => {
      g.fillStyle = c as string;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w + 20; x += 20) g.lineTo(x, ground() - h * (up as number) - Math.sin(x * 0.006 + i * 2) * h * (amp as number) - Math.sin(x * 0.017 + i) * h * 0.01);
      g.lineTo(w, h);
      g.closePath();
      g.fill();
    });
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildLand();
      stars = Array.from({ length: 90 }, () => ({ x: rand(0, w), y: rand(0, h * 0.55), s: rand(0, 6) }));
      plants = Array.from({ length: Math.round(w / 26) }, () => ({ x: rand(0, w), y: ground() + rand(-6, 30), hgt: rand(10, 28), seed: rand(0, 10), glow: 0 }));
      specks = Array.from({ length: 40 }, () => ({ x: rand(0, w), y: rand(h * 0.3, h), vx: 0, vy: -rand(0.15, 0.45), s: rand(1.5, 3), life: 1 }));
    },
    click(x, y) {
      waves.push({ x, y, r: 0 });
      for (let i = 0; i < 16; i++) {
        const a = rand(0, Math.PI * 2), sp = rand(1, 3.5);
        specks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, s: rand(2, 3.5), life: 1 });
      }
    },
    frame({ ctx, t, mouse: m }) {
      if (land) ctx.drawImage(land, 0, 0);
      // stars
      ctx.fillStyle = '#cfe2ff';
      for (const s of stars) {
        ctx.globalAlpha = 0.3 + Math.sin(t * 1.4 + s.s) * 0.25;
        ctx.fillRect(s.x, s.y, 2, 2);
      }
      // the faint light on top of the tower
      const tx = w * (w > h ? 0.7 : 0.62), top = ground() - h * 0.08 - h * 0.55 - 6;
      const tl = ctx.createRadialGradient(tx, top, 0, tx, top, 40);
      tl.addColorStop(0, `rgba(160,220,255,${0.5 + Math.sin(t * 0.8) * 0.15})`);
      tl.addColorStop(1, 'rgba(160,220,255,0)');
      ctx.globalAlpha = 1;
      ctx.fillStyle = tl;
      ctx.fillRect(tx - 40, top - 40, 80, 80);

      // light waves from clicks
      for (const wv of waves) wv.r += 7;
      for (let i = waves.length - 1; i >= 0; i--) if (waves[i].r > Math.max(w, h)) waves.splice(i, 1);

      // phosphor plants: thin stems with glowing round tips
      for (const p of plants) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(m.x - p.x, m.y - p.y) / 120) : 0;
        let hit = 0;
        for (const wv of waves) {
          const d = Math.abs(Math.hypot(p.x - wv.x, p.y - wv.y) - wv.r);
          if (d < 40) hit = Math.max(hit, 1 - d / 40);
        }
        p.glow += (Math.max(near, hit) - p.glow) * 0.1;
        const pulse = 0.45 + Math.sin(t * 1.3 + p.seed) * 0.2 + p.glow * 0.6;
        const sway = Math.sin(t * 0.9 + p.seed) * 2;
        ctx.strokeStyle = blue;
        ctx.globalAlpha = 0.7;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.quadraticCurveTo(p.x + sway, p.y - p.hgt * 0.6, p.x + sway * 1.5, p.y - p.hgt);
        ctx.stroke();
        ctx.globalAlpha = Math.min(1, pulse);
        ctx.fillStyle = cyan;
        ctx.shadowColor = cyan;
        ctx.shadowBlur = 8 + p.glow * 14;
        ctx.beginPath();
        ctx.arc(p.x + sway * 1.5, p.y - p.hgt, 2.4 + p.glow * 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // floating phosphor specks (little squares)
      for (let i = specks.length - 1; i >= 0; i--) {
        const s = specks[i];
        if (m.active) {
          const d = Math.hypot(m.x - s.x, m.y - s.y);
          if (d < 160) {
            s.vx += ((m.x - s.x) / d) * 0.02;
            s.vy += ((m.y - s.y) / d) * 0.02;
          }
        }
        s.vx *= 0.97;
        s.vy = s.vy * 0.97 - 0.006;
        s.x += s.vx + Math.sin(t + s.s * 3) * 0.15;
        s.y += s.vy;
        if (s.y < -10) {
          if (specks.length > 40) {
            specks.splice(i, 1);
            continue;
          }
          Object.assign(s, { y: h + 5, x: rand(0, w), vx: 0, vy: -rand(0.15, 0.45) });
        }
        ctx.globalAlpha = 0.55 + Math.sin(t * 3 + s.s * 5) * 0.3;
        ctx.fillStyle = cyan;
        ctx.fillRect(s.x, s.y, s.s, s.s);
      }
      ctx.globalAlpha = 1;
    },
  };
}
