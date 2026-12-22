/**
 * Ragnarök: a frozen Norse forest (cold blues, snow, blood red accents, frost-blue runes).
 * - snowy pines fading into pale blue mist, huge near trunks at the sides, shafts of pale light, drifting mist
 * - undead warriors (draugr) lean out from behind trunks now and then: horned helm, glowing orange eyes. They
 *   look around and slip back; get close with the cursor and they duck away fast
 * - snow falls (the cursor stirs it); runestones glow frost blue
 * - click: a frost axe spins in, bites into the spot with frost cracks and flies back to the thrower's hand;
 *   hit a lurking draugr and it bursts into ash
 */
import { badgeCount, bit, drawGlow, drawRing, drawStreak, drawHaze, haze, layer, pick, put, rand, stepBits, type Bit, type Effect, type Layer, spruce } from './kit';

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

interface Trunk { x: number; w: number; layer: number }
/** the draugr's top and bottom (local px from its head), for crumbling it away */
const CRUMBLE_TOP = -50, CRUMBLE_BOT = 160;
interface Draugr { trunk: Trunk; side: number; t: number; out: number; state: 'in' | 'peek' | 'back' | 'flee'; hold: number; dead: boolean; startle: number; /** 0 alive; then 0 → 1 as it crumbles to ash */ die: number }

