/**
 * Anime ("Sakura Dusk"): an evening sky in anime style.
 * - deep indigo to rose dusk, towering clouds lit pink from below, the first stars
 * - silhouettes: distant hills, a cherry tree, telephone poles with sagging wires
 * - cherry blossom petals drift down; mouse movement blows them, brushing the tree shakes a few loose
 * - click: a puff of petals and a few sparkles
 * - little houses with warm windows on the hills, a street lamp, cars passing on the road below
 * - now and then: a little train crosses the far hills with lit windows, or a shooting star
 */
import { badgeEvent, bit, clamp, cumulus, drawGlow, drawRing, drawStreak, drawHaze, haze, hexA, layer, put, rand, stepBits, type Bit, type Effect, type Layer } from './kit';

interface Cloud { x: number; y: number; speed: number; img: Layer }

export default function anime(colors: string[]): Effect {
  let w = 0, h = 0;
  const [petalPink, petalLight, glowC] = colors;
  let stars: { x: number; y: number; r: number; seed: number }[] = [];
  let clouds: Cloud[] = [];
  let petals: Bit[] = [];
  let sparkles: Bit[] = [];
  let hills: [number, number][] = [];
  let tree = { x: 0, base: 0, size: 1, shake: 0 };
  let sky: Layer | null = null, land: Layer | null = null, treeImg: Layer | null = null;
  let wisps: HTMLCanvasElement | null = null;
  let poles: number[] = [];
  let train: { x: number; dir: number; cars: number } | null = null;
  let nextTrain = rand(15, 30);
  // shooting stars: a big one with a long trail ten seconds in, then now and then (catch one to make a wish);
  // small quick ones in between
  let shoot: { x: number; y: number; life: number; big: boolean } | null = null;
  let nextBig = 10;
  const SHOOT_DIR = { x: -0.93, y: 0.37 }; // falling to the left
  const trailLen = (sh: { big: boolean }) => (sh.big ? 260 : 55);
  let wind = 0;
  let houses: { x: number; w: number; h: number; lit: number[] }[] = [];
  let cars: { x: number; dir: number; speed: number; c: string }[] = [];
  let nextCar = rand(2, 6);
  let blooms: { x: number; y: number; vx: number; vy: number; rot: number; vr: number; life: number; r: number }[] = []; // whole blossoms, spun off by a click
  let puffs: { x: number; y: number; life: number }[] = [];

  /** One carriage of the evening train (kind 0: the cab end, facing right): cream and maroon, every window lit. */
  const carriage = (cab: boolean) => layer(48, 22, (g) => {
    const y = 19, body = g.createLinearGradient(0, 4, 0, y);
    body.addColorStop(0, '#ffe3cf');
    body.addColorStop(0.5, '#e8b3b0');
    body.addColorStop(0.52, '#8e2f55');
    body.addColorStop(1, '#54204a');
    g.fillStyle = '#1a1028';
    g.fillRect(5, y - 1, 9, 3), g.fillRect(34, y - 1, 9, 3); // bogies
    g.fillRect(-1, y - 4, 50, 2);
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(0.5, 4, 47, y - 5, cab ? [2, 7, 2, 1] : 2);
    g.fill();
    g.fillStyle = '#6d4468'; // roof and its air-con box
    g.beginPath();
    g.roundRect(1.5, 2.6, cab ? 41 : 45, 2.4, 1);
    g.fill();
    g.fillRect(14, 1.2, 12, 2);
    g.fillStyle = '#fff1b8';
    for (let k = 0; k < (cab ? 4 : 5); k++) g.fillRect(4 + k * 8.6, 7, 6, 5);
    g.fillStyle = 'rgba(90,40,80,.55)'; // people going home
    for (const [x, q] of [[6, 3], [14.5, 2.4], [24.5, 3.2], [31, 2.6]]) g.fillRect(x, 12 - q, 2, q);
    if (cab) (g.fillStyle = '#cfe4ff'), g.beginPath(), g.moveTo(40, 6.4), g.lineTo(44, 7), g.lineTo(46.4, 12), g.lineTo(40, 12), g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.fillRect(3, 4.2, 38, 0.8);
  }, 4);
  let cabImg: Layer | null = null, coachImg: Layer | null = null;

  /** A small rounded town car, facing right, in one body colour. */
  const cars3 = new Map<string, Layer>();
  const carArt = (c: string) => {
    let img = cars3.get(c);
    if (!img) cars3.set(c, (img = layer(44, 24, (g) => {
      const b = g.createLinearGradient(0, 4, 0, 19);
      b.addColorStop(0, '#fff');
      b.addColorStop(0.22, c);
      b.addColorStop(1, '#22102e');
      g.fillStyle = b;
      g.beginPath();
      g.moveTo(2, 18);
      g.quadraticCurveTo(1, 11, 5, 10.5);
      g.quadraticCurveTo(8, 3.4, 14, 3.2);
      g.lineTo(24, 3.2);
      g.quadraticCurveTo(29, 3.6, 33, 10);
      g.quadraticCurveTo(41, 10.6, 42, 14);
      g.lineTo(42, 18);
      g.closePath();
      g.fill();
      const win = g.createLinearGradient(8, 4, 30, 11);
      win.addColorStop(0, '#5b3f74');
      win.addColorStop(0.6, '#ffb8b0');
      win.addColorStop(1, '#ffe2c4');
      g.fillStyle = win;
      g.beginPath();
      g.moveTo(8, 10); g.quadraticCurveTo(10, 5, 14, 4.8); g.lineTo(18, 4.8); g.lineTo(18, 10); g.closePath();
      g.moveTo(19.6, 10); g.lineTo(19.6, 4.8); g.lineTo(24, 4.8); g.quadraticCurveTo(27.5, 5.2, 30.6, 10); g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(20,8,30,.5)';
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(18.8, 4.8); g.lineTo(18.8, 17); g.moveTo(3, 14.4); g.lineTo(41, 14.4);
      g.stroke();
      for (const x of [10.5, 33.5]) {
        g.fillStyle = '#120a1a';
        g.beginPath(), g.arc(x, 18.4, 4.2, 0, Math.PI * 2), g.fill();
        g.fillStyle = '#cbb6cf';
        g.beginPath(), g.arc(x, 18.4, 1.9, 0, Math.PI * 2), g.fill();
      }
      g.fillStyle = '#fff6d8';
      g.fillRect(39.6, 11.6, 2.4, 2.4);
      g.fillStyle = '#ff4a68';
      g.fillRect(1.8, 11.6, 1.8, 2.8);
    }, 4)));
    return img;
  };
  const bloomArt = layer.bind(null, 40, 40, (g: CanvasRenderingContext2D) => {
    g.translate(20, 20);
    for (let i = 0; i < 5; i++) {
      g.rotate((Math.PI * 2) / 5);
      const p = g.createLinearGradient(0, 0, 0, -18);
      p.addColorStop(0, '#ff7fae');
      p.addColorStop(0.45, petalPink);
      p.addColorStop(1, '#fff2f7');
      g.fillStyle = p;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-12, -6, -9, -18, -2.4, -17.5);
      g.lineTo(0, -14.8); // the notch
      g.lineTo(2.4, -17.5);
      g.bezierCurveTo(9, -18, 12, -6, 0, 0);
      g.fill();
    }
    g.strokeStyle = '#ffd98a';
    g.fillStyle = '#ffe9b0';
    g.lineWidth = 0.7;
    for (let i = 0; i < 10; i++) {
      const q = (i / 10) * Math.PI * 2, r = 5 + (i % 2) * 2;
      g.beginPath(), g.moveTo(0, 0), g.lineTo(Math.cos(q) * r, Math.sin(q) * r), g.stroke();
      g.beginPath(), g.arc(Math.cos(q) * r, Math.sin(q) * r, 0.9, 0, Math.PI * 2), g.fill();
    }
  }, 2);
  let bloomImg: Layer | null = null;
  const horizon = () => h * 0.78;
  const roadY = () => horizon() + Math.max(26, (h - horizon()) * 0.45);

  const newPetal = (x: number, y: number, vx = 0, vy = 0): Bit =>
    bit({ x, y, vx: vx + rand(-0.3, 0.3), vy: vy + rand(0.2, 0.6), decay: rand(0.0012, 0.0025), r: rand(3, 5.5), c: Math.random() < 0.6 ? petalPink : petalLight, rot: rand(0, 6.28), vr: rand(-0.05, 0.05), kind: Math.random() * 100 });

  /** The sky just after sunset, and the sun's afterglow on the horizon. */
  const paintSky = () => layer(w, h, (g) => {
    const hy = horizon(), s = g.createLinearGradient(0, 0, 0, hy);
    for (const [k, c] of [[0, '#14123a'], [0.35, '#33296b'], [0.62, '#75478f'], [0.82, '#d06f93'], [0.94, '#ffa58f'], [1, '#ffd0a0']] as [number, string][]) s.addColorStop(k, c);
    g.fillStyle = s;
    g.fillRect(0, 0, w, h);
    const R = Math.max(w, h) * 0.5, sun = g.createRadialGradient(w * 0.68, hy, 0, w * 0.68, hy, R);
    sun.addColorStop(0, 'rgba(255,240,200,.95)');
    sun.addColorStop(0.09, 'rgba(255,214,160,.6)');
    sun.addColorStop(0.4, 'rgba(255,150,150,.2)');
    sun.addColorStop(1, 'rgba(255,140,160,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, hy);
  }, 1);

  /** Everything below the hills: flooded rice paddies mirroring the sky, grassy banks between them, the verge. */
  const paintLand = () => layer(w, h - horizon() + 30, (g) => {
    const top = horizon() - 30, hy = horizon();
    g.translate(0, -top);
    const edgeY = (x: number) => hy + 12 - Math.sin((x / w) * Math.PI) * 14;
    g.beginPath();
    g.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) g.lineTo(x, edgeY(x));
    g.lineTo(w, h);
    g.closePath();
    g.fillStyle = '#2a1838';
    g.fill();
    g.save();
    g.clip();
    // the paddies: the sky upside down, brightest under the sun
    const ry = roadY(), rows = [0.12, 0.3, 0.56, 1];
    let y0 = hy + 7;
    rows.forEach((k, r) => {
      const y1 = hy + 7 + (ry - 12 - hy - 7) * k, wide = 90 + r * 95;
      for (let x = -rand(0, wide); x < w; x += wide + 5 + r * 3) {
        const sl = (x - w * 0.5) * 0.06 * (r + 1);
        const gr = g.createLinearGradient(0, y0, 0, y1), near = 1 - Math.min(1, Math.abs(x + wide / 2 - w * 0.68) / (w * 0.42));
        gr.addColorStop(0, hexA(near > 0.5 ? '#ffd3a6' : '#e58a98', 0.5 + near * 0.45));
        gr.addColorStop(1, hexA(near > 0.3 ? '#c56a92' : '#6a4488', 0.7));
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(x, y0 + 1);
        g.lineTo(x + wide, y0 + 1);
        g.lineTo(x + wide + sl, y1 - 2 - r);
        g.lineTo(x + sl, y1 - 2 - r);
        g.fill();
        // seedlings in lines
        g.fillStyle = 'rgba(42,24,56,.55)';
        for (let q = 0; q < 5 + r * 6; q++) g.fillRect(x + rand(4, wide - 4), rand(y0 + 2, y1 - 4), 1, 1.5 + r);
      }
      y0 = y1;
    });
    g.restore();
    // the verge below the road: dark grass with the light catching its tips
    const v = g.createLinearGradient(0, ry, 0, h);
    v.addColorStop(0, '#26142f');
    v.addColorStop(1, '#130a1d');
    g.fillStyle = v;
    g.fillRect(0, ry + 4, w, h - ry);
    for (let i = 0; i < w * 1.1; i++) {
      const x = rand(0, w), y = ry + 8 + rand(0, 1) ** 0.7 * (h - ry), l = rand(6, 14) * (0.6 + ((y - ry) / (h - ry)) * 1.2), lean = rand(-5, 5);
      g.strokeStyle = Math.random() < 0.16 ? hexA('#ff9fae', 0.4) : pick3(['#3b2145', '#1c0f28', '#2e1a3a']);
      g.lineWidth = rand(0.8, 1.7);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x, y - l * 0.6, x + lean, y - l);
      g.stroke();
    }
  });
  const pick3 = (xs: string[]) => xs[Math.floor(rand(0, xs.length))];

  /** The cherry tree, painted once: gnarled trunk, then hundreds of little blossom clusters from shade to light. */
  const TW = 400, TH = 340; // its box, in tree units
  const paintTree = () => layer(TW * tree.size, TH * tree.size, (g) => {
    g.scale(tree.size, tree.size);
    g.translate(TW / 2, TH);
    g.lineCap = 'round';
    const limb = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, lw: number) => {
      for (const [c, d, k] of [['#170c1e', 0, 1], ['#5a3048', lw * 0.22, 0.35]] as [string, number, number][]) { // rim-lit on the sunset side
        g.strokeStyle = c;
        g.lineWidth = lw * k;
        g.beginPath();
        g.moveTo(x0 - d, y0);
        g.quadraticCurveTo(cx - d, cy, x1 - d, y1);
        g.stroke();
      }
    };
    limb(0, 0, -12, -80, 6, -150, 18);
    const tips: [number, number][] = [[-95, -195], [70, -205], [-40, -240], [120, -165], [-135, -160], [40, -255], [0, -190]];
    for (const [x, y] of tips) limb(4, -135, x * 0.35, y + 20, x, y, 6);
    const tufts: [number, number, number][] = [];
    for (const [cx, cy] of tips) for (let i = 0; i < 46; i++) {
      const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random());
      tufts.push([cx + Math.cos(a) * r * 52, cy + Math.sin(a) * r * 31, rand(5, 11)]);
    }
    tufts.sort((a, b) => b[1] - a[1] + rand(-14, 14));
    const blob = (x: number, y: number, r: number, c: string) => {
      g.fillStyle = c;
      g.beginPath();
      for (let k = 0; k < 5; k++) {
        const a = k * 1.257 + x;
        g.moveTo(x + Math.cos(a) * r * 0.5 + r * 0.55, y + Math.sin(a) * r * 0.5);
        g.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.55, 0, Math.PI * 2);
      }
      g.fill();
    };
    for (const [x, y, r] of tufts) blob(x + 2, y + 5, r * 1.15, '#7d2f62');
    for (const [x, y, r] of tufts) blob(x, y, r, pick3(['#c9608f', '#d8739d', '#b9527f']));
    for (const [x, y, r] of tufts) if (Math.random() < 0.75) blob(x - 3, y - 3, r * 0.6, pick3(['#f59dbd', '#ffb3cb', '#ee8fb2']));
    for (const [x, y, r] of tufts) if (Math.random() < 0.35) blob(x - 5, y - 1, r * 0.3, '#ffe3e6');
  });

  const drawTree = (ctx: CanvasRenderingContext2D, t: number) => {
    ctx.save();
    ctx.translate(tree.x, tree.base);
    ctx.rotate(Math.sin(t * 0.7) * 0.01 + tree.shake * Math.sin(t * 18) * 0.02);
    put(ctx, treeImg, (-TW / 2) * tree.size, -TH * tree.size);
    ctx.restore();
  };

  return {
    dev: { 'Shooting star': () => (nextBig = 0), Train: () => (nextTrain = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      stars = Array.from({ length: Math.min(140, Math.round(w / 9)) }, () => ({ x: rand(0, w), y: rand(0, h * 0.42), r: rand(0.8, 2.1), seed: rand(0, 50) }));
      const tones: [string, string, string] = ['#ffc9bd', '#9a5f9c', '#e9839a'];
      clouds = ([[0.14, 0.34, 380, 0.04], [0.55, 0.2, 560, 0.025], [0.93, 0.4, 420, 0.05], [0.36, 0.52, 260, 0.03]] as const).map(([x, y, cw, speed]) => {
        const W = cw * clamp(w / 1200, 0.6, 1.25);
        return { x: w * x, y: h * y, speed, img: cumulus(W, W * 0.5, tones, 0.75, 0.55) };
      });
      wisps = haze(256, 48, 3, '#ffb0b4', 0.5, 0.85);
      sky = paintSky();
      land = paintLand();
      hills = [];
      for (let x = -20; x <= w + 40; x += 6) hills.push([x, horizon() - 18 - Math.sin(x * 0.006) * 22 - Math.sin(x * 0.017) * 8]);
      const S = clamp(h / 620, 0.75, 1.45);
      // wide screens: on the right edge, clear of the hero text; phones: left corner
      tree = { x: w > 900 ? w * 0.97 : w * 0.06, base: h + 4, size: S, shake: 0 };
      treeImg = paintTree();
      poles = w > 900 ? [w * 0.06, w * 0.3, w * 0.54, w * 0.78] : [w * 0.34, w * 0.58, w * 0.82, w * 1.06];
      houses = [];
      for (let i = 0; i < Math.round(w / 220); i++) {
        const x = rand(w * 0.25, w * 0.98);
        if (houses.some((o) => Math.abs(o.x - x) < 40)) continue;
        houses.push({ x, w: rand(16, 28), h: rand(10, 16), lit: [Math.random(), Math.random()] });
      }
      petals = Array.from({ length: Math.min(45, Math.round(w / 30)) }, () => newPetal(rand(0, w), rand(0, h)));
    },
    click(x, y) {
      // catch the shooting star (anywhere along its streak): make a wish
      if (shoot) {
        // distance to the streak: from the head back along the trail
        const along = clamp((x - shoot.x) * -SHOOT_DIR.x + (y - shoot.y) * -SHOOT_DIR.y, -20, trailLen(shoot));
        if (Math.hypot(x - (shoot.x - SHOOT_DIR.x * along), y - (shoot.y - SHOOT_DIR.y * along)) < (shoot.big ? 34 : 24)) badgeEvent('wish');
      }
      for (let i = 0; i < 18; i++) {
        const a = rand(0, Math.PI * 2), s = rand(0.8, 3);
        petals.push(newPetal(x, y, Math.cos(a) * s, Math.sin(a) * s - 0.8));
      }
      puffs.push({ x, y, life: 1 });
      for (let i = 0; i < 4; i++) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.85 + rand(-0.2, 0.2), s = rand(3, 5);
        blooms.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, rot: rand(0, 6), vr: rand(0.04, 0.1) * (i % 2 ? 1 : -1), life: 1, r: rand(8, 13) });
      }
      for (let i = 0; i < 9; i++) sparkles.push(bit({ x: x + rand(-40, 40), y: y + rand(-40, 30), decay: rand(0.015, 0.025), r: rand(4, 9), c: glowC }));
    },
    frame({ ctx, t, mouse: m }) {
      const hy = horizon();
      put(ctx, sky);

      // stars: brighter higher up where the sky is darkest; the biggest get a soft glow and a little cross
      ctx.fillStyle = '#fff6fb';
      for (const s of stars) {
        const tw = Math.sin(t * 1.5 + s.seed);
        ctx.globalAlpha = (0.55 + tw * 0.3) * (1 - (s.y / (h * 0.42)) * 0.45);
        ctx.fillRect(s.x - s.r / 2, s.y - s.r / 2, s.r, s.r);
        if (s.r > 1.7) {
          ctx.globalAlpha *= 0.5;
          ctx.fillRect(s.x - s.r * 2.2, s.y - 0.4, s.r * 4.4, 0.8);
          ctx.fillRect(s.x - 0.4, s.y - s.r * 2.2, 0.8, s.r * 4.4);
        }
      }
      nextBig -= 1 / 60;
      if (!shoot && nextBig <= 0) (shoot = { x: rand(w * 0.45, w * 0.95), y: rand(h * 0.04, h * 0.18), life: 1, big: true }), (nextBig = rand(25, 55));
      else if (!shoot && Math.random() < 0.0012) shoot = { x: rand(w * 0.2, w), y: rand(0, h * 0.2), life: 1, big: false };
      if (shoot) {
        const sh = shoot, len = trailLen(sh) * Math.min(1, (1 - sh.life) * 6 + 0.15);
        const tx = sh.x - SHOOT_DIR.x * len, ty = sh.y - SHOOT_DIR.y * len;
        const fade = Math.min(1, sh.life * 3);
        const tr = ctx.createLinearGradient(sh.x, sh.y, tx, ty);
        tr.addColorStop(0, 'rgba(255,250,240,1)');
        tr.addColorStop(0.25, sh.big ? 'rgba(255,200,230,.55)' : 'rgba(255,240,250,.4)');
        tr.addColorStop(1, 'rgba(255,190,220,0)');
        ctx.globalAlpha = fade;
        ctx.strokeStyle = tr;
        ctx.lineCap = 'round';
        ctx.lineWidth = sh.big ? 4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(sh.x, sh.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        if (sh.big) {
          // a wider, fainter glow along the trail and a bright head
          ctx.lineWidth = 12;
          ctx.globalAlpha = fade * 0.25;
          ctx.stroke();
          ctx.globalAlpha = fade;
          drawGlow(ctx, sh.x, sh.y, 4.5, '#fff3fa', fade * 0.9);
          ctx.globalAlpha = fade;
          ctx.fillStyle = '#fff';
          ctx.beginPath();
          ctx.arc(sh.x, sh.y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.lineCap = 'butt';
        const sp = sh.big ? 6 : 8.5;
        sh.x += SHOOT_DIR.x * sp;
        sh.y += SHOOT_DIR.y * sp;
        sh.life -= sh.big ? 0.008 : 0.025;
        if (sh.life <= 0 || sh.x < -300) shoot = null;
      }

      // thin high cloud streaks, then the big ones drifting
      drawHaze(ctx, wisps, t * 3, h * 0.42, w * 1.2, h * 0.3, 0.5);
      ctx.globalAlpha = 1;
      for (const c of clouds) {
        c.x += c.speed;
        if (c.x - c.img.lw / 2 > w) c.x = -c.img.lw / 2;
        put(ctx, c.img, c.x - c.img.lw / 2, c.y - c.img.lh * 0.6);
      }

      // far hills, with the train line on top
      ctx.globalAlpha = 1;
      // a paler range behind, melting into the glow
      ctx.fillStyle = '#7d4a80';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (const [x, y] of hills) ctx.lineTo(x, y - 26 - Math.sin(x * 0.011 + 2) * 14 - Math.sin(x * 0.031) * 4);
      ctx.lineTo(w, h);
      ctx.fill();
      ctx.fillStyle = '#43264f';
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (const [x, y] of hills) ctx.lineTo(x, y);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();
      const trackY = (x: number) => horizon() - 18 - Math.sin(x * 0.006) * 22 - Math.sin(x * 0.017) * 8 - 3;

      nextTrain -= 1 / 60;
      if (!train && nextTrain <= 0) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        train = { x: dir > 0 ? -60 : w + 60, dir, cars: 4 + Math.floor(rand(0, 3)) };
        nextTrain = rand(40, 75);
      }
      if (train) {
        train.x += train.dir * 1.25;
        cabImg ??= carriage(true);
        coachImg ??= carriage(false);
        const glowY = trackY(train.x);
        drawStreak(ctx, train.x + train.dir * 110, glowY - 7, train.dir, 0, 100, 2, '#ffe9b0', 0.5); // its headlamps
        ctx.globalAlpha = 1;
        for (let k = 0; k < train.cars; k++) {
          const cx = train.x - train.dir * k * 36;
          // the car's wheels both on the rails: tilt it to the slope between them
          const ly = trackY(cx - 14), ry = trackY(cx + 14);
          drawGlow(ctx, cx, ly - 5, 5, '#ffb070', 0.22); // its light spilling on the hillside
          ctx.globalAlpha = 1;
          ctx.save();
          ctx.translate(cx, (ly + ry) / 2 + 2);
          ctx.rotate(Math.atan2(ry - ly, 28));
          const last = k === train.cars - 1;
          ctx.scale(train.dir * (last && k ? -1 : 1), 1); // a cab at both ends
          ctx.drawImage(k === 0 || last ? cabImg : coachImg, -18, -15.8, 36, 16.5);
          if (last && k) (ctx.fillStyle = '#ff4060'), ctx.fillRect(16.6, -5, 1.4, 1.6);
          ctx.restore();
          if (k === 1) {
            // the pantograph, sparking where it rides the wire now and then
            ctx.strokeStyle = '#2a1838';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(cx - 3, ly - 11);
            ctx.lineTo(cx + 3, ly - 15);
            ctx.lineTo(cx - 3, ly - 19);
            ctx.moveTo(cx - 6, ly - 19);
            ctx.lineTo(cx, ly - 19);
            ctx.stroke();
            if (Math.sin(t * 1.3) > 0.93 && Math.random() < 0.6) drawGlow(ctx, cx - 3, ly - 19, rand(1, 2.4), '#cfe4ff'), (ctx.globalAlpha = 1);
          }
        }
        if (train.x < -340 || train.x > w + 340) train = null;
      }

      // little houses on the hills, windows lit warm (a few switch on and off over time)
      for (const hs of houses) {
        const by = trackY(hs.x) + 12;
        const x0 = hs.x - hs.w / 2, top = by - hs.h, rise = hs.w * 0.36;
        ctx.fillStyle = '#2b1a3e';
        ctx.fillRect(x0, top, hs.w, hs.h);
        ctx.fillStyle = 'rgba(12,5,20,.45)';
        ctx.fillRect(x0 + hs.w * 0.66, top, hs.w * 0.34, hs.h);
        // a tiled roof with upturned eaves, the sunset along its ridge
        ctx.fillStyle = '#1a0f28';
        ctx.beginPath();
        ctx.moveTo(x0 - 5, top - 0.5);
        ctx.quadraticCurveTo(x0 + hs.w * 0.12, top - 1, x0 + hs.w * 0.26, top - rise);
        ctx.lineTo(x0 + hs.w * 0.74, top - rise);
        ctx.quadraticCurveTo(x0 + hs.w * 0.88, top - 1, x0 + hs.w + 5, top - 0.5);
        ctx.lineTo(x0 + hs.w + 3, top + 1.5);
        ctx.lineTo(x0 - 3, top + 1.5);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,170,150,.6)';
        ctx.fillRect(x0 + hs.w * 0.26, top - rise - 0.6, hs.w * 0.48, 1);
        hs.lit.forEach((seed, k) => {
          if (Math.sin(t * 0.05 + seed * 40) < -0.6) return;
          ctx.fillStyle = '#ffcf8a';
          ctx.globalAlpha = 0.95;
          const wx = hs.x - hs.w / 2 + 3 + k * (hs.w / 2);
          ctx.fillRect(wx, by - hs.h + 3, 4, 3.4);
          drawGlow(ctx, wx + 2, by - hs.h + 5, 2.2, '#ffb060', 0.35);
          ctx.globalAlpha = 1;
        });
      }

      // ground
      put(ctx, land, 0, hy - 30);

      // the road, a street lamp, and cars passing now and then
      const ry = roadY();
      ctx.fillStyle = '#100816';
      ctx.fillRect(0, ry - 5, w, 12);
      ctx.strokeStyle = 'rgba(255,220,180,0.18)';
      ctx.setLineDash([14, 18]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, ry + 1);
      ctx.lineTo(w, ry + 1);
      ctx.stroke();
      ctx.setLineDash([]);
      const lampX = w > 900 ? w * 0.42 : w * 0.46;
      ctx.fillStyle = '#120a1a';
      ctx.fillRect(lampX - 1.5, ry - 70, 3, 66);
      ctx.fillRect(lampX - 1.5, ry - 70, 14, 3);
      const lampOn = Math.sin(t * 0.4) > -0.97 || Math.random() < 0.5; // the odd flicker
      if (lampOn) {
        const lg = ctx.createRadialGradient(lampX + 12, ry - 66, 0, lampX + 12, ry - 66, 60);
        lg.addColorStop(0, 'rgba(255,214,150,0.5)');
        lg.addColorStop(1, 'rgba(255,214,150,0)');
        ctx.fillStyle = lg;
        ctx.fillRect(lampX - 50, ry - 126, 124, 130);
        ctx.fillStyle = '#ffe2b0';
        ctx.fillRect(lampX + 9, ry - 67, 6, 3);
      }
      nextCar -= 1 / 60;
      if (nextCar <= 0 && cars.length < 2) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        cars.push({ x: dir > 0 ? -60 : w + 60, dir, speed: rand(1.6, 2.6), c: ['#5f7fd0', '#d2506a', '#e6c08a'][Math.floor(rand(0, 3))] });
        nextCar = rand(5, 14);
      }
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        c.x += c.dir * c.speed;
        const cy = ry - (c.dir > 0 ? 1 : -3);
        // headlight beam, and the light it leaves on the road
        const bx = c.x + c.dir * 21;
        drawStreak(ctx, bx + c.dir * 100, cy - 4, c.dir, 0.06, 104, 2.6, '#ffefc8', 0.4);
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = '#05020a';
        ctx.beginPath();
        ctx.ellipse(c.x, cy + 1.5, 21, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.translate(c.x, cy);
        ctx.scale(c.dir, 1);
        ctx.drawImage(carArt(c.c), -22, -21 + Math.sin(t * 17 + c.speed) * 0.25, 44, 24);
        ctx.restore();
        drawGlow(ctx, bx - c.dir * 2, cy - 8, 1.4, '#fff3d0', 0.9);
        drawGlow(ctx, c.x - c.dir * 20, cy - 8, 1.3, '#ff4060', 0.8);
        ctx.globalAlpha = 1;
        if (c.x < -100 || c.x > w + 100) cars.splice(i, 1);
      }

      // telephone poles and sagging wires
      ctx.strokeStyle = '#120a1a';
      ctx.fillStyle = '#120a1a';
      const poleTop = hy - h * 0.3;
      for (const px of poles) {
        ctx.fillRect(px - 3, poleTop, 6, h - poleTop);
        ctx.fillRect(px - 22, poleTop + 14, 44, 4);
        ctx.fillRect(px - 16, poleTop + 30, 32, 3);
      }
      ctx.lineWidth = 1.2;
      for (let i = 0; i < poles.length - 1; i++) {
        for (const [dy, half] of [[16, 20], [16, -20], [31, 14]] as [number, number][]) {
          const x1 = poles[i] + half, x2 = poles[i + 1] + half, y = poleTop + dy;
          ctx.beginPath();
          ctx.moveTo(x1, y);
          ctx.quadraticCurveTo((x1 + x2) / 2, y + 26 + Math.sin(t * 0.8 + i) * 1.5, x2, y);
          ctx.stroke();
        }
      }
      // wires running off to the left edge from the first pole
      if (poles[0] > 30) {
        ctx.beginPath();
        ctx.moveTo(poles[0] - 20, poleTop + 16);
        ctx.quadraticCurveTo(poles[0] * 0.5, poleTop + 50, -10, poleTop + 30);
        ctx.stroke();
      }

      // cherry tree: brushing it shakes a few petals loose
      const nearTree = m.active && Math.abs(m.x - tree.x) < 170 * tree.size && m.y > tree.base - 260 * tree.size;
      const brush = nearTree ? Math.min(1, Math.hypot(m.vx, m.vy) / 25) : 0;
      tree.shake = Math.max(brush, tree.shake * 0.94);
      if (brush > 0.2 && Math.random() < brush * 0.5) petals.push(newPetal(tree.x + rand(-120, 120) * tree.size, tree.base - rand(150, 250) * tree.size));
      drawTree(ctx, t);
      if (Math.random() < 0.05) petals.push(newPetal(tree.x + rand(-120, 120) * tree.size, tree.base - rand(150, 240) * tree.size));
      if (Math.random() < 0.025) petals.push(newPetal(rand(0, w), -10));

      // petals
      wind = wind * 0.97 + clamp(m.active ? m.vx : 0, -25, 25) * 0.012;
      for (const p of petals) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(p.x - m.x, p.y - m.y) / 160) : 0;
        p.vx += 0.012 + wind * 0.02 + m.vx * near * 0.03 + Math.sin(t * 1.3 + p.kind) * 0.015;
        p.vy += m.vy * near * 0.02;
        p.vy = Math.min(p.vy, 1.1);
        if (p.y > h + 10 || p.x > w + 20) p.life = 0;
      }
      petals = stepBits(petals, 0.006, 0.985);
      if (petals.length > 160) petals.splice(0, petals.length - 160);
      for (const p of petals) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, Math.abs(Math.sin(t * 2 + p.kind)) * 0.6 + 0.4); // flutter
        ctx.globalAlpha = Math.min(1, p.life * 3) * 0.85;
        ctx.fillStyle = p.c;
        ctx.beginPath();
        // a petal with the little notch at its tip
        ctx.moveTo(0, -p.r);
        ctx.quadraticCurveTo(p.r * 0.9, -p.r * 0.2, 0, p.r);
        ctx.quadraticCurveTo(-p.r * 0.9, -p.r * 0.2, 0, -p.r);
        ctx.fill();
        ctx.restore();
      }

      // a click: a soft ring of pink light, blossoms spinning up and out of it, then drifting down
      for (const p of puffs) {
        p.life -= 1 / 40;
        const l = Math.max(0, p.life);
        drawGlow(ctx, p.x, p.y, 5 + (1 - l) * 9, glowC, l * l * 0.7);
        drawRing(ctx, p.x, p.y, 10 + (1 - l * l) * 74, petalPink, l * l * 0.4);
      }
      puffs = puffs.filter((p) => p.life > 0);
      bloomImg ??= bloomArt();
      for (const b of blooms) {
        b.vx = b.vx * 0.96 + wind * 0.015;
        b.vy = Math.min(1.1, b.vy * 0.96 + 0.055);
        b.x += b.vx;
        b.y += b.vy;
        b.rot += b.vr;
        b.life -= 1 / 190;
        const pop = Math.min(1, (1 - b.life) * 14);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.scale(pop, pop * (0.72 + Math.sin(t * 2.4 + b.r) * 0.28));
        ctx.globalAlpha = Math.min(1, b.life * 3);
        ctx.drawImage(bloomImg, -b.r, -b.r, b.r * 2, b.r * 2);
        ctx.restore();
      }
      blooms = blooms.filter((b) => b.life > 0);

      // click sparkles: four-pointed twinkles
      sparkles = stepBits(sparkles, 0, 1);
      for (const s of sparkles) {
        const r = s.r * (0.6 + Math.sin((1 - s.life) * Math.PI) * 0.6);
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.c;
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - r);
        ctx.quadraticCurveTo(s.x, s.y, s.x + r, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
        ctx.quadraticCurveTo(s.x, s.y, s.x - r, s.y);
        ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}
