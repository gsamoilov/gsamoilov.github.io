/**
 * Western: golden fields at sundown.
 * - a low orange sun, layered mesas, a windmill pump turning slowly, cactus silhouettes, a hawk circling
 * - a wheat field that waves in the wind and parts around the cursor
 * - a fence with bottles on the posts; tumbleweeds roll through now and then
 * - click: a gunshot: a tracer from the six-shooter, a starburst flash with a brief warm light, a kick of the
 *   screen and the gun, a curl of smoke, then a bullet hole with sparks (sky) or a spray of dirt (field). Hit a bottle and it shatters; hit a tumbleweed and it
 *   bursts. A six-shooter in the corner turns one chamber per shot; after six it swings out and reloads.
 *   Six bottles with one cylinder earns the Sharpshooter badge.
 */
import { badgeEvent, bit, clamp, drawGlow, pick, rand, stepBits, type Bit, type Effect } from './kit';

export default function western(colors: string[]): Effect {
  const [gold, orange, rust] = colors;
  let w = 0, h = 0, k = 1;
  let back: HTMLCanvasElement | null = null;
  let horizon = 0;
  let wheat: { x: number; y: number; hgt: number; seed: number; bend: number; c: string }[] = [];
  let posts: { x: number; y: number; bottle: { c: string; up: boolean; respawn: number } }[] = [];
  let cacti: { x: number; y: number; s: number }[] = [];
  let motes: { x: number; y: number; s: number }[] = [];
  let bits: Bit[] = [];
  let holes: { x: number; y: number; life: number; r: number; cracks: number[] }[] = [];
  let flashes: { x: number; y: number; life: number; rays: number[]; rot: number }[] = [];
  let tracers: { x0: number; y0: number; x1: number; y1: number; life: number }[] = [];
  let puffs: { x: number; y: number; vx: number; vy: number; r: number; life: number }[] = [];
  let light = 0; // the shot lighting up the scene for an instant
  let kick = 0; // the gun jumping back
  let weed: { x: number; y: number; vx: number; vy: number; r: number; rot: number } | null = null;
  let nextWeed = rand(4, 9);
  let shake = 0;
  // the six-shooter
  const gun = { loaded: 6, turn: 0, turnTo: 0, reload: -1, hitsThisCylinder: 0, clickT: 0 };

  const field = () => horizon + (h - horizon) * 0.18;

  function paintBack() {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const c = back.getContext('2d')!;
    // sky: dusky brown-violet up top, burning orange at the horizon
    const sky = c.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#1d0e12');
    sky.addColorStop(0.45, '#5a2418');
    sky.addColorStop(0.8, '#c8561e');
    sky.addColorStop(1, '#f2a03c');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, horizon + 2);
    // the sun, half sunk, with a wide glow
    const sx = w * 0.62, sr = Math.min(w, h) * 0.12;
    const g = c.createRadialGradient(sx, horizon, sr * 0.6, sx, horizon, sr * 5);
    g.addColorStop(0, 'rgba(255,200,110,.55)');
    g.addColorStop(1, 'rgba(255,140,40,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, horizon);
    c.fillStyle = '#ffd88a';
    c.beginPath();
    c.arc(sx, horizon, sr, Math.PI, 0);
    c.fill();
    // thin clouds across the sun
    c.fillStyle = 'rgba(120,40,30,.45)';
    for (const [y, x0, len] of [[horizon - sr * 0.55, sx - sr * 1.6, sr * 2.4], [horizon - sr * 0.25, sx - sr * 0.4, sr * 2.2], [horizon * 0.35, w * 0.1, w * 0.3]]) {
      c.beginPath();
      c.ellipse(x0 + len / 2, y, len / 2, 3 * k, 0, 0, Math.PI * 2);
      c.fill();
    }
    // mesas: a far, hazy layer and a nearer, darker one
    const mesa = (y0: number, col: string, blocks: [number, number, number][]) => {
      c.fillStyle = col;
      c.beginPath();
      c.moveTo(0, horizon + 1);
      for (const [x, wd, ht] of blocks) {
        const top = y0 - ht;
        c.lineTo(x * w, horizon + 1);
        c.lineTo(x * w + wd * w * 0.12, top);
        c.lineTo(x * w + wd * w * 0.88, top);
        c.lineTo(x * w + wd * w, horizon + 1);
      }
      c.lineTo(w, horizon + 1);
      c.closePath();
      c.fill();
    };
    mesa(horizon, '#9a4a2a', [[0.02, 0.16, 70 * k], [0.24, 0.08, 110 * k], [0.78, 0.2, 60 * k]]);
    mesa(horizon, '#5e2716', [[0.08, 0.1, 40 * k], [0.4, 0.05, 150 * k], [0.47, 0.03, 95 * k], [0.86, 0.12, 85 * k]]);
    // the field: golden, darker toward the viewer
    const f = c.createLinearGradient(0, horizon, 0, h);
    f.addColorStop(0, '#d99a3a');
    f.addColorStop(0.35, '#b8742a');
    f.addColorStop(1, '#4a250f');
    c.fillStyle = f;
    c.fillRect(0, horizon, w, h - horizon);
    // a dirt road winding off to the horizon
    c.fillStyle = 'rgba(90,45,20,.55)';
    c.beginPath();
    c.moveTo(w * 0.62, horizon);
    c.quadraticCurveTo(w * 0.55, horizon + (h - horizon) * 0.4, w * 0.3, h);
    c.lineTo(w * 0.52, h);
    c.quadraticCurveTo(w * 0.6, horizon + (h - horizon) * 0.4, w * 0.635, horizon);
    c.fill();
    // far wheat texture
    c.strokeStyle = 'rgba(255,210,120,.18)';
    c.lineWidth = 1;
    for (let i = 0; i < w * 0.6; i++) {
      const x = rand(0, w), y = rand(horizon + 4, field() + 10), l = rand(3, 7) * k;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 1, y - l);
      c.stroke();
    }
  }

  const drawCactus = (c: CanvasRenderingContext2D, x: number, y: number, s: number) => {
    c.fillStyle = '#2a140a';
    const arm = (dx: number, up: number) => {
      c.beginPath();
      c.roundRect(x + dx * s, y - up * s, 6 * s, up * s * 0.55, 3 * s);
      c.fill();
      c.beginPath();
      c.roundRect(x + Math.min(0, dx) * s + (dx < 0 ? 0 : 4 * s), y - up * s * 0.5, Math.abs(dx) * s, 6 * s, 3 * s);
      c.fill();
    };
    c.beginPath();
    c.roundRect(x - 4 * s, y - 46 * s, 8 * s, 46 * s, 4 * s);
    c.fill();
    arm(-14, 34);
    arm(10, 28);
  };

  const drawWindmill = (c: CanvasRenderingContext2D, x: number, base: number, s: number, t: number) => {
    const top = base - 120 * s;
    c.strokeStyle = '#2a140a';
    c.lineWidth = 2.2 * s;
    c.beginPath();
    c.moveTo(x - 16 * s, base);
    c.lineTo(x - 3 * s, top);
    c.moveTo(x + 16 * s, base);
    c.lineTo(x + 3 * s, top);
    for (let i = 1; i < 5; i++) {
      const y = base - (i * 120 * s) / 5, half = 16 * s - (13 * s * i) / 5;
      c.moveTo(x - half, y);
      c.lineTo(x + half, y);
    }
    c.stroke();
    // tail vane
    c.fillStyle = '#2a140a';
    c.beginPath();
    c.moveTo(x, top);
    c.lineTo(x + 34 * s, top - 4 * s);
    c.lineTo(x + 34 * s, top + 8 * s);
    c.closePath();
    c.fill();
    // turning blades
    const n = 14;
    for (let i = 0; i < n; i++) {
      const a = t * 0.9 + (i / n) * Math.PI * 2;
      c.save();
      c.translate(x - 2 * s, top);
      c.rotate(a);
      c.beginPath();
      c.moveTo(3 * s, -1.5 * s);
      c.lineTo(26 * s, -4 * s);
      c.lineTo(26 * s, 4 * s);
      c.lineTo(3 * s, 1.5 * s);
      c.closePath();
      c.fill();
      c.restore();
    }
  };

  const drawBottle = (c: CanvasRenderingContext2D, x: number, y: number, col: string, s: number) => {
    c.save();
    c.translate(x, y);
    c.fillStyle = col;
    c.globalAlpha = 0.85;
    c.beginPath();
    c.roundRect(-5 * s, -20 * s, 10 * s, 20 * s, 2.5 * s);
    c.fill();
    c.fillRect(-2 * s, -28 * s, 4 * s, 9 * s);
    c.globalAlpha = 0.5;
    c.fillStyle = '#fff';
    c.fillRect(-3.5 * s, -17 * s, 1.6 * s, 13 * s);
    c.restore();
  };

  const drawWeed = (c: CanvasRenderingContext2D, x: number, y: number, r: number, rot: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.strokeStyle = '#8a5a2e';
    c.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      c.beginPath();
      c.ellipse(0, 0, r, r * 0.45, a, 0, Math.PI * 2);
      c.stroke();
    }
    c.restore();
  };

  const drawGun = (c: CanvasRenderingContext2D, t: number) => {
    // the revolver's cylinder seen end-on, bottom-right
    const R = 30 * clamp(k, 0.8, 1.2);
    let cx = w - R - 28, cy = h - R - 28;
    let spin = 0;
    let swing = 0;
    if (gun.reload >= 0) {
      const p = gun.reload;
      swing = p < 0.15 ? p / 0.15 : p > 0.85 ? (1 - p) / 0.15 : 1;
      spin = p * Math.PI * 4;
    }
    cx -= swing * 26 - kick * 6;
    cy -= swing * 8 + kick * 10;
    c.save();
    c.translate(cx, cy);
    c.rotate(gun.turn + spin - kick * 0.25);
    c.fillStyle = '#3a3a3e';
    c.strokeStyle = '#8f8a80';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.fill();
    c.stroke();
    // flutes between the chambers
    c.fillStyle = '#26262a';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      c.beginPath();
      c.ellipse(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92, R * 0.16, R * 0.08, a, 0, Math.PI * 2);
      c.fill();
    }
    // chambers: a brass round in each loaded one (the top one fires next)
    const loadedNow = gun.reload >= 0 ? Math.min(6, Math.floor(clamp((gun.reload - 0.2) / 0.6, 0, 1) * 6.999)) : gun.loaded;
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
      const x = Math.cos(a) * R * 0.55, y = Math.sin(a) * R * 0.55;
      c.fillStyle = '#111';
      c.beginPath();
      c.arc(x, y, R * 0.2, 0, Math.PI * 2);
      c.fill();
      if (i < loadedNow) {
        c.fillStyle = '#d9a441';
        c.beginPath();
        c.arc(x, y, R * 0.16, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#f6d27a';
        c.beginPath();
        c.arc(x - R * 0.04, y - R * 0.04, R * 0.06, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.fillStyle = '#8f8a80';
    c.beginPath();
    c.arc(0, 0, R * 0.12, 0, Math.PI * 2);
    c.fill();
    c.restore();
    c.font = `600 ${Math.round(11 * clamp(k, 0.9, 1.2))}px ui-monospace, Menlo, monospace`;
    c.textAlign = 'right';
    c.fillStyle = 'rgba(255,230,190,.75)';
    const label = gun.reload >= 0 ? 'reloading…' : gun.clickT > t ? '*click*' : `${gun.loaded}/6`;
    c.fillText(label, w - 22, h - R * 2 - 38);
  };

  const shatter = (x: number, y: number, col: string) => {
    for (let i = 0; i < 22; i++) {
      bits.push(bit({ x, y, vx: rand(-4, 4), vy: rand(-6, -1), decay: rand(0.012, 0.025), r: rand(1.5, 3.5), c: Math.random() < 0.3 ? '#fff' : col, vr: rand(-0.3, 0.3), kind: 1 }));
    }
  };

  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      k = clamp(h / 800, 0.7, 1.4);
      horizon = h * 0.6;
      paintBack();
      const fy = field();
      wheat = Array.from({ length: Math.round(w / 5) }, () => {
        const y = rand(h - 40 * k, h + 6);
        return { x: rand(-10, w + 10), y, hgt: rand(28, 70) * k, seed: rand(0, 10), bend: 0, c: pick(['#e8b04a', '#d99a3a', '#f2c66a', '#c8862e']) };
      }).sort((a, b) => a.y - b.y);
      // fence posts with bottles, along the field on the left
      const n = w < 600 ? 4 : 6;
      const x0 = w < 600 ? w * 0.06 : w * 0.05, gap = Math.min(70, (w * 0.42) / n) * clamp(k, 0.8, 1.2);
      posts = Array.from({ length: n }, (_, i) => ({ x: x0 + i * gap, y: fy + 30 * k + i * 2 * k, bottle: { c: pick(['#3f8f5a', '#8a5a24', '#9cc6c0', '#5a7a3a']), up: true, respawn: 0 } }));
      cacti = [{ x: w * 0.9, y: fy + 20 * k, s: 1.1 * k }, { x: w * 0.78, y: horizon + 14 * k, s: 0.55 * k }, { x: w * 0.34, y: horizon + 10 * k, s: 0.45 * k }];
      motes = Array.from({ length: 40 }, () => ({ x: rand(0, w), y: rand(horizon * 0.5, h), s: rand(0, 10) }));
    },
    click(x, y, f) {
      if (gun.reload >= 0) return;
      if (gun.loaded <= 0) {
        gun.clickT = f.t + 0.4;
        return;
      }
      gun.loaded--;
      gun.turnTo += Math.PI / 3;
      shake = 1;
      kick = 1;
      light = 1;
      flashes.push({ x, y, life: 1, rays: Array.from({ length: 8 }, () => rand(0.55, 1)), rot: rand(0, Math.PI) });
      // the bullet's path, from the six-shooter in the corner
      const R = 30 * clamp(k, 0.8, 1.2);
      tracers.push({ x0: w - R - 28, y0: h - R * 2 - 30, x1: x, y1: y, life: 1 });
      // a curl of gun smoke where it lands
      for (let i = 0; i < 6; i++) puffs.push({ x: x + rand(-5, 5), y: y + rand(-5, 5), vx: rand(-0.3, 0.3), vy: rand(-0.6, -0.2), r: rand(6, 11), life: 1 });
      let hit = false;
      // bottles
      for (const p of posts) {
        const s = k;
        if (p.bottle.up && Math.abs(x - p.x) < 10 * s && y > p.y - 34 * s && y < p.y + 2) {
          p.bottle.up = false;
          p.bottle.respawn = 4;
          shatter(p.x, p.y - 12 * s, p.bottle.c);
          hit = true;
          gun.hitsThisCylinder++;
          break;
        }
      }
      // tumbleweed
      if (!hit && weed && Math.hypot(x - weed.x, y - weed.y) < weed.r * 1.3) {
        for (let i = 0; i < 30; i++) bits.push(bit({ x: weed.x, y: weed.y, vx: rand(-4, 4), vy: rand(-4, 1), decay: rand(0.01, 0.02), r: rand(4, 10), c: '#8a5a2e', vr: rand(-0.2, 0.2), kind: 2 }));
        weed = null;
        nextWeed = rand(3, 7);
        hit = true;
      }
      if (!hit) {
        if (y > horizon) {
          // dust puff in the field, and clods of dirt thrown up
          for (let i = 0; i < 12; i++) bits.push(bit({ x, y, vx: rand(-1.5, 1.5), vy: rand(-2.5, -0.3), decay: rand(0.015, 0.03), r: rand(3, 8), c: 'rgba(190,140,80,.5)', kind: 3 }));
          for (let i = 0; i < 8; i++) bits.push(bit({ x, y, vx: rand(-2.2, 2.2), vy: rand(-5.5, -2.5), decay: rand(0.02, 0.035), r: rand(1.2, 2.4), c: pick(['#5a3418', '#7a4a22', '#3e220e']), vr: rand(-0.3, 0.3), kind: 1 }));
        } else {
          holes.push({ x, y, life: 1, r: rand(2.6, 3.6), cracks: Array.from({ length: 6 }, (_, i) => (i / 6) * Math.PI * 2 + rand(-0.35, 0.35)) });
          if (holes.length > 12) holes.shift();
          // ricochet sparks
          for (let i = 0; i < 7; i++) {
            const a = rand(0, Math.PI * 2), v = rand(2, 5);
            bits.push(bit({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, decay: rand(0.05, 0.09), r: 1, c: pick(['#fff2c0', '#ffc14a', '#ff9a3a']), kind: 5 }));
          }
        }
      }
      if (gun.loaded === 0) {
        if (gun.hitsThisCylinder >= 6) badgeEvent('sharpshooter');
        setTimeout(() => (gun.reload = 0), 260);
      }
    },
    frame({ ctx, t, dt, mouse: m }) {
      ctx.save();
      if (shake > 0) {
        // one sharp jolt that settles (a recoil, not a rattle)
        const s = Math.sin((1 - shake) * Math.PI * 3) * shake * shake;
        ctx.translate(s * 1.5, -s * 3.5);
        shake = Math.max(0, shake - dt * 5);
      }
      if (back) ctx.drawImage(back, 0, 0);
      // the hawk, circling high up
      const hx = w * 0.3 + Math.cos(t * 0.25) * w * 0.12, hy = h * 0.18 + Math.sin(t * 0.25) * h * 0.04;
      const flap = Math.sin(t * 3) * 0.25 + 0.4;
      ctx.strokeStyle = '#2a120c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hx - 14 * k, hy - flap * 10 * k);
      ctx.quadraticCurveTo(hx - 6 * k, hy - 2 * k, hx, hy);
      ctx.quadraticCurveTo(hx + 6 * k, hy - 2 * k, hx + 14 * k, hy - flap * 10 * k);
      ctx.stroke();
      // bullet holes in the sky (they fade)
      for (const o of holes) {
        o.life -= dt / 5;
        ctx.globalAlpha = clamp(o.life, 0, 1);
        // a scorched ring, the hole, and a few cracks of different lengths
        ctx.fillStyle = 'rgba(40,14,6,.45)';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r * 2.1, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,170,.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const [i, a] of o.cracks.entries()) {
          const len = o.r * (2.4 + ((i * 7) % 4) * 0.6);
          ctx.moveTo(o.x + Math.cos(a) * o.r * 1.2, o.y + Math.sin(a) * o.r * 1.2);
          ctx.lineTo(o.x + Math.cos(a + 0.12) * len * 0.6, o.y + Math.sin(a + 0.12) * len * 0.6);
          ctx.lineTo(o.x + Math.cos(a) * len, o.y + Math.sin(a) * len);
        }
        ctx.stroke();
        ctx.fillStyle = '#120603';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,200,140,.45)';
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.r + 0.8, Math.PI * 0.9, Math.PI * 1.7);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      holes = holes.filter((o) => o.life > 0);
      // scenery on the field
      for (const c of cacti) drawCactus(ctx, c.x, c.y, c.s);
      drawWindmill(ctx, w * 0.2, horizon + 26 * k, 0.75 * k, t);
      // fence + bottles
      if (posts.length) {
        ctx.strokeStyle = '#3a1d0c';
        ctx.lineWidth = 3 * k;
        ctx.beginPath();
        ctx.moveTo(posts[0].x - 20 * k, posts[0].y + 14 * k);
        ctx.lineTo(posts[posts.length - 1].x + 20 * k, posts[posts.length - 1].y + 14 * k);
        ctx.moveTo(posts[0].x - 20 * k, posts[0].y + 30 * k);
        ctx.lineTo(posts[posts.length - 1].x + 20 * k, posts[posts.length - 1].y + 30 * k);
        ctx.stroke();
      }
      for (const p of posts) {
        ctx.fillStyle = '#4a250f';
        ctx.fillRect(p.x - 5 * k, p.y, 10 * k, 46 * k);
        ctx.fillStyle = '#6a3818';
        ctx.fillRect(p.x - 5 * k, p.y, 10 * k, 3 * k);
        if (p.bottle.up) drawBottle(ctx, p.x, p.y, p.bottle.c, k);
        else if ((p.bottle.respawn -= dt) <= 0) p.bottle.up = true;
      }
      // tumbleweed
      nextWeed -= dt;
      if (!weed && nextWeed <= 0) {
        const r = rand(14, 22) * k;
        weed = { x: -r * 2, y: field() + rand(10, 40) * k, vx: rand(70, 120) * k, vy: 0, r, rot: 0 };
      }
      if (weed) {
        const g = field() + 40 * k;
        weed.x += weed.vx * dt;
        weed.vy += 600 * dt * k;
        weed.y += weed.vy * dt;
        if (weed.y > g) {
          weed.y = g;
          weed.vy = -rand(120, 220) * k;
        }
        weed.rot += (weed.vx / weed.r) * dt;
        drawWeed(ctx, weed.x, weed.y - weed.r, weed.r, weed.rot);
        if (weed.x > w + weed.r * 2) {
          weed = null;
          nextWeed = rand(6, 12);
        }
      }
      // dust motes in the low sun
      for (const d of motes) {
        d.x += Math.sin(t * 0.3 + d.s) * 0.2 + 0.15;
        d.y += Math.cos(t * 0.4 + d.s) * 0.1;
        if (d.x > w + 5) d.x = -5;
        drawGlow(ctx, d.x, d.y, 0.9, gold, 0.35 + Math.sin(t + d.s) * 0.15);
      }
      ctx.globalAlpha = 1;
      // wheat in front: wind waves roll across it, and it parts around the cursor
      ctx.lineCap = 'round';
      for (const s of wheat) {
        let push = 0;
        if (m.active && m.y > s.y - s.hgt - 50) {
          const dx = s.x - m.x;
          if (Math.abs(dx) < 70) push = Math.sign(dx || 1) * (1 - Math.abs(dx) / 70) * 22 * k;
        }
        s.bend += (push - s.bend) * 0.12;
        const wave = Math.sin(t * 1.4 - s.x * 0.012) * 6 * k + Math.sin(t * 0.7 + s.seed) * 2;
        const tipX = s.x + wave + s.bend, tipY = s.y - s.hgt;
        ctx.strokeStyle = s.c;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y);
        ctx.quadraticCurveTo(s.x + (wave + s.bend) * 0.3, s.y - s.hgt * 0.6, tipX, tipY);
        ctx.stroke();
        // the grain head
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.ellipse(tipX, tipY - 4 * k, 2.2 * k, 6 * k, (wave + s.bend) * 0.02, 0, Math.PI * 2);
        ctx.fill();
      }
      // shards, splinters, dust
      bits = stepBits(bits, 0.18, 0.98);
      for (const b of bits) {
        ctx.globalAlpha = clamp(b.life, 0, 1);
        ctx.fillStyle = b.c;
        if (b.kind === 5) {
          // a spark: a short bright streak along its path
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x - b.vx * 2.2, b.y - b.vy * 2.2);
          ctx.stroke();
        } else if (b.kind === 3) {
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.r * (1.6 - b.life), 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 2) {
          ctx.strokeStyle = b.c;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(b.x - Math.cos(b.rot) * b.r, b.y - Math.sin(b.rot) * b.r);
          ctx.lineTo(b.x + Math.cos(b.rot) * b.r, b.y + Math.sin(b.rot) * b.r);
          ctx.stroke();
        } else {
          ctx.save();
          ctx.translate(b.x, b.y);
          ctx.rotate(b.rot);
          ctx.beginPath();
          ctx.moveTo(-b.r, b.r);
          ctx.lineTo(0, -b.r);
          ctx.lineTo(b.r, b.r * 0.6);
          ctx.fill();
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
      // gun smoke: soft grey curls that rise, spread and thin out
      for (const p of puffs) {
        p.life -= dt / 1.6;
        p.x += p.vx + Math.sin(t * 2 + p.r) * 0.15;
        p.y += p.vy;
        p.vy *= 0.985;
        p.r += 0.22;
        drawGlow(ctx, p.x, p.y, p.r * 0.38, '#e0d4c2', Math.max(0, p.life) * 0.55);
      }
      puffs = puffs.filter((p) => p.life > 0);
      // the tracer: a hot streak from the gun that shrinks toward the target
      ctx.lineCap = 'round';
      for (const tr of tracers) {
        tr.life -= dt * 9;
        const l = Math.max(0, tr.life), from = 1 - l; // the tail catches up with the head
        const ax = tr.x0 + (tr.x1 - tr.x0) * from, ay = tr.y0 + (tr.y1 - tr.y0) * from;
        ctx.globalAlpha = l * 0.85;
        ctx.strokeStyle = '#ffe6a8';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tr.x1, tr.y1);
        ctx.stroke();
      }
      ctx.lineCap = 'butt';
      tracers = tracers.filter((tr) => tr.life > 0);
      // the flash where the shot lands: a white-hot core and a starburst of uneven spikes, gone in a blink
      for (const fl of flashes) {
        fl.life -= dt * 6;
        const l = Math.max(0, fl.life);
        drawGlow(ctx, fl.x, fl.y, 4 + 7 * l, '#ffd88a', l * 0.8);
        ctx.globalAlpha = l;
        ctx.fillStyle = l > 0.6 ? '#fffbe8' : '#ffd27a';
        ctx.beginPath();
        const n = fl.rays.length;
        for (let i = 0; i < n * 2; i++) {
          const a = fl.rot + (i / (n * 2)) * Math.PI * 2;
          const r = i % 2 ? 4 + 3 * l : (16 + 30 * fl.rays[i / 2]) * (0.45 + l * 0.65);
          ctx.lineTo(fl.x + Math.cos(a) * r, fl.y + Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fff2c0';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, 8 + 26 * (1 - l), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      flashes = flashes.filter((f) => f.life > 0);
      // the whole scene lit up for an instant (faint, so it isn't a strobe)
      if (light > 0) {
        ctx.fillStyle = `rgba(255,214,150,${light * 0.09})`;
        ctx.fillRect(-10, -10, w + 20, h + 20);
        light = Math.max(0, light - dt * 9);
      }
      ctx.restore();

      // the six-shooter (not shaken)
      gun.turn += (gun.turnTo - gun.turn) * Math.min(1, dt * 18);
      kick = Math.max(0, kick - dt * 6);
      if (gun.reload >= 0) {
        gun.reload += dt / 1.6;
        if (gun.reload >= 1) {
          gun.reload = -1;
          gun.loaded = 6;
          gun.hitsThisCylinder = 0;
          gun.turn = gun.turnTo = 0;
        }
      }
      drawGun(ctx, t);
      void orange;
      void rust;
    },
  };
}
