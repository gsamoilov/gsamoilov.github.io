/**
 * Ragnarök: a frozen Norse forest (cold blues, snow, blood red accents, frost-blue runes).
 * - snowy pines fading into pale blue mist, huge near trunks at the sides, shafts of pale light, drifting mist
 * - undead warriors (draugr) lean out from behind trunks now and then: horned helm, glowing orange eyes. They
 *   look around and slip back; get close with the cursor and they duck away fast
 * - snow falls (the cursor stirs it); runestones glow frost blue
 * - click: a frost axe spins in, bites into the spot with frost cracks and flies back to the thrower's hand;
 *   hit a lurking draugr and it bursts into ash
 */
import { badgeCount, bit, pick, rand, stepBits, type Bit, type Effect } from './kit';

const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

interface Trunk { x: number; w: number; layer: number }
/** the draugr's top and bottom (local px from its head), for crumbling it away */
const CRUMBLE_TOP = -50, CRUMBLE_BOT = 160;
interface Draugr { trunk: Trunk; side: number; t: number; out: number; state: 'in' | 'peek' | 'back' | 'flee'; hold: number; dead: boolean; startle: number; /** 0 alive; then 0 → 1 as it crumbles to ash */ die: number }

export default function norse(colors: string[]): Effect {
  const [, frost] = colors; // colors[0] (blood red) is the page accent
  let w = 0, h = 0;
  let back: HTMLCanvasElement | null = null;
  let trunks: Trunk[] = [];
  let motes: { x: number; y: number; vx: number; vy: number; r: number; ember: boolean; seed: number }[] = [];
  let mist: { x: number; y: number; w: number; s: number }[] = [];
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
  let frostMarks: { x: number; y: number; life: number; age: number; lines: [number, number][][] }[] = [];
  const ground = () => h - Math.max(30, h * 0.06);

  const pine = (g: CanvasRenderingContext2D, x: number, base: number, ph: number, color: string) => {
    g.fillStyle = color;
    // (no visible trunk: in the misty distance the branches reach the ground)
    for (let i = 0; i < 5; i++) {
      const ty = base - i * ph * 0.17, tw = ph * (0.34 - i * 0.055);
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(x - tw, ty);
      g.lineTo(x, ty - ph * 0.3);
      g.lineTo(x + tw, ty);
      g.closePath();
      g.fill();
      // snow resting on the tier
      g.fillStyle = 'rgba(235,245,255,0.75)';
      g.beginPath();
      g.moveTo(x - tw * 0.55, ty - ph * 0.12);
      g.quadraticCurveTo(x, ty - ph * 0.2, x + tw * 0.55, ty - ph * 0.12);
      g.lineTo(x, ty - ph * 0.28);
      g.closePath();
      g.fill();
    }
  };

  /** Sky, misty far forest and the mid forest (static). */
  const buildBack = () => {
    back = document.createElement('canvas');
    back.width = w;
    back.height = h;
    const g = back.getContext('2d')!;
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0a1422');
    sky.addColorStop(0.55, '#2a4258');
    sky.addColorStop(1, '#1a2a3a');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    // a pale, low winter sun through the trees
    const sun = g.createRadialGradient(w * 0.62, h * 0.4, 0, w * 0.62, h * 0.4, h * 0.5);
    sun.addColorStop(0, 'rgba(225,240,255,0.3)');
    sun.addColorStop(1, 'rgba(225,240,255,0)');
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h);
    // far pines (pale in the mist), then mid pines (darker)
    for (const [color, count, hMin, hMax, alpha] of [['#3a5268', w / 26, 0.3, 0.5, 0.55], ['#1d3042', w / 40, 0.45, 0.75, 0.85]] as [string, number, number, number, number][]) {
      g.globalAlpha = alpha;
      for (let i = 0; i < count; i++) pine(g, rand(-20, w + 20), ground() + 6, h * rand(hMin, hMax), color);
      // mist between the layers
      const m = g.createLinearGradient(0, h * 0.45, 0, ground());
      m.addColorStop(0, 'rgba(200,225,245,0)');
      m.addColorStop(1, 'rgba(200,225,245,0.12)');
      g.globalAlpha = 1;
      g.fillStyle = m;
      g.fillRect(0, h * 0.45, w, ground() - h * 0.45);
    }
    // the forest floor fades up into shadow (so the bases of the far trees sink into darkness)
    const fl = g.createLinearGradient(0, ground() - h * 0.16, 0, ground());
    fl.addColorStop(0, 'rgba(200,220,240,0)');
    fl.addColorStop(1, 'rgba(200,220,240,0.35)');
    g.fillStyle = fl;
    g.fillRect(0, ground() - h * 0.16, w, h * 0.16);
    g.fillStyle = '#d6e4f0'; // snow on the ground
    g.fillRect(0, ground(), w, h - ground());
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
    ctx.shadowColor = '#ff8a1e';
    ctx.shadowBlur = 16 * s;
    for (const ex of [-5, 8]) {
      ctx.beginPath();
      ctx.ellipse(ex, 4.5, 2.6, 1.5, ex < 0 ? 0.15 : -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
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

  /** A bearded axe, drawn around its centre of spin. */
  const drawAxe = (ctx: CanvasRenderingContext2D, x: number, y: number, rot: number, s: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(s, s);
    ctx.fillStyle = '#5a3a24';
    ctx.fillRect(-3, -6, 6, 52);
    ctx.fillStyle = '#3a2416';
    for (let i = 0; i < 4; i++) ctx.fillRect(-3.5, 26 + i * 5, 7, 2);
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
      mist = Array.from({ length: 5 }, () => ({ x: rand(-w * 0.3, w), y: rand(h * 0.55, ground()), w: rand(w * 0.3, w * 0.6), s: rand(0.1, 0.3) }));
      const sw = Math.max(30, Math.min(54, w * 0.045));
      stones = [
        { x: w * (p ? 0.22 : 0.17), w: sw, h: sw * 2.2, runes: Array.from({ length: 4 }, () => pick([...RUNES])), seed: 1 },
        { x: w * (p ? 0.8 : 0.84), w: sw * 0.85, h: sw * 1.8, runes: Array.from({ length: 3 }, () => pick([...RUNES])), seed: 4 },
      ];
    },
    click(x, y) {
      const fromLeft = x > w / 2;
      const sx = fromLeft ? -60 : w + 60, sy = h * 0.75;
      const spin = fromLeft ? 1 : -1;
      // lands blade-first, tilted towards where it came from; spins about 2½ turns on the way
      // the blade's edge (not the axe's centre) bites the spot clicked
      const end = 0.5 * spin, sc = Math.max(0.9, Math.min(1.4, w / 700));
      const ex = 22 * sc, ey = -4 * sc;
      const tx = x - (ex * Math.cos(end) - ey * Math.sin(end)), ty = y - (ex * Math.sin(end) + ey * Math.cos(end));
      axe = { phase: 'in', t: 0, sx, sy, tx, ty, x: sx, y: sy, rot: 0, end, spin, hx: x, hy: y, trail: [] };
    },
    frame({ ctx, t, mouse: m }) {
      if (back) ctx.drawImage(back, 0, 0);
      // shafts of pale light
      for (const fx of [0.35, 0.6]) {
        const lg = ctx.createLinearGradient(w * fx, 0, w * fx + 120, h * 0.8);
        lg.addColorStop(0, `rgba(220,230,210,${0.045 + Math.sin(t * 0.3 + fx * 9) * 0.015})`);
        lg.addColorStop(1, 'rgba(220,230,210,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(w * fx - 20, 0);
        ctx.lineTo(w * fx + 20, 0);
        ctx.lineTo(w * fx + 160, h * 0.85);
        ctx.lineTo(w * fx + 90, h * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      // drifting mist bands
      for (const mb of mist) {
        mb.x += mb.s;
        if (mb.x > w) mb.x = -mb.w;
        // a soft elliptical bank of mist (no hard edges)
        ctx.save();
        ctx.translate(mb.x + mb.w / 2, mb.y);
        ctx.scale(1, 0.18);
        const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, mb.w / 2);
        mg.addColorStop(0, 'rgba(215,232,248,0.16)');
        mg.addColorStop(1, 'rgba(215,232,248,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(0, 0, mb.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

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

      // near trunks with bark lines, drawn over the draugr so they're "behind" the trees
      for (const tr of trunks) {
        const tg = ctx.createLinearGradient(tr.x - tr.w / 2, 0, tr.x + tr.w / 2, 0);
        tg.addColorStop(0, '#0e1620');
        tg.addColorStop(0.35, '#22303c');
        tg.addColorStop(1, '#080d13');
        ctx.fillStyle = tg;
        ctx.fillRect(tr.x - tr.w / 2, 0, tr.w, ground() + 4);
        ctx.strokeStyle = 'rgba(0,0,0,0.45)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 4; i++) {
          const bx = tr.x - tr.w / 2 + tr.w * (0.2 + i * 0.2);
          ctx.beginPath();
          ctx.moveTo(bx, 0);
          for (let y = 0; y < ground(); y += 40) ctx.lineTo(bx + Math.sin(y * 0.05 + i) * 3, y);
          ctx.stroke();
        }
        // roots
        ctx.fillStyle = '#e4eef7';
        ctx.beginPath();
        ctx.ellipse(tr.x, ground() + 4, tr.w * 0.95, 16, 0, Math.PI, 0); // snow drifted against the roots
        ctx.fill();
      }

      // runestones
      for (const st of stones) {
        const top = ground() - st.h;
        ctx.fillStyle = '#243240';
        ctx.beginPath();
        ctx.moveTo(st.x - st.w / 2, ground() + 4);
        ctx.lineTo(st.x - st.w / 2 + 4, top + st.w * 0.3);
        ctx.quadraticCurveTo(st.x, top - st.w * 0.15, st.x + st.w / 2 - 3, top + st.w * 0.3);
        ctx.lineTo(st.x + st.w / 2, ground() + 4);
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
        if (fm.age < 0.35) {
          ctx.globalAlpha = (1 - fm.age / 0.35) * 0.9;
          ctx.strokeStyle = '#e8f8ff';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(fm.x, fm.y, rr, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = Math.max(0, fm.life) * 0.85;
        ctx.strokeStyle = frost;
        ctx.shadowColor = frost;
        ctx.shadowBlur = 6;
        for (const line of fm.lines) {
          const n = Math.max(1, Math.ceil(line.length * grow));
          ctx.lineWidth = line === fm.lines[0] || line.length > 4 ? 1.6 : 1;
          ctx.beginPath();
          ctx.moveTo(line[0][0], line[0][1]);
          for (let j = 1; j < n; j++) ctx.lineTo(line[j][0], line[j][1]);
          ctx.stroke();
        }
        ctx.shadowBlur = 0;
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
            frostMarks.push({ x: a.hx, y: a.hy, life: 1, age: 0, lines: cracks(a.hx, a.hy) });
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
              drawAxe(ctx, g.x, g.y, g.rot, sc);
            });
            ctx.globalAlpha = 1;
          }
          drawAxe(ctx, a.x, a.y, a.rot, sc);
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
