/**
 * Cyberpunk: a digital city at night.
 * - three layers of spaced-out towers with flickering windows, vertical Japanese neon signs and animated
 *   billboard ads; parallax with the cursor
 * - a big pale moon behind the towers (a nod to a certain anime's dream of getting there); every minute or two a
 *   rocket lifts off from behind the skyline and arcs up to it, shrinking into the distance
 * - slanted rain with splashes on the street
 * - busy sky traffic: flying cars (AVs) in lanes at different depths
 * - a holographic scanner follows the cursor and glitches the slices around it
 * - click: a holo-reticle locks on, circuit traces run out from it with data at their heads, the air glitches
 */
import { badgeEvent, bit, drawGlow, drawRing, drawStreak, drawHaze, haze, hexA, layer, put, type Layer, pick, rand, stepBits, type Bit, type Effect } from './kit';

interface Ad { w: number; h: number; y: number; words: string[]; c1: string; c2: string; seed: number; side: number }
interface Building {
  x: number; w: number; h: number; layer: number; antenna: boolean;
  windows: { x: number; y: number; on: boolean; c: string }[];
  sign?: { text: string; c: string; y: number; side: number };
  ad?: Ad;
  blink?: number[]; // a few windows that go on and off
}

/** Neon signs: Japanese only. */
const SIGNS = ['サモイロフ', 'ラーメン', 'ゲーム', 'セーブ', 'ネオン', 'バー', '電脳', '夜市', '寿司', 'カラオケ', 'ホテル', '二十四時', '薬', '酒場'];
/** Billboard ads: a few slides each, cycling. */
const ADS = [
  ['ネオコーラ', '新発売', '冷たい!'],
  ['電脳スシ', '今すぐ', '注文'],
  ['セーブポイント', 'ゲーム', 'いつでも'],
  ['ドリーム社', '未来へ', 'ようこそ'],
  ['クローム', '強化', '安心'],
  ['夜のラジオ', '88.9', 'ON AIR'],
];

