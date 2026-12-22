/**
 * Terminal: code rain.
 * - columns near the cursor brighten and fall faster; a blinking block cursor follows the mouse
 * - hidden messages occasionally drip down a column
 * - click: a "hack" ripple that flips characters bright, plus a little terminal line that types itself where you clicked
 */
import { badgeEvent, drawRing, layer, pick, put, rand, type Effect, type Layer } from './kit';

const GLYPHS = [...'アイウエオカキクケコサシスセソタチツテト0123456789ABCDEF<>/*+=$#'];
const MESSAGES = ['SAVE POINT', 'SAMOILOV', 'WAKE UP', 'GG', 'PRESS START', 'CONTINUE?'];
const POPUPS = ['> ACCESS GRANTED', '> SAVE LOADED', '> hello, player', '> sudo play', '> 0 bugs found', '> checkpoint reached'];

export default function code(colors: string[]): Effect {
  let w = 0, h = 0;
  const colW = 18, rowH = 18;
  let cols: { y: number; speed: number; chars: string[]; msg: string | null; z: number }[] = [];
  const ripples: { x: number; y: number; r: number }[] = [];
  const popups: { x: number; y: number; text: string; life: number; shown: number }[] = [];

  // every glyph, plain (top row) and bright with a glow (bottom row), on one sheet: one texture, so the whole rain
  // goes to the graphics card in a single batch
  const CELL = 28, ALL = [...new Set([...GLYPHS, ...MESSAGES.join('')])];
  const slot = new Map(ALL.map((ch, i) => [ch, i]));
  let sheet: Layer | null = null;
  const paintSheet = () => layer(CELL * ALL.length, CELL * 2, (g) => {
    g.font = '14px ui-monospace, Menlo, monospace';
    ALL.forEach((ch, i) => {
      g.fillStyle = colors[0];
      g.fillText(ch, i * CELL + 8, 19);
      g.save();
      g.beginPath();
      g.rect(i * CELL, CELL, CELL, CELL);
      g.clip();
      g.fillStyle = '#d6ffe4';
      g.shadowColor = colors[0];
      g.shadowBlur = 9;
      g.fillText(ch, i * CELL + 8, CELL + 19);
      g.fillText(ch, i * CELL + 8, CELL + 19);
      g.restore();
    });
  });
  let vignette: Layer | null = null;
  let typed = '';
  let root = 0; // seconds of the sudo surge left
  return {
    resize(nw, nh) {
      w = nw;
      h = nh;
      sheet ??= paintSheet();
      // the tube's glow: a green bloom in the middle, fine scanlines over it
      vignette = layer(w, h, (g) => {
        const gr = g.createRadialGradient(w / 2, h * 0.45, 0, w / 2, h * 0.45, Math.max(w, h) * 0.65);
        gr.addColorStop(0, 'rgba(31,207,95,.13)');
        gr.addColorStop(1, 'rgba(31,207,95,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(0,0,0,.28)';
        for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
      }, 1);
      cols = Array.from({ length: Math.ceil(w / colW) }, () => ({ z: pick([0.45, 0.7, 1]), y: rand(-h, h), speed: rand(1.5, 4), chars: Array.from({ length: 26 }, () => pick(GLYPHS)), msg: null }));
    },
    // type "sudo" anywhere: root access
    key(k) {
      typed = (typed + k).slice(-4);
      if (typed !== 'sudo') return;
      badgeEvent('root');
      // root: the rain surges bright for a few seconds and a little session types itself out in the middle
      root = 6;
      const lines = ['$ sudo', '[sudo] password for player: ********', 'root@samoilov:~# rm -rf /bugs', 'ACCESS GRANTED'];
      lines.forEach((text, i) => popups.push({ x: Math.max(12, w / 2 - 170), y: 100 + i * 26, text, life: 1.6, shown: -i * 18 })); // the clear band under the top bar
      for (const c of cols) c.speed = rand(6, 10);
    },
    click(x, y) {
      ripples.push({ x, y, r: 0 });
      popups.push({ x: Math.min(x + 12, w - 220), y: y - 10, text: pick(POPUPS), life: 1, shown: 0 });
    },
    frame({ ctx, t, dt, mouse: m }) {
      const res = sheet!.width / sheet!.lw;
      root = Math.max(0, root - dt);
      put(ctx, vignette);
      for (const r of ripples) r.r += 8;
      for (let i = ripples.length - 1; i >= 0; i--) if (ripples[i].r > Math.max(w, h)) ripples.splice(i, 1);

      cols.forEach((c, i) => {
        const x = i * colW + 4;
        const near = m.active ? Math.max(0, 1 - Math.abs(x - m.x) / 140) : 0;
        c.y += c.speed * (1 + near * 1.8);
        if (c.y - c.chars.length * rowH > h) {
          c.y = rand(-200, 0);
          c.speed = rand(1.5, 4);
          // now and then, a column carries a hidden message
          c.msg = Math.random() < 0.06 ? pick(MESSAGES) : null;
          if (c.msg) c.chars = [...c.msg].reverse().concat(Array.from({ length: 26 - c.msg.length }, () => pick(GLYPHS)));
        }
        if (!c.msg && Math.random() < 0.02 + near * 0.1) c.chars[Math.floor(Math.random() * c.chars.length)] = pick(GLYPHS);
        c.chars.forEach((ch, j) => {
          const y = c.y - j * rowH;
          if (y < -rowH || y > h + rowH) return;
          let bright = 0;
          for (const r of ripples) {
            const d = Math.hypot(x - r.x, y - r.y);
            if (Math.abs(d - r.r) < 30) bright = Math.max(bright, 1 - Math.abs(d - r.r) / 30);
          }
          const isMsg = !!c.msg && j < c.msg.length;
          const fade = 1 - j / c.chars.length;
          ctx.globalAlpha = Math.min(1, (j === 0 ? 0.95 : fade * 0.5) * c.z * (0.75 + near * 0.8) + bright * 0.8 + (isMsg ? 0.6 : 0) + Math.min(1, root / 2) * fade * 0.5);
          ctx.drawImage(sheet!, slot.get(bright > 0.5 ? pick(GLYPHS) : ch)! * CELL * res, j === 0 || bright > 0.3 || isMsg ? CELL * res : 0, CELL * res, CELL * res, x - 8, y - 19, CELL, CELL);
        });
      });

      // the hack's wavefront
      for (const r of ripples) if (r.r < 420) drawRing(ctx, r.x, r.y, r.r, colors[0], (1 - r.r / 420) * 0.5);

      // block cursor following the mouse
      if (m.active) {
        ctx.globalAlpha = Math.sin(t * 6) > 0 ? 0.9 : 0.15;
        ctx.fillStyle = colors[0];
        ctx.fillRect(m.x + 10, m.y + 4, 9, 15);
      }
      // popups: a line of terminal, typing itself out. The strip behind grows with the text and always holds the
      // block cursor at its end
      ctx.font = `600 14px ui-monospace, Menlo, monospace`;
      const cw = ctx.measureText('0').width;
      for (let i = popups.length - 1; i >= 0; i--) {
        const p = popups[i];
        p.shown = Math.min(p.text.length, p.shown + 0.6);
        if (p.shown >= p.text.length) p.life -= 0.012;
        if (p.life <= 0) popups.splice(i, 1);
        if (p.shown <= 0 || p.life <= 0) continue; // still waiting its turn, or done
        const n = Math.floor(p.shown), a = Math.min(1, p.life * 2), bx = p.x - 9, by = p.y - 17, bw = (n + 1) * cw + 20;
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = '#04150b';
        ctx.fillRect(bx, by, bw, 24);
        ctx.globalAlpha = a;
        ctx.fillStyle = colors[0];
        ctx.fillRect(bx, by, 2, 24); // the prompt's edge
        ctx.fillText(p.text.slice(0, n), p.x, p.y);
        // only the line being typed (or the last one) holds the cursor
        if (n < p.text.length || (Math.sin(t * 8) > 0 && !((popups[i + 1]?.shown ?? 0) > 0 && root))) ctx.fillRect(p.x + n * cw + 2, p.y - 12, cw, 15);
      }
      ctx.globalAlpha = 1;
    },
  };
}