export default function norse(colors: string[]): Effect {
  const [, frost] = colors; // colors[0] (blood red) is the page accent
  let w = 0, h = 0;
  let back: Layer | null = null, front: Layer | null = null, runeImg: Layer[] = [];
  let trunks: Trunk[] = [];
  let motes: { x: number; y: number; vx: number; vy: number; r: number; ember: boolean; seed: number }[] = [];
  let mist: HTMLCanvasElement | null = null;
  let stones: { x: number; w: number; h: number; runes: string[]; seed: number }[] = [];
  let draugr: Draugr | null = null;
  // his lean in/out: sine ease-in-out on the 0..1 progress, so he speeds up and settles instead of sliding
  const easeOut = (p: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, p)));
  let nextDraugr = rand(3, 6);
  let bits: Bit[] = [];
  // rime glitter: a few tiny ice glints drop off the moving cursor and twinkle out
  let glints: { x: number; y: number; vy: number; life: number; ph: number }[] = [];
  let axe: { phase: 'in' | 'stuck' | 'back'; t: number; sx: number; sy: number; tx: number; ty: number; x: number; y: number; rot: number; end: number; spin: number; hx: number; hy: number; trail: { x: number; y: number; rot: number }[] } | null = null;
  // cracks: jagged lines that grow out from the hit over a moment, then melt; plus a frost ring that spreads
  let frostMarks: { x: number; y: number; life: number; age: number; lines: [number, number][][]; ice: { an: number; len: number; wd: number; wait: number }[] }[] = [];
  const ground = () => h - Math.max(30, h * 0.06);

  /** Sky, misty far forest and the mid forest (static). */
  const buildBack = () => {
    back = layer(w, h, () => {});
    const g = back.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0c1828');
    sky.addColorStop(0.5, '#38566f');
    sky.addColorStop(0.85, '#8fabc0');
    sky.addColorStop(1, '#a9bfd0');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // a pale, low winter sun through the trees
    const sun = g.createRadialGradient(w * 0.62, h * 0.4, 0, w * 0.62, h * 0.4, h * 0.5);
    sun.addColorStop(0, 'rgba(225,240,255,0.3)');
    sun.addColorStop(1, 'rgba(225,240,255,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    // far pines (pale in the mist), then mid pines (darker)
    const rows: [string, number, number, number, number, string, number, number][] = [ // colour, how many, heights, snow and its colour, lift, mist after
      ['#7d9ab0', w / 16, 0.22, 0.4, 0, '', 0.075, 0.55], ['#54748c', w / 26, 0.34, 0.54, 0.12, '#a9c1d2', 0.045, 0.48], ['#2f4a60', w / 46, 0.46, 0.7, 0.3, '#a3bccd', 0.02, 0.36], ['#1a2c3b', w / 100, 0.6, 0.86, 0.45, '#c3d7e5', -0.01, 0.14],
    ];
    for (const [color, count, lo, hi, snow, snowCol, lift, fogA] of rows) {
      for (let i = 0; i < count; i++) spruce(g, (w * (i + rand(-0.4, 0.9))) / count, ground() - h * lift, h * rand(lo, hi), color, snow, snowCol);
      const m = g.createLinearGradient(0, h * 0.35, 0, ground());
      m.addColorStop(0, 'rgba(196,218,234,0)');
      m.addColorStop(1, `rgba(196,218,234,${fogA})`);
      g.fillStyle = m;
      g.fillRect(0, h * 0.35, w, h);
    }
    // shafts of light coming down through the canopy
    for (const fx of [0.3, 0.44, 0.62]) {
      const lg = g.createLinearGradient(w * fx, 0, w * fx + 120, h * 0.85);
      lg.addColorStop(0, 'rgba(230,242,255,.13)');
      lg.addColorStop(1, 'rgba(230,242,255,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.moveTo(w * fx - 20, 0);
      g.lineTo(w * fx + 26, 0);
      g.lineTo(w * fx + 190, h * 0.9);
      g.lineTo(w * fx + 80, h * 0.9);
      g.fill();
    }
    // snow on the ground: drifts, blue in their hollows
    const gy = ground();
    for (const [dy, c1, c2, f] of [[-h * 0.035, '#b9cfe0', '#9db7cc', 0.006], [-4, '#e6f0f8', '#aec6da', 0.009]] as [number, string, string, number][]) {
      const s = g.createLinearGradient(0, gy + dy - 10, 0, h);
      s.addColorStop(0, c1);
      s.addColorStop(1, c2);
      g.fillStyle = s;
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, gy + dy + Math.sin(x * f + dy) * 7 + Math.sin(x * f * 2.6) * 3);
      g.lineTo(w, h);
      g.fill();
    }
    g.strokeStyle = 'rgba(38,54,68,.7)'; // dry stalks poking through
    for (let i = 0; i < w / 26; i++) {
      const x = rand(0, w), y = gy + rand(0, 14), n = 2 + Math.floor(rand(0, 3));
      g.lineWidth = rand(0.7, 1.3);
      for (let q = 0; q < n; q++) {
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + rand(-3, 3), y - 10, x + rand(-12, 12), y - rand(12, 26));
        g.stroke();
      }
    }
  };

  /** The near trunks and the runestones (drawn over the draugr), and each stone's glowing runes. */
  const buildFront = () => {
    const gy = ground();
    front = layer(w, h, (g) => {
      for (const tr of trunks) {
        const x0 = tr.x - tr.w / 2;
        const tg = g.createLinearGradient(x0, 0, x0 + tr.w, 0);
        for (const [k, c] of [[0, '#0b1219'], [0.16, '#1c2934'], [0.38, '#33444f'], [0.62, '#1d2932'], [1, '#070c11']] as [number, string][]) tg.addColorStop(k, c);
        g.fillStyle = tg;
        g.beginPath(); // flaring into its roots
        g.moveTo(x0, 0);
        g.lineTo(x0, gy - 60);
        g.quadraticCurveTo(x0, gy - 8, x0 - tr.w * 0.3, gy + 8);
        g.lineTo(x0 + tr.w * 1.3, gy + 8);
        g.quadraticCurveTo(x0 + tr.w, gy - 8, x0 + tr.w, gy - 60);
        g.lineTo(x0 + tr.w, 0);
        g.fill();
        g.save();
        g.beginPath();
        g.rect(x0, 0, tr.w, gy + 8);
        g.clip();
        // bark: long broken plates, dark cracks beside catching edges
        for (let i = 0; i < tr.w * 3.2; i++) {
          const x = x0 + rand(0, tr.w), y = rand(-40, gy), l = rand(18, 90), b = rand(-4, 4);
          g.lineWidth = rand(0.7, 2.6);
          g.strokeStyle = i % 3 ? `rgba(4,8,12,${rand(0.25, 0.7)})` : `rgba(150,182,204,${rand(0.05, 0.2)})`;
          g.beginPath();
          g.moveTo(x, y);
          g.quadraticCurveTo(x + b, y + l * 0.5, x + b * 0.3, y + l);
          g.stroke();
        }
        for (let i = 0; i < 2 + tr.layer * 2; i++) { // knots
          const x = x0 + tr.w * rand(0.25, 0.75), y = rand(h * 0.1, gy * 0.85), r = tr.w * rand(0.06, 0.11);
          for (let q = 3; q > 0; q--) {
            g.strokeStyle = q === 1 ? '#05090d' : 'rgba(5,9,13,.55)';
            g.lineWidth = 2;
            g.beginPath();
            g.ellipse(x, y, (r * q) / 2.2, (r * q) / 1.4, 0.1, 0, Math.PI * 2);
            g.stroke();
          }
        }
        // snow blown onto the windward side
        for (let y = 0; y < gy; y += rand(10, 26)) {
          g.fillStyle = `rgba(226,240,250,${rand(0.3, 0.8)})`;
          g.beginPath();
          g.ellipse(x0 + rand(0, tr.w * 0.05), y, rand(2, tr.w * 0.09), rand(6, 22), 0, 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        const sn = g.createLinearGradient(0, gy - 14, 0, gy + 16);
        sn.addColorStop(0, '#f2f8fd');
        sn.addColorStop(1, '#bfd3e3');
        g.fillStyle = sn;
        g.beginPath();
        g.ellipse(tr.x, gy + 10, tr.w * 0.95, 22, 0, Math.PI, 0);
        g.fill();
      }
      for (const st of stones) {
        const top = gy - st.h, x0 = st.x - st.w / 2;
        const sg = g.createLinearGradient(x0, 0, x0 + st.w, 0);
        sg.addColorStop(0, '#51697c');
        sg.addColorStop(0.3, '#364b5b');
        sg.addColorStop(1, '#16222c');
        g.fillStyle = sg;
        g.beginPath();
        g.moveTo(x0 - 2, gy + 8);
        g.lineTo(x0 + 3, top + st.w * 0.34);
        g.quadraticCurveTo(st.x - st.w * 0.1, top - st.w * 0.2, x0 + st.w * 0.8, top + st.w * 0.12);
        g.lineTo(x0 + st.w - 1, top + st.w * 0.5);
        g.lineTo(x0 + st.w + 2, gy + 8);
        g.closePath();
        g.fill();
        g.save();
        g.clip();
        for (let i = 0; i < 70; i++) {
          g.fillStyle = i % 2 ? 'rgba(0,0,0,.16)' : 'rgba(190,215,232,.09)';
          g.beginPath();
          g.ellipse(x0 + rand(0, st.w), rand(top, gy), rand(1, 7), rand(1, 4), rand(0, 3), 0, Math.PI * 2);
          g.fill();
        }
        g.restore();
        g.fillStyle = '#eaf4fb'; // a cap of snow, and a drift at its foot
        g.beginPath();
        g.moveTo(x0 + 2, top + st.w * 0.36);
        g.quadraticCurveTo(st.x - st.w * 0.1, top - st.w * 0.32, x0 + st.w * 0.86, top + st.w * 0.14);
        g.quadraticCurveTo(st.x + st.w * 0.1, top + st.w * 0.12, x0 + 2, top + st.w * 0.36);
        g.fill();
        g.beginPath();
        g.ellipse(st.x, gy + 9, st.w * 0.85, 11, 0, Math.PI, 0);
        g.fill();
      }
    });
    runeImg = stones.map((st) => layer(st.w + 40, st.h + 40, (g) => {
      g.translate(20, 20);
      g.font = `${Math.round(st.w * 0.42)}px "Segoe UI Historic", "Noto Sans Runic", serif`;
      g.textAlign = 'center';
      g.fillStyle = frost;
      g.shadowColor = frost;
      g.shadowBlur = 14;
      for (let k = 0; k < 2; k++) st.runes.forEach((r, i) => g.fillText(r, st.w / 2, st.w * 0.75 + i * st.w * 0.48));
    }));
  };

  /** A draugr leaning out from one side of a trunk: a hunched, cloaked corpse-warrior with a fur mantle, a notched
   *  sword over its shoulder, a horned helm over a gaunt face, glowing eyes, frosty breath. Mostly silhouette, with a
   *  cold rim of moonlight along its outer edge so the shapes read against the dark trees. */
  const drawDraugr = (ctx: CanvasRenderingContext2D, d: Draugr, t: number) => {
    const tr = d.trunk;
    const s = Math.max(0.8, Math.min(1.5, h / 650)) * (tr.layer ? 1.1 : 0.85);
    const edge = tr.x + d.side * tr.w / 2;
    const x = edge + d.side * (easeOut(d.out) * 68 - 52) * s + (d.die ? Math.sin(d.die * 90) * 2 * (1 - d.die) : 0); // starts wholly hidden behind the trunk (its sword reaches 45 px out)
    const y = ground() - 150 * s;
    const dark = '#0a0e11', mid = '#151d22', rim = 'rgba(170,215,240,.6)';
    ctx.save();
    // clip so it only appears on its side of the trunk (it's *behind* the tree)
    ctx.beginPath();
    if (d.side > 0) ctx.rect(edge, 0, w, h);
    else ctx.rect(0, 0, edge, h);
    ctx.clip();
    ctx.translate(x, y);
    ctx.scale(d.side, 1);
    ctx.scale(s, s);
    // crumbling: everything above the line is already ash
    if (d.die) {
      ctx.beginPath();
      ctx.rect(-120, CRUMBLE_TOP + d.die * (CRUMBLE_BOT - CRUMBLE_TOP), 260, 400);
      ctx.clip();
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const breathe = Math.sin(t * 1.6) * 1.2;
    // a notched old sword slung over the shoulder, behind the body
    ctx.fillStyle = '#1c2429';
    ctx.beginPath();
    ctx.moveTo(-2, 70);
    ctx.lineTo(30, -30);
    ctx.lineTo(36, -27);
    ctx.lineTo(31, -12);
    ctx.lineTo(27, -13);
    ctx.lineTo(25, -4);
    ctx.lineTo(5, 74);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(36, -27);
    ctx.lineTo(31, -12);
    ctx.moveTo(25, -4);
    ctx.lineTo(12, 40);
    ctx.stroke();
    ctx.fillStyle = '#2a2018'; // the crossguard and grip
    ctx.fillRect(-6, 62, 16, 4);
    // the body: a hunched, cloaked back and a shoulder
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(-40, 34);
    ctx.quadraticCurveTo(-32, 12 + breathe, -8, 12 + breathe);
    ctx.quadraticCurveTo(16, 12 + breathe, 24, 36);
    ctx.quadraticCurveTo(32, 66, 27, 104);
    ctx.lineTo(22, 150);
    ctx.lineTo(-44, 150);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(2, 13 + breathe);
    ctx.quadraticCurveTo(16, 12 + breathe, 24, 36);
    ctx.quadraticCurveTo(32, 66, 27, 104);
    ctx.stroke();
    // a ragged fur mantle over the shoulders
    ctx.fillStyle = mid;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * (1.08 + (i / 14) * 0.95), r = i % 2 ? 26 : 34;
      const px = -6 + Math.cos(a) * r * 1.15, py = 42 + breathe + Math.sin(a) * r * 0.8;
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    }
    ctx.lineTo(-6, 52);
    ctx.closePath();
    ctx.fill();
    // a bony arm reaching out of hiding, claws slowly flexing
    const reach = Math.sin(t * 0.9) * 3;
    ctx.strokeStyle = dark;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(20, 56);
    ctx.quadraticCurveTo(34, 76, 42 + reach, 96);
    ctx.stroke();
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(25, 56);
    ctx.quadraticCurveTo(38, 74, 46 + reach, 93);
    ctx.stroke();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.2;
    const curl = 0.5 + Math.sin(t * 1.7) * 0.35;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(42 + reach, 97);
      ctx.quadraticCurveTo(46 + reach + k * 3, 104, 44 + reach + k * 4 - curl * 4, 110 + curl * 2);
      ctx.stroke();
    }
    // the head, tilting as it looks around
    ctx.rotate(Math.sin(t * 1.3) * 0.08);
    // gaunt face under the helm: hollow cheeks, a hanging jaw with a few teeth
    ctx.fillStyle = '#19222a';
    ctx.beginPath();
    ctx.ellipse(1, 3, 12.5, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.ellipse(-5, 6, 3.5, 5, 0.2, 0, Math.PI * 2);
    ctx.ellipse(8, 6, 3.5, 5, -0.2, 0, Math.PI * 2);
    ctx.fill();
    const jaw = 3 + Math.max(0, Math.sin(t * 0.7)) * 3;
    ctx.beginPath();
    ctx.moveTo(-6, 12);
    ctx.quadraticCurveTo(1, 16 + jaw, 9, 12);
    ctx.lineTo(9, 15);
    ctx.quadraticCurveTo(1, 20 + jaw, -6, 15);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(160,178,186,.55)';
    for (const tx of [-3, 0, 3, 6]) ctx.fillRect(tx, 12.5, 1.4, 2);
    // a cheekbone catching the moonlight
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(1, 3, 12.5, -0.5, 0.9);
    ctx.stroke();
    // the helm: a dome, a riveted rim band and a nose guard
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(1, -3, 16, Math.PI, 0);
    ctx.lineTo(17, -1);
    ctx.lineTo(-15, -1);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(-1, -3, 4, 12);
    ctx.fillStyle = 'rgba(150,190,210,.35)';
    for (const rx of [-11, -5, 7, 13]) ctx.fillRect(rx, -3, 1.4, 1.4);
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(1, -3, 16, -1.2, -0.05);
    ctx.stroke();
    // two horns: tapering, curving up and out, with a few ridges
    for (const hx of [-1, 1]) {
      ctx.fillStyle = dark;
      ctx.beginPath();
      ctx.moveTo(1 + hx * 11, -12);
      ctx.quadraticCurveTo(1 + hx * 34, -16, 1 + hx * 25, -46);
      ctx.quadraticCurveTo(1 + hx * 25, -24, 1 + hx * 8, -6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,190,210,.28)';
      ctx.lineWidth = 1;
      for (let k = 1; k <= 3; k++) {
        const f = k / 4.5;
        ctx.beginPath();
        ctx.moveTo(1 + hx * (11 + f * 16), -12 - f * 14);
        ctx.lineTo(1 + hx * (8 + f * 14), -8 - f * 16);
        ctx.stroke();
      }
      if (hx > 0) {
        ctx.strokeStyle = rim;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(12, -12);
        ctx.quadraticCurveTo(35, -16, 26, -46);
        ctx.stroke();
      }
    }
    // a ragged beard and strands of hair, swaying
    ctx.strokeStyle = '#0d1317';
    ctx.lineWidth = 1.8;
    for (let k = -3; k <= 3; k++) {
      const len = 16 + ((k * 7 + 21) % 5) * 3;
      ctx.beginPath();
      ctx.moveTo(1 + k * 3.5, 17);
      ctx.quadraticCurveTo(1 + k * 4, 17 + len * 0.6, 1 + k * 4.5 + Math.sin(t * 2 + k) * 2.5, 17 + len);
      ctx.stroke();
    }
    // frosty breath, a puff every couple of seconds
    const ph = (t * 0.45) % 1;
    if (ph < 0.6) {
      for (let k = 0; k < 3; k++) {
        const q = ph / 0.6;
        ctx.fillStyle = `rgba(215,235,250,${(1 - q) * 0.16})`;
        ctx.beginPath();
        ctx.arc(12 + q * 22 + k * 5, 14 - q * 10 - k * 2, 3 + q * 7 + k * 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // glowing eyes deep in the sockets (they flare when something startles it)
    const glow = Math.min(1, (0.72 + Math.sin(t * 9) * 0.12) * (1 + d.startle * 0.6));
    ctx.fillStyle = `rgba(255,150,40,${glow})`;
    for (const ex of [-5, 8]) {
      ctx.beginPath();
      ctx.ellipse(ex, 4.5, 2.6, 1.5, ex < 0 ? 0.15 : -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ex of [-5, 8]) drawGlow(ctx, ex, 4.5, 1.25, '#ff8a1e', glow * 0.7);
    ctx.globalAlpha = 1;
    ctx.fillStyle = `rgba(255,230,170,${glow})`;
    for (const ex of [-5, 8]) ctx.fillRect(ex - 0.6, 4, 1.2, 1);
    ctx.restore();
  };

  /** Jagged crack lines out from a hit: a few long ones with a side branch each, and short ones between. */
  const cracks = (x: number, y: number) => {
    const out: [number, number][][] = [];
    const line = (x0: number, y0: number, an: number, len: number, steps: number) => {
      const pts: [number, number][] = [[x0, y0]];
      let cx = x0, cy = y0;
      for (let j = 0; j < steps; j++) {
        an += rand(-0.45, 0.45);
        cx += Math.cos(an) * len / steps;
        cy += Math.sin(an) * len / steps;
        pts.push([cx, cy]);
      }
      out.push(pts);
      return { pts, an };
    };
    const n = 6 + Math.floor(rand(0, 3));
    for (let i = 0; i < n; i++) {
      const an = (i / n) * Math.PI * 2 + rand(-0.3, 0.3);
      const long = i % 2 === 0;
      const l = line(x, y, an, long ? rand(45, 80) : rand(14, 28), long ? 6 : 2);
      if (long) {
        const at = l.pts[3];
        line(at[0], at[1], l.an + rand(0.5, 1) * (Math.random() < 0.5 ? -1 : 1), rand(14, 26), 3);
      }
    }
    return out;
  };

  /** A bearded axe, drawn around its centre of spin. Painted once: a rune-cut blade, frost burning along its edge. */
  let axeImg: Layer | null = null;
  const paintAxe = () => layer(84, 104, (g) => {
    g.translate(38, 40);
    const wood = g.createLinearGradient(-3, 0, 3, 0);
    wood.addColorStop(0, '#3a2416');
    wood.addColorStop(0.5, '#8a5c38');
    wood.addColorStop(1, '#40281a');
    g.fillStyle = wood;
    g.fillRect(-3, -14, 6, 62);
    g.fillStyle = '#241510';
    for (let i = 0; i < 6; i++) g.fillRect(-3.6, 24 + i * 3.6, 7.2, 1.8); // leather wrap
    g.fillStyle = '#9fb3c0';
    g.beginPath(), g.arc(0, 49, 4, 0, Math.PI * 2), g.fill();
    g.fillStyle = '#5f707c';
    g.fillRect(-5, -17, 10, 4), g.fillRect(-5, 3, 10, 3);
    const edge = () => {
      g.beginPath();
      g.moveTo(-6, -13);
      g.lineTo(3, -13);
      g.quadraticCurveTo(12, -15, 21, -27);
      g.quadraticCurveTo(32, -4, 24, 24); // the edge, and the beard hanging below it
      g.quadraticCurveTo(18, 10, 3, 3);
      g.lineTo(-6, 2);
      g.closePath();
    };
    const steel = g.createLinearGradient(-6, -10, 28, 4);
    steel.addColorStop(0, '#4c5b68');
    steel.addColorStop(0.55, '#8fa3b2');
    steel.addColorStop(0.8, '#dbe8f0');
    steel.addColorStop(1, '#ffffff');
    edge();
    g.fillStyle = steel;
    g.fill();
    g.strokeStyle = '#1b2832';
    g.lineWidth = 1;
    g.stroke();
    // runes cut in the cheek, glowing
    g.shadowColor = frost;
    g.shadowBlur = 16;
    g.strokeStyle = '#d8f6ff';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(4, -9), g.lineTo(4, 0), g.moveTo(4, -9), g.lineTo(8, -6), g.lineTo(4, -4);
    g.moveTo(13, -12), g.lineTo(13, 3), g.moveTo(10, -7), g.lineTo(13, -10), g.lineTo(16, -7);
    g.stroke();
    // frost along the edge
    g.shadowBlur = 26;
    g.strokeStyle = frost;
    g.lineWidth = 3;
    for (let i = 0; i < 2; i++) g.beginPath(), g.moveTo(21, -27), g.quadraticCurveTo(32, -4, 24, 24), g.stroke();
    g.shadowBlur = 0;
    g.strokeStyle = '#ffffff';
    g.lineWidth = 1.1;
    g.stroke();
  }, 2.5);
  const drawAxe = (ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, s: number, dir: number) => {
    axeImg ??= paintAxe();
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(dir, 1); // the blade leads, whichever side it was thrown from
    ctx.drawImage(axeImg, -38 * s, -40 * s, 84 * s, 104 * s);
    ctx.restore();
  };

  const draugrHead = (d: Draugr) => {
    const s = Math.max(0.8, Math.min(1.5, h / 650)) * (d.trunk.layer ? 1.1 : 0.85);
    const edge = d.trunk.x + d.side * d.trunk.w / 2;
    return { x: edge + d.side * (easeOut(d.out) * 68 - 52) * s, y: ground() - 150 * s, s };
  };

  return {
    dev: { Draugr: () => (nextDraugr = 0) },
    resize(nw, nh) {
      w = nw;
      h = nh;
      buildBack();
      // near trunks: big ones at the sides, a couple of thinner ones in between (draugr hide behind these)
      const p = h > w;
      trunks = (p ? [[0.04, 0.16, 1], [0.95, 0.15, 1], [0.5, 0.07, 0]] : [[0.05, 0.1, 1], [0.94, 0.1, 1], [0.27, 0.05, 0], [0.73, 0.05, 0]])
        .map(([fx, fw, layer]) => ({ x: w * fx, w: Math.max(26, w * fw), layer }));
      motes = Array.from({ length: Math.min(90, Math.round((w * h) / 14000)) }, () => ({
        x: rand(0, w), y: rand(0, h), vx: rand(-0.2, 0.2), vy: rand(0.15, 0.5), r: rand(0.8, 2), ember: Math.random() < 0.4, seed: rand(0, 10),
      }));
      mist = haze(256, 72, 3, '#d3e4f1', 0.42, 0.85);
      const sw = Math.max(30, Math.min(54, w * 0.045));
      stones = [
        { x: w * (p ? 0.22 : 0.17), w: sw, h: sw * 2.2, runes: Array.from({ length: 4 }, () => pick([...RUNES])), seed: 1 },
        { x: w * (p ? 0.8 : 0.84), w: sw * 0.85, h: sw * 1.8, runes: Array.from({ length: 3 }, () => pick([...RUNES])), seed: 4 },
      ];
      buildFront();
    },
    click(x, y) {
      const fromLeft = x > w / 2;
      const sx = fromLeft ? -60 : w + 60, sy = h * 0.75;
      const spin = fromLeft ? 1 : -1;
      // lands blade-first, tilted towards where it came from; spins about 2½ turns on the way
      // the blade's edge (not the axe's centre) bites the spot clicked
      const end = 0.5 * spin, sc = Math.max(0.9, Math.min(1.4, w / 700));
      const ex = 27 * sc * spin, ey = -3 * sc;
      const tx = x - (ex * Math.cos(end) - ey * Math.sin(end)), ty = y - (ex * Math.sin(end) + ey * Math.cos(end));
      axe = { phase: 'in', t: 0, sx, sy, tx, ty, x: sx, y: sy, rot: 0, end, spin, hx: x, hy: y, trail: [] };
    },
    frame({ ctx, t, mouse: m }) {
      put(ctx, back);
      drawHaze(ctx, mist, t * 9, h * 0.5, w * 1.3, h * 0.45, 0.5);

      // draugr: pick a trunk, lean out, look around, slip back (or flee from the cursor)
      nextDraugr -= 1 / 60;
      if (!draugr && nextDraugr <= 0) {
        const tr = pick(trunks.filter((q) => q.x > 20 && q.x < w - 20));
        const side = tr.x < w * 0.3 ? 1 : tr.x > w * 0.7 ? -1 : Math.random() < 0.5 ? 1 : -1;
        draugr = { trunk: tr, side, t: 0, out: 0, state: 'in', hold: rand(3.5, 6), dead: false, startle: 0, die: 0 };
        nextDraugr = rand(4, 8);
      }
      if (draugr) {
        const d = draugr;
        d.t += 1 / 60;
        const hd = draugrHead(d);
        if (d.die) {
          // struck: it stiffens, then crumbles from the helm down, ash falling and embers rising off the line;
          // the eyes hang in the air a moment after the head has gone
          d.die = Math.min(1, d.die + 1 / 60 / 1.4);
          const cy = hd.y + (CRUMBLE_TOP + d.die * (CRUMBLE_BOT - CRUMBLE_TOP)) * hd.s;
          for (let i = 0; i < 5; i++) {
            const ember = Math.random() < 0.3;
            bits.push(bit({ x: hd.x + rand(-26, 26) * hd.s, y: cy + rand(-3, 3), vx: rand(-0.6, 0.9), vy: ember ? rand(-1.6, -0.6) : rand(-0.4, 0.6), decay: rand(0.008, 0.02), r: rand(1, 2.6), c: ember ? '#ff8a1e' : pick(['#3a3f3c', '#565c58', '#7d8480']) }));
          }
          const eyes = Math.max(0, 1 - Math.max(0, d.die - 0.25) * 2.2);
          if (eyes > 0 && d.die > 0.12) {
            ctx.fillStyle = `rgba(255,140,40,${eyes})`;
            for (const ex of [-5, 8]) ctx.fillRect(hd.x + d.side * ex * hd.s - 1.5 * hd.s, hd.y + 4.5 * hd.s - hd.s - (d.die - 0.12) * 14, 3 * hd.s, 1.8 * hd.s);
          }
          drawDraugr(ctx, d, t);
          if (d.die >= 1) draugr = null;
        } else {
        // the cursor startles him, but he's slow: he freezes for a moment, then shuffles back,
        // which leaves time for an axe throw (0.45 s in the air) to land
        if (d.state !== 'flee' && m.active && Math.hypot(m.x - hd.x, m.y - hd.y) < 110) d.startle += 1 / 60;
        if (d.state !== 'flee' && d.startle > 0.6) d.state = 'flee';
        if (d.state === 'in') {
          d.out = Math.min(1, d.out + 0.006);
          if (d.out >= 1) d.state = 'peek';
        } else if (d.state === 'peek') {
          d.hold -= 1 / 60;
          if (d.hold <= 0) d.state = 'back';
        } else {
          d.out -= d.state === 'flee' ? 0.014 : 0.007;
          if (d.out <= 0) draugr = null;
        }
        if (draugr) drawDraugr(ctx, d, t);
        }
      }

      // the near trunks go over the draugr, so he's behind the trees
      put(ctx, front);
      stones.forEach((st, i) => {
        ctx.globalAlpha = Math.min(1, 0.5 + Math.sin(t * 1.5 + st.seed) * 0.3 + (m.active && Math.abs(m.x - st.x) < 120 ? 0.4 : 0));
        put(ctx, runeImg[i], st.x - st.w / 2 - 20, ground() - st.h - 20);
      });
      drawHaze(ctx, mist, -t * 16, h * 0.78, w * 1.6, h * 0.26, 0.4); // and mist creeping round their feet
      ctx.globalAlpha = 1;

      // embers rise, ash falls; the cursor stirs them
      for (const f of motes) {
        const near = m.active ? Math.max(0, 1 - Math.hypot(f.x - m.x, f.y - m.y) / 140) : 0;
        f.vx += m.vx * near * 0.03 + Math.sin(t * 0.8 + f.seed) * 0.01;
        f.vx *= 0.97;
        f.x += f.vx;
        f.y += f.vy * 1.6;
        if (f.y > h + 5) Object.assign(f, { y: -5, x: rand(0, w) });
        if (f.y < -5) Object.assign(f, { y: h + 5, x: rand(0, w) });
        ctx.globalAlpha = 0.8;
        ctx.fillStyle = '#f2f8ff';
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r * 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (let i = frostMarks.length - 1; i >= 0; i--) {
        const fm = frostMarks[i];
        fm.age += 1 / 60;
        fm.life -= fm.age > 1.4 ? 0.012 : 0;
        const grow = easeOut(fm.age / 0.22);
        // the frost ring: a quick bright ring, then a soft rime patch
        const rr = 14 + easeOut(fm.age / 0.35) * 46;
        const rg = ctx.createRadialGradient(fm.x, fm.y, 0, fm.x, fm.y, rr);
        rg.addColorStop(0, `rgba(220,245,255,${0.35 * fm.life})`);
        rg.addColorStop(1, 'rgba(220,245,255,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(fm.x - rr, fm.y - rr, rr * 2, rr * 2);
        if (fm.age < 0.5) {
          const l = 1 - fm.age / 0.5;
          drawRing(ctx, fm.x, fm.y, 12 + (1 - l * l * l) * 105, '#dff6ff', l * 0.8);
          drawGlow(ctx, fm.x, fm.y, 4 + l * 9, '#dff6ff', l);
        }
        ctx.globalAlpha = Math.max(0, fm.life) * 0.85;
        ctx.strokeStyle = '#dff6ff';
        for (const line of fm.lines) {
          const n = Math.max(1, Math.ceil(line.length * grow));
          ctx.lineWidth = line === fm.lines[0] || line.length > 4 ? 1.6 : 1;
          ctx.beginPath();
          ctx.moveTo(line[0][0], line[0][1]);
          for (let j = 1; j < n; j++) ctx.lineTo(line[j][0], line[j][1]);
          ctx.stroke();
        }
        // crystals of ice shoot up out of the hit, each with a lit face and a dark one
        for (const q of fm.ice) {
          const p = easeOut((fm.age - q.wait) / 0.16) * (0.4 + 0.6 * Math.max(0, fm.life));
          if (p <= 0) continue;
          const ux = Math.cos(q.an), uy = Math.sin(q.an), L = q.len * p, W = q.wd * p * 0.5, mx = fm.x + ux * L * 0.62, my = fm.y + uy * L * 0.62;
          const tx = fm.x + ux * L, ty = fm.y + uy * L;
          for (const side of [-1, 1]) {
            ctx.fillStyle = side * ux > 0 ? '#5fa9cf' : '#e9fbff';
            ctx.beginPath();
            ctx.moveTo(fm.x, fm.y);
            ctx.lineTo(mx - uy * W * side, my + ux * W * side);
            ctx.lineTo(tx, ty);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;
        if (fm.life <= 0) frostMarks.splice(i, 1);
      }

      // the axe throw (and what it hits)
      if (axe) {
        const a = axe;
        a.t += 1 / 60;
        if (a.phase === 'in') {
          const k = Math.min(1, a.t / 0.45);
          a.x = a.sx + (a.tx - a.sx) * k;
          a.y = a.sy + (a.ty - a.sy) * k - Math.sin(k * Math.PI) * 60;
          a.rot = a.end - a.spin * (1 - k) * 15;
          if (k >= 1) {
            a.phase = 'stuck';
            a.t = 0;
            a.trail = [];
            frostMarks.push({ x: a.hx, y: a.hy, life: 1, age: 0, lines: cracks(a.hx, a.hy), ice: Array.from({ length: 13 }, (_, i) => {
              const an = (a.spin > 0 ? 0 : Math.PI) + (i / 12 - 0.5) * 3 + rand(-0.1, 0.1); // onwards, the way the axe was going
              return { an, len: rand(34, 72) * (1 - Math.abs(i / 12 - 0.5) * 0.7), wd: rand(7, 13), wait: rand(0, 0.12) };
            }).sort((p, q) => p.len - q.len) });
            // ice chips burst out, mostly away from the side it came in from
            for (let i = 0; i < 26; i++) {
              const an = rand(0, Math.PI * 2), sp = rand(1, 5.5);
              bits.push(bit({ x: a.hx, y: a.hy, vx: Math.cos(an) * sp + a.spin * 1.5, vy: Math.sin(an) * sp - 1.5, decay: rand(0.018, 0.035), r: rand(0.8, 2.2), c: Math.random() < 0.3 ? '#ffffff' : frost }));
            }
            // a hit on a lurking draugr: it bursts into ash
            if (draugr && draugr.out > 0.2 && !draugr.die) {
              const hd = draugrHead(draugr);
              if (Math.hypot(hd.x - a.hx, hd.y + 40 * hd.s - a.hy) < 95 * hd.s) {
                // a puff of frost where it hit, then it crumbles (see the frame)
                for (let i = 0; i < 16; i++) {
                  const an = rand(0, Math.PI * 2), sp = rand(0.5, 2.5);
                  bits.push(bit({ x: hd.x + rand(-12, 12), y: hd.y + rand(0, 40), vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 0.5, decay: rand(0.02, 0.04), r: rand(1, 2.2), c: frost }));
                }
                draugr.die = 0.001;
                draugr.state = 'peek';
                badgeCount('draugr-slayer', 3);
              }
            }
          }
        } else if (a.phase === 'stuck') {
          a.x = a.tx + Math.sin(a.t * 60) * Math.max(0, 0.3 - a.t) * 4;
          if (a.t > 1.1) [a.phase, a.t] = ['back', 0];
        } else {
          const k = Math.min(1, a.t / 0.5);
          a.x = a.tx + (a.sx - a.tx) * k;
          a.y = a.ty + (a.sy - a.ty) * k - Math.sin(k * Math.PI) * 80;
          a.rot = a.end + a.spin * k * 12; // pulled free and spun home
          if (k >= 1) axe = null;
        }
        if (axe) {
          const sc = Math.max(0.9, Math.min(1.4, w / 700));
          if (a.phase !== 'stuck') {
            // a frosty blur behind it: the last few spins, fading
            a.trail.push({ x: a.x, y: a.y, rot: a.rot });
            if (a.trail.length > 4) a.trail.shift();
            a.trail.forEach((g, j) => {
              ctx.globalAlpha = 0.08 * (j + 1);
              drawAxe(ctx, g.x, g.y, g.rot, sc, a.spin);
            });
            // cold air streaming off it, and flakes shaken loose
            const p0 = a.trail[0], dx = a.x - p0.x, dy = a.y - p0.y;
            if (a.trail.length > 1) for (const o of [-14, 0, 12]) drawStreak(ctx, a.x - dx * 0.2 - (dy / 60) * o, a.y - dy * 0.2 + (dx / 60) * o, dx, dy, 150 - Math.abs(o) * 4, 1.8, frost, 0.4);
            if (Math.random() < 0.8) bits.push(bit({ x: a.x + rand(-18, 18), y: a.y + rand(-18, 18), vx: dx * 0.03, vy: rand(-0.3, 0.6), decay: rand(0.02, 0.04), r: rand(0.6, 1.4), c: '#e9fbff' }));
            ctx.globalAlpha = 1;
          }
          drawAxe(ctx, a.x, a.y, a.rot, sc, a.spin);
        }
      }
      if (m.active) {
        const sp = Math.hypot(m.vx, m.vy);
        if (Math.random() < sp / 30 && glints.length < 40) glints.push({ x: m.x + rand(-5, 5), y: m.y + rand(-5, 5), vy: rand(0.15, 0.45), life: 1, ph: rand(0, 6) });
      }
      for (let i = glints.length - 1; i >= 0; i--) {
        const g = glints[i];
        g.life -= 1 / 70;
        g.y += g.vy;
        if (g.life <= 0) {
          glints.splice(i, 1);
          continue;
        }
        const tw = Math.max(0, Math.sin(t * 12 + g.ph)); // the twinkle: a 4-point star that flares and shrinks
        ctx.fillStyle = `rgba(215,245,255,${g.life * (0.3 + tw * 0.7)})`;
        ctx.fillRect(g.x - 0.5, g.y - 3 * tw, 1, 6 * tw + 1);
        ctx.fillRect(g.x - 3 * tw, g.y - 0.5, 6 * tw + 1, 1);
      }
      bits = stepBits(bits, 0.04, 0.96);
      for (const c of bits) {
        ctx.globalAlpha = c.life;
        ctx.fillStyle = c.c;
        ctx.fillRect(c.x, c.y, c.r * 2, c.r * 2);
      }
      ctx.globalAlpha = 1;
    },
  };
}