export default function cyberpunk(colors: string[]): Effect {
  let w = 0, h = 0;
  let buildings: Building[] = [];
  let rain: { x: number; y: number; l: number; s: number }[] = [];
  let splashes: Bit[] = [];
  let glitch: { x: number; y: number; w: number; h: number; c: string; life: number }[] = [];
  let cars: { x: number; y: number; vx: number; layer: number; c: string }[] = [];
  const [yellow, cyan, magenta] = colors;
  let sky: Layer | null = null;
  let towers: Layer[] = []; // each depth's buildings, painted once
  let street: Layer | null = null;
  let fog: HTMLCanvasElement | null = null;
  const EDGE = 30; // spare width each side of a layer, for the parallax
  const signs = new Map<string, Layer>();
  let moon: HTMLCanvasElement | null = null;
  let moonAt = { x: 0, y: 0, r: 0 };
  // the rocket: launched at t0 from x0; its contrail is a list of puffs
  let rocket: { t0: number; x0: number } | null = null;
  let nextLaunch = -1;
  let trail: { x: number; y: number; vx: number; vy: number; t: number; k: number }[] = [];
  let lastT = 0;
  // a click: circuit traces [points, how long], drawn out from the spot, and the reticle around it
  let hacks: { x: number; y: number; age: number; c: string; lines: { p: [number, number][]; len: number }[]; tag: string }[] = [];
  /** a flying car (facing right), painted once per colour: a low wedge with a lit canopy and a strip of light under it */
  const avs = new Map<string, Layer>();
  const avArt = (c: string) => {
    let img = avs.get(c);
    if (!img) avs.set(c, (img = layer(60, 26, (g) => {
      const b = g.createLinearGradient(0, 4, 0, 18);
      b.addColorStop(0, '#6a5f96');
      b.addColorStop(0.45, '#2b2548');
      b.addColorStop(1, '#0c0918');
      g.fillStyle = b;
      g.beginPath();
      g.moveTo(3, 9); g.lineTo(14, 8); g.quadraticCurveTo(22, 2.5, 33, 3); g.quadraticCurveTo(42, 4, 47, 9); g.lineTo(57, 12.5); g.lineTo(54, 16.5); g.lineTo(9, 17); g.lineTo(3, 14); g.closePath();
      g.fill();
      const win = g.createLinearGradient(18, 3, 44, 10);
      win.addColorStop(0, '#1b1436');
      win.addColorStop(1, c);
      g.fillStyle = win;
      g.beginPath();
      g.moveTo(18, 8.6); g.quadraticCurveTo(24, 4.3, 32, 4.6); g.quadraticCurveTo(39, 5.2, 43.6, 9.4); g.closePath();
      g.fill();
      g.fillStyle = '#0c0918'; // thruster pods
      g.beginPath(), g.roundRect(6, 14, 14, 6, 2), g.fill();
      g.beginPath(), g.roundRect(38, 14, 13, 6, 2), g.fill();
      g.fillStyle = c;
      g.fillRect(8, 19.4, 10, 1.4), g.fillRect(40, 19.4, 9, 1.4);
      g.fillRect(10, 12, 40, 0.9);
      g.fillStyle = '#ff3b5c';
      g.fillRect(2.6, 9.6, 2, 3.6);
      g.fillStyle = '#fff';
      g.fillRect(52.4, 11.6, 3.6, 1.8);
    }, 3)));
    return img;
  };

  /** the moon on its own canvas: soft neon haze, a pale disc, darker seas and a few craters */
  const paintMoon = () => {
    const r = Math.min(w, h) * (w > h ? 0.1 : 0.13);
    moonAt = { x: w * (w > h ? 0.83 : 0.74), y: h * (w > h ? 0.17 : 0.13), r };
    const S = Math.ceil(r * 6);
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d')!;
    const m = S / 2;
    const halo = g.createRadialGradient(m, m, r * 0.9, m, m, r * 3);
    halo.addColorStop(0, 'rgba(255,170,230,.2)');
    halo.addColorStop(0.45, 'rgba(170,110,255,.06)');
    halo.addColorStop(1, 'rgba(170,110,255,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, S, S);
    const body = g.createRadialGradient(m - r * 0.35, m - r * 0.35, r * 0.1, m, m, r);
    body.addColorStop(0, '#fffaf0');
    body.addColorStop(0.7, '#f1e6e4');
    body.addColorStop(1, '#d8c4d6');
    g.fillStyle = body;
    g.beginPath();
    g.arc(m, m, r, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.clip();
    // seas
    g.fillStyle = 'rgba(150,130,165,.28)';
    for (const [dx, dy, rx, ry, a] of [[-0.3, -0.2, 0.34, 0.24, 0.4], [0.2, 0.1, 0.28, 0.2, -0.3], [-0.05, 0.42, 0.22, 0.13, 0.1], [0.38, -0.32, 0.15, 0.12, 0]]) {
      g.beginPath();
      g.ellipse(m + dx * r, m + dy * r, rx * r, ry * r, a, 0, Math.PI * 2);
      g.fill();
    }
    // craters: a dark bowl with a lit lower rim
    for (const [dx, dy, cr] of [[0.45, 0.35, 0.09], [-0.5, 0.3, 0.07], [0.05, -0.55, 0.06], [-0.2, 0.05, 0.05], [0.6, -0.05, 0.05]]) {
      g.fillStyle = 'rgba(120,100,135,.35)';
      g.beginPath();
      g.arc(m + dx * r, m + dy * r, cr * r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)';
      g.lineWidth = Math.max(1, cr * r * 0.25);
      g.beginPath();
      g.arc(m + dx * r, m + dy * r, cr * r, 0.2, Math.PI - 0.2);
      g.stroke();
    }
    // a magenta rim light on the lower right, cyan on the upper left: the city's neon reflected
    const rim = g.createLinearGradient(m - r, m - r, m + r, m + r);
    rim.addColorStop(0, 'rgba(125,249,255,.18)');
    rim.addColorStop(0.5, 'rgba(0,0,0,0)');
    rim.addColorStop(1, 'rgba(255,60,170,.22)');
    g.fillStyle = rim;
    g.fillRect(m - r, m - r, r * 2, r * 2);
    g.restore();
    moon = c;
  };

  /** The rocket's flight: FLIGHT seconds from the rooftops to the moon, climbing straight up first and then
   *  pitching over towards the moon (a gravity turn). It speeds up, shrinks with distance and fades out as it
   *  arrives, so it ends at the moon instead of flying past it. */
  const FLIGHT = 11;
  const rocketAt = (x0: number, tau: number) => {
    const u = Math.min(1, tau / FLIGHT);
    const s = u * (0.35 + 0.65 * u); // lift-off, then faster and faster
    const ex = moonAt.x, ey = moonAt.y + 4;
    const y0 = h * 0.7, y1 = ey + (y0 - ey) * 0.4; // from the rooftops; the bend sits near the moon's height
    const a = 1 - s;
    const x = a * a * x0 + 2 * a * s * x0 + s * s * ex;
    const y = a * a * y0 + 2 * a * s * y1 + s * s * ey;
    // the curve's direction, for the nose
    const dx = 2 * s * (ex - x0), dy = 2 * a * (y1 - y0) + 2 * s * (ey - y1);
    return { x, y, ang: Math.atan2(dx, -dy), size: 1.15 - 0.95 * s, fade: u > 0.82 ? Math.max(0, 1 - (u - 0.82) / 0.18) : 1, done: u >= 1 };
  };

  const drawRocket = (ctx: CanvasRenderingContext2D, t: number) => {
    const dt = Math.min(0.1, t - lastT);
    lastT = t;
    if (nextLaunch < 0) nextLaunch = t + 10; // the first one always goes up ten seconds in
    if (!rocket && t >= nextLaunch) rocket = { t0: t, x0: w * (w > h ? rand(0.95, 0.98) : rand(0.25, 0.4)) };
    // the exhaust: puffs blown out behind the rocket that slow, spread, drift on the wind and fade
    for (const p of trail) {
      const drag = Math.exp(-dt * 1.6);
      p.vx = p.vx * drag + dt * 6;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    trail = trail.filter((p) => t - p.t < 7);
    // near the engines the smoke glows; behind, it cools to violet
    for (const p of trail) {
      const age = t - p.t, r = (1.2 + age * 2) * p.k + 0.6, a = Math.max(0, p.k * (1 - age / 7));
      drawGlow(ctx, p.x, p.y, r * 0.42, '#cdbfe0', 0.13 * a * Math.min(1, age * 4));
      if (age < 0.9) drawGlow(ctx, p.x, p.y, r * 0.55, '#ff9a5a', (1 - age / 0.9) * 0.4 * Math.min(1, a));
    }
    ctx.globalAlpha = 1;
    if (!rocket) return;
    const p = rocketAt(rocket.x0, t - rocket.t0);
    if (p.done) {
      rocket = null;
      nextLaunch = t + rand(45, 100);
      return;
    }
    const last = trail[trail.length - 1];
    if (!last || t - last.t > 0.04) {
      // out the back, opposite the nose, a little to either side
      const bx = -Math.sin(p.ang), by = Math.cos(p.ang), sp = rand(40, 70) * p.size, side = rand(-12, 12) * p.size;
      trail.push({ x: p.x + bx * 18 * p.size, y: p.y + by * 18 * p.size, vx: bx * sp - by * side, vy: by * sp + bx * side, t, k: p.size * 1.6 * p.fade });
    }
    ctx.save();
    ctx.globalAlpha = p.fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    ctx.scale(p.size, p.size);
    // flame: a short flicker with a small, soft glow (it's far away)
    const fl = 1 + Math.sin(t * 40) * 0.15 + Math.random() * 0.15;
    const glow = ctx.createRadialGradient(0, 14, 1, 0, 14, 30);
    glow.addColorStop(0, 'rgba(255,200,120,.55)');
    glow.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-26, -12, 52, 52);
    const flame = ctx.createLinearGradient(0, 8, 0, 8 + 22 * fl);
    flame.addColorStop(0, '#ffffff');
    flame.addColorStop(0.3, '#ffe08a');
    flame.addColorStop(1, 'rgba(255,80,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-3, 8);
    ctx.quadraticCurveTo(0, 8 + 26 * fl, 3, 8);
    ctx.fill();
    // the body: a slim rocket with fins and a dark band
    ctx.fillStyle = '#cfc9dc';
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.quadraticCurveTo(4, -10, 4, -2);
    ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-4, -2);
    ctx.quadraticCurveTo(-4, -10, 0, -16);
    ctx.fill();
    ctx.fillStyle = '#2a2440';
    ctx.fillRect(-4, -1, 8, 2);
    ctx.fillStyle = magenta;
    ctx.beginPath();
    ctx.moveTo(-4, 3);
    ctx.lineTo(-7.5, 9);
    ctx.lineTo(-4, 8);
    ctx.moveTo(4, 3);
    ctx.lineTo(7.5, 9);
    ctx.lineTo(4, 8);
    ctx.fill();
    ctx.restore();
  };

  const build = () => {
    buildings = [];
    for (let layer = 0; layer < 3; layer++) {
      // back layer fairly dense; nearer layers have streets between towers
      let x = rand(-60, 20);
      while (x < w + 40) {
        const bw = rand(36, 90) * (1 + layer * 0.25);
        const tall = Math.random() < 0.25;
        const bh = h * (0.16 + layer * 0.06) + rand(0, h * (0.1 + layer * 0.05)) + (tall ? h * 0.12 : 0);
        const windows: Building['windows'] = [];
        for (let wy = 10; wy < bh - 10; wy += 12) {
          // lit floors come in bands, not a uniform grid of dots
          const floorLit = Math.random() < 0.45;
          for (let wx = 6; wx < bw - 6; wx += 10) {
            if (floorLit && Math.random() < 0.5) windows.push({ x: wx, y: wy, on: Math.random() < 0.75, c: pick(['#ffe9a8', '#7df9ff', '#ff9ad5', '#fff3c4']) });
          }
        }
        const b: Building = { x, w: bw, h: bh, layer, windows, antenna: tall && Math.random() < 0.7 };
        if (layer >= 1 && Math.random() < (layer === 2 ? 0.45 : 0.25)) {
          b.sign = { text: pick(SIGNS), c: pick([yellow, cyan, magenta]), y: rand(16, Math.max(20, bh * 0.35)), side: Math.random() < 0.5 ? -1 : 1 };
        }
        if (layer >= 1 && bw > 60 && Math.random() < 0.4) {
          const aw = Math.min(bw * 0.85, 120), ah = aw * rand(0.5, 0.65);
          b.ad = { w: aw, h: ah, y: rand(bh * 0.12, Math.max(bh * 0.13, bh * 0.5 - ah)), words: pick(ADS), c1: pick([magenta, cyan, '#7b2cff']), c2: pick([yellow, cyan, magenta]), seed: rand(0, 100), side: 0 };
        }
        if (windows.length) b.blink = [0, 1, 2].map(() => Math.floor(rand(0, windows.length)));
        buildings.push(b);
        x += bw + (layer === 0 ? rand(4, 30) : rand(30, 110) * (1 + layer * 0.3));
      }
    }
  };

  /** The city, painted once: smoggy neon sky, the towers with lit edges and haze between the depths, the wet street. */
  const paintCity = () => {
    sky = layer(w, h, (g) => {
      const s = g.createLinearGradient(0, 0, 0, h);
      s.addColorStop(0, '#06050f');
      s.addColorStop(0.5, '#120a2a');
      s.addColorStop(0.8, '#331048');
      s.addColorStop(1, '#571650');
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
      for (const [x, c, a] of [[0.2, cyan, 0.2], [0.55, magenta, 0.26], [0.92, '#7b2cff', 0.3]] as [number, string, number][]) {
        const R = Math.max(w, h) * 0.42, gr = g.createRadialGradient(w * x, h * 0.95, 0, w * x, h * 0.95, R);
        gr.addColorStop(0, hexA(c, a));
        gr.addColorStop(1, hexA(c, 0));
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
      }
      g.globalAlpha = 0.5;
      g.drawImage(haze(200, 100, 4, '#1c1140', 0.45, 0.8), 0, 0, w, h * 0.8);
    }, 0.5);
    const face = [['#2a1a52', '#3b1a55'], ['#171034', '#2a1244'], ['#0b0819', '#160b28']], edge = ['rgba(255,110,190,.2)', 'rgba(125,249,255,.28)', 'rgba(255,60,150,.4)'];
    towers = [0, 1, 2].map((L) => layer(w + EDGE * 2, h, (g) => {
      g.translate(EDGE, 0);
      for (const b of buildings) {
        if (b.layer !== L) continue;
        const by = h - b.h, f = g.createLinearGradient(0, by, 0, h);
        f.addColorStop(0, face[L][0]);
        f.addColorStop(1, face[L][1]);
        g.fillStyle = f;
        g.fillRect(b.x, by, b.w, b.h);
        // rooftop clutter: a setback, tanks, ducts
        const sw = b.w * rand(0.35, 0.6), sx = b.x + rand(0, b.w - sw), sh = rand(5, 16);
        g.fillRect(sx, by - sh, sw, sh + 1);
        for (let k = 0; k < 2; k++) g.fillRect(b.x + rand(2, b.w - 12), by - rand(3, 8), rand(5, 11), 9);
        // a side in shade, floor lines, a lit edge facing the glow
        g.fillStyle = 'rgba(0,0,0,.26)';
        g.fillRect(b.x + b.w * 0.72, by, b.w * 0.28, b.h);
        g.fillStyle = 'rgba(255,255,255,.028)';
        for (let y = by + 18; y < h; y += 24) g.fillRect(b.x, y, b.w, 1);
        g.fillStyle = edge[L];
        g.fillRect(b.x, by, b.w, 1.2);
        g.fillRect(L === 1 ? b.x + b.w - 1.2 : b.x, by, 1.2, b.h);
        if (b.antenna) g.fillRect(b.x + b.w / 2 - 0.8, by - 26, 1.6, 26);
        for (const win of b.windows) {
          g.fillStyle = win.c;
          g.globalAlpha = win.on ? 0.34 + L * 0.16 : 0.07;
          g.fillRect(b.x + win.x, by + win.y, 5, 4);
        }
        g.globalAlpha = 1;
        if (b.sign || b.ad) { // the light a sign throws on its own wall
          const c = b.ad ? b.ad.c1 : b.sign!.c, cx = b.ad ? b.x + b.w / 2 : b.sign!.side < 0 ? b.x : b.x + b.w, cy = by + (b.ad ? b.ad.y + b.ad.h / 2 : b.sign!.y + 40);
          const R = 90, gl = g.createRadialGradient(cx, cy, 0, cx, cy, R);
          gl.addColorStop(0, hexA(c, 0.34));
          gl.addColorStop(1, hexA(c, 0));
          g.fillStyle = gl;
          g.fillRect(cx - R, cy - R, R * 2, R * 2);
        }
      }
      // haze pooling at the foot of the far towers
      if (L < 2) {
        g.globalCompositeOperation = 'source-atop';
        const hz = g.createLinearGradient(0, h * 0.62, 0, h);
        hz.addColorStop(0, 'rgba(120,40,130,0)');
        hz.addColorStop(1, L ? 'rgba(150,40,130,.42)' : 'rgba(190,60,150,.6)');
        g.fillStyle = hz;
        g.fillRect(-EDGE, 0, w + EDGE * 2, h);
      }
    }));
    // the street: wet asphalt smeared with the signs' colours
    const sh = h * 0.07;
    street = layer(w, sh, (g) => {
      g.fillStyle = '#07050f';
      g.fillRect(0, 0, w, sh);
      const smear = layer(w, sh, (q) => {
      for (let i = 0; i < w / 14; i++) {
        const x = rand(0, w), ww = rand(8, 46), gr = q.createLinearGradient(0, 0, 0, sh);
        const c = pick([cyan, magenta, magenta, yellow, '#7b2cff']);
        gr.addColorStop(0, hexA(c, rand(0.12, 0.42)));
        gr.addColorStop(1, hexA(c, 0));
        q.fillStyle = gr;
        q.fillRect(x, 0, ww, sh);
      }
      }, 0.08); // tiny, then stretched: soft edges
      put(g, smear);
      g.fillStyle = 'rgba(7,5,15,.5)';
      for (let y = 2; y < sh; y += rand(3, 7)) g.fillRect(0, y, w, 1.4); // ripples break the reflections up
      g.fillStyle = 'rgba(255,140,220,.35)';
      g.fillRect(0, 0, w, 1);
    });
    fog = haze(256, 80, 4, '#a03a98', 0.42, 0.85);
  };

  const drawSign = (ctx: CanvasRenderingContext2D, b: Building, bx: number, by: number, t: number) => {
    const sg = b.sign!;
    const flick = Math.sin(t * 13 + b.x) > -0.9 || Math.random() < 0.5;
    const size = 13 + b.layer * 2;
    const chars = [...sg.text];
    // a vertical sign hanging off the side of the building
    const sx = sg.side < 0 ? bx - size * 0.9 : bx + b.w + size * 0.1;
    const top = by + sg.y;
    const bh = chars.length * (size + 2) + 8;
    const key = sg.text + sg.c + size;
    let img = signs.get(key);
    if (!img) {
      img = layer(size + 46, bh + 40, (g) => {
        g.translate(23, 24);
        g.fillStyle = '#05040b';
        g.fillRect(-3, -4, size + 6, bh);
        g.shadowColor = sg.c;
        g.shadowBlur = 14;
        g.strokeStyle = g.fillStyle = sg.c;
        g.lineWidth = 1.2;
        g.strokeRect(-3, -4, size + 6, bh);
        g.font = `700 ${size}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'top';
        chars.forEach((ch, i) => g.fillText(ch, size / 2, i * (size + 2)));
      });
      signs.set(key, img);
    }
    ctx.globalAlpha = flick ? 0.95 : 0.35;
    put(ctx, img, sx - 23, top - 24);
  };

  const drawAd = (ctx: CanvasRenderingContext2D, b: Building, bx: number, by: number, t: number) => {
    const ad = b.ad!;
    const ax = bx + (b.w - ad.w) / 2, ay = by + ad.y;
    const slide = Math.floor((t + ad.seed) / 3.2) % ad.words.length;
    const intoSlide = ((t + ad.seed) % 3.2) / 3.2;
    const flick = intoSlide < 0.04 ? Math.random() < 0.5 : true; // stutters when it changes slide
    ctx.save();
    ctx.beginPath();
    ctx.rect(ax, ay, ad.w, ad.h);
    ctx.clip(); // nothing draws outside the screen
    // screen
    const g = ctx.createLinearGradient(ax, ay, ax + ad.w, ay + ad.h);
    g.addColorStop(0, ad.c1);
    g.addColorStop(1, '#0a0716');
    ctx.globalAlpha = flick ? 0.5 + b.layer * 0.12 : 0.15;
    ctx.fillStyle = g;
    ctx.fillRect(ax, ay, ad.w, ad.h);
    // scanlines
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = '#000';
    for (let y = ay; y < ay + ad.h; y += 3) ctx.fillRect(ax, y, ad.w, 1);
    // pulsing logo circle + the slide's word
    ctx.globalAlpha = flick ? 0.9 : 0.2;
    const pulse = 1 + Math.sin(t * 3 + ad.seed) * 0.08;
    ctx.fillStyle = ad.c2;
    ctx.beginPath();
    ctx.arc(ax + ad.h * 0.32, ay + ad.h * 0.45, ad.h * 0.2 * pulse, 0, Math.PI * 2);
    ctx.fill();
    const word = ad.words[slide];
    const room = ad.w - ad.h * 0.6 - 6;
    let fs = Math.min(ad.h * 0.32, 22);
    ctx.font = `800 ${fs}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    const tw = ctx.measureText(word).width;
    if (tw > room) {
      fs = Math.max(6, fs * (room / tw));
      ctx.font = `800 ${fs}px "Hiragino Sans", "Noto Sans JP", "Yu Gothic", sans-serif`;
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.fillText(word, ax + ad.h * 0.6, ay + ad.h * 0.45 + fs * 0.35);
    // ticker bar along the bottom
    ctx.globalAlpha = 0.7;
    ctx.fillStyle = ad.c2;
    ctx.fillRect(ax, ay + ad.h - 4, ad.w * ((t * 0.4 + ad.seed) % 1), 2);
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = ad.c2;
    ctx.lineWidth = 1;
    ctx.strokeRect(ax + 0.5, ay + 0.5, ad.w - 1, ad.h - 1);
    ctx.restore();
  };

  return {
    dev: { Rocket: () => (nextLaunch = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      build();
      paintCity();
      paintMoon();
      trail = [];
      rocket = null;
      rain = Array.from({ length: Math.min(160, Math.round((w * h) / 9000)) }, () => ({ x: rand(0, w), y: rand(0, h), l: rand(8, 18), s: rand(7, 13) }));
    },
    click(x, y, f) {
      // tap the rocket on its way up
      if (rocket) {
        const p = rocketAt(rocket.x0, f.t - rocket.t0);
        if (!p.done && Math.hypot(x - p.x, y - p.y) < 14 + 26 * p.size) badgeEvent('liftoff');
      }
      for (let i = 0; i < 9; i++) glitch.push({ x: x + rand(-130, 90), y: y + rand(-60, 60), w: rand(20, 120), h: rand(1, 6), c: pick([yellow, cyan, magenta]), life: rand(0.6, 1) });
      // traces: a bus of lines leaving left and right, stepping up or down as they go, like a circuit board's
      const lines = Array.from({ length: 12 }, (_, i) => {
        const side = i % 2 ? 1 : -1, row = Math.floor(i / 2) - 2.5;
        let px = x + side * (34 - Math.abs(row) * 4), py = y + row * 9, len = 0;
        const p: [number, number][] = [[px, py]];
        for (const [dx, dy] of [[rand(14, 40), 0], [Math.abs(row) * rand(8, 14), row * rand(8, 14)], [rand(24, 110), 0]]) {
          px += side * dx;
          py += Math.sign(dy) * Math.min(Math.abs(dy), dx); // never steeper than 45°
          len += Math.hypot(dx, Math.min(Math.abs(dy), dx));
          p.push([px, py]);
        }
        return { p, len };
      });
      hacks.push({ x, y, age: 0, c: pick([yellow, cyan, magenta]), lines, tag: Array.from({ length: 4 }, () => Math.floor(rand(0, 256)).toString(16).padStart(2, '0')).join(' ').toUpperCase() });
    },
    frame({ ctx, t, mouse: m }) {
      // the moon, barely moving with the cursor, then the rocket (both behind every tower)
      put(ctx, sky);
      if (moon) ctx.drawImage(moon, moonAt.x - moon.width / 2 - (m.active ? m.nx : 0) * 3, moonAt.y - moon.height / 2);
      drawRocket(ctx, t);
      // skyline layers (back to front), parallax with the cursor
      const nx = m.active ? m.nx : 0;
      for (let L = 0; L < 3; L++) {
        ctx.globalAlpha = 1;
        put(ctx, towers[L], -EDGE - nx * (L + 1) * 8);
        for (const b of buildings) {
          if (b.layer !== L) continue;
          const bx = b.x - nx * (L + 1) * 8, by = h - b.h;
          // someone turns a light on or off now and then
          if (b.blink) {
            ctx.globalAlpha = 0.5 + L * 0.15;
            for (const k of b.blink) if (Math.sin(t * 0.35 + k * 1.7) > 0) (ctx.fillStyle = b.windows[k].c), ctx.fillRect(bx + b.windows[k].x, by + b.windows[k].y, 5, 4);
          }
          if (b.antenna && Math.sin(t * 3 + b.x) > 0.3) drawGlow(ctx, bx + b.w / 2, by - 27, 1.6, magenta, 0.9);
          if (b.ad) drawAd(ctx, b, bx, by, t);
          if (b.sign) drawSign(ctx, b, bx, by, t);
        }
        drawHaze(ctx, fog, t * (5 + L * 5) + L * 300, h * 0.6, w * 1.4, h * 0.42, 0.3 - L * 0.07);
      }
      ctx.globalAlpha = 1;
      put(ctx, street, 0, h - h * 0.07);

      // flying cars / drones
      // sky traffic in lanes: each depth has its own lanes and speed
      if (cars.length < 10 && Math.random() < 0.045) {
        const layer = Math.floor(rand(0, 3));
        const lane = Math.floor(rand(0, 3));
        const dir = lane % 2 ? 1 : -1;
        const y = h * (0.14 + layer * 0.1 + lane * 0.07) + rand(-6, 6);
        cars.push({ x: dir > 0 ? -40 : w + 40, y, vx: dir * rand(1.6, 3.4) * (1 + layer * 0.6), layer, c: pick([cyan, magenta, yellow]) });
      }
      for (let i = cars.length - 1; i >= 0; i--) {
        const c = cars[i];
        c.x += c.vx;
        c.y += Math.sin(t * 2 + i) * 0.2;
        const s = 0.34 + c.layer * 0.23, d = Math.sign(c.vx);
        drawStreak(ctx, c.x - d * 20 * s, c.y - 1, d, 0, 90 * s + 30, 1.5 * s + 0.4, '#ff3b5c', 0.55);
        drawGlow(ctx, c.x, c.y + 8 * s, 5 * s, c.c, 0.4);
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.scale(d * s, s);
        ctx.globalAlpha = 0.8 + c.layer * 0.1;
        ctx.drawImage(avArt(c.c), -30, -12, 60, 26);
        ctx.restore();
        drawStreak(ctx, c.x + d * (26 + 50) * s, c.y + 1, d, 0.05, 56 * s, 1.6 * s, '#e8f6ff', 0.4);
        drawGlow(ctx, c.x + d * 25 * s, c.y, 1.9 * s, '#ffffff', 0.9);
        if (c.x < -120 || c.x > w + 120) cars.splice(i, 1);
      }

      // rain
      ctx.strokeStyle = 'rgba(160,220,255,0.35)';
      ctx.lineWidth = 1;
      ctx.globalAlpha = 1;
      ctx.beginPath();
      for (const r of rain) {
        r.y += r.s;
        r.x -= r.s * 0.25;
        if (r.y > h) {
          if (Math.random() < 0.3) splashes.push(bit({ x: r.x, y: h - 2, vx: rand(-1, 1), vy: rand(-2, -0.5), decay: 0.06, r: 1, c: cyan }));
          r.y = rand(-40, 0);
          r.x = rand(0, w + 100);
        }
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x + r.l * 0.25, r.y - r.l);
      }
      ctx.stroke();
      splashes = stepBits(splashes, 0.15, 0.98);
      for (const s of splashes) {
        ctx.globalAlpha = s.life;
        ctx.fillStyle = s.c;
        ctx.fillRect(s.x, s.y, 1.5, 1.5);
      }

      // holographic scanner + glitch slices around the cursor
      if (m.active) {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = cyan;
        ctx.lineWidth = 1;
        const rr = 34 + Math.sin(t * 4) * 3;
        ctx.beginPath();
        ctx.arc(m.x, m.y, rr, t * 2, t * 2 + Math.PI * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(m.x, m.y, rr + 8, -t * 3, -t * 3 + Math.PI * 0.6);
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = cyan;
        ctx.fillRect(m.x - 60, m.y + Math.sin(t * 6) * 30, 120, 1);
        if (Math.hypot(m.vx, m.vy) > 3 && Math.random() < 0.4) glitch.push({ x: m.x + rand(-40, 40), y: m.y + rand(-30, 30), w: rand(10, 70), h: rand(1, 5), c: pick([cyan, magenta]), life: 0.6 });
      }
      for (let i = glitch.length - 1; i >= 0; i--) {
        const g = glitch[i];
        g.life -= 0.04;
        g.x += rand(-6, 6);
        ctx.globalAlpha = Math.max(0, g.life) * 0.8;
        ctx.fillStyle = g.c;
        ctx.fillRect(g.x, g.y, g.w, g.h);
        if (g.life <= 0) glitch.splice(i, 1);
      }
      // the click's hack: traces run out, a data packet at each head leaving a node where it stops; the reticle snaps shut
      for (const k of hacks) {
        k.age += 1 / 60;
        const run = Math.min(1, k.age / 0.38), e = 1 - (1 - run) ** 3, fade = Math.max(0, Math.min(1, (0.95 - k.age) / 0.4));
        ctx.strokeStyle = k.c;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = fade * 0.9;
        ctx.beginPath();
        const heads: [number, number][] = [];
        for (const l of k.lines) {
          let left = l.len * e;
          ctx.moveTo(l.p[0][0], l.p[0][1]);
          for (let q = 1; q < l.p.length && left > 0; q++) {
            const [x0, y0] = l.p[q - 1], [x1, y1] = l.p[q], d = Math.hypot(x1 - x0, y1 - y0), f = Math.min(1, left / d);
            ctx.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
            if (left <= d || q === l.p.length - 1) heads.push([x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]);
            left -= d;
          }
        }
        ctx.stroke();
        for (const [hx, hy] of heads) {
          drawGlow(ctx, hx, hy, run < 1 ? 2.6 : 1.6, k.c, fade);
          ctx.globalAlpha = fade;
          ctx.fillStyle = '#fff';
          ctx.fillRect(hx - 1.5, hy - 1.5, 3, 3);
        }
        drawRing(ctx, k.x, k.y, 20 + (1 - (1 - Math.min(1, k.age / 0.6)) ** 3) * 120, k.c, Math.max(0, 1 - k.age / 0.6) * 0.5);
        // a hexagon turning into place, and brackets
        const q = Math.min(1, k.age / 0.2), R = 58 - 34 * (1 - (1 - q) ** 3), rot = (1 - q) * 1.4;
        for (const [ox, col] of [[-2, cyan], [2, magenta], [0, '#ffffff']] as const) {
          if (ox && k.age > 0.3) continue; // colours split apart as it lands, then join
          ctx.globalAlpha = fade * (ox ? 0.7 : 1);
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = rot + (i / 6) * Math.PI * 2, a1 = a + Math.PI / 3;
            ctx.moveTo(k.x + ox + Math.cos(a) * R, k.y + Math.sin(a) * R);
            ctx.lineTo(k.x + ox + Math.cos(a1) * R, k.y + Math.sin(a1) * R);
          }
          ctx.stroke();
        }
        ctx.fillStyle = k.c;
        ctx.font = '600 10px ui-monospace, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(k.tag.slice(0, Math.floor(k.age * 40)), k.x - 33, k.y - 46);
      }
      hacks = hacks.filter((k) => k.age < 0.95);
      ctx.globalAlpha = 1;
    },
  };
}
