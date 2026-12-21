// Graph rows: "left = right", where left is y, x, or a named function like f(x); right may end with limits, "{0 < x < 2}".
import { compile, parseDomain, type Fn, type UserFns } from './math';

export type Row = { l: string; r: string };
export type Plot = { across: 'x' | 'y'; v: string; name?: string; fn: Fn; lo: number; hi: number };

/** What a row draws: y as a function of x (y, f(x)), or x as a function of y (x = …). */
export function parseRow({ l, r }: Row, user: UserFns = {}): Plot | { error: string } | null {
  const left = l.replace(/\s/g, '') || 'y';
  const named = left.match(/^([a-z])\(([a-z])\)$/i);
  if (!named && left !== 'y' && left !== 'x') return { error: 'Left side: y, x, or a name like f(x)' };
  const v = named ? named[2] : left === 'x' ? 'y' : 'x';
  const lim = r.match(/\{([^{}]*)\}\s*$/);
  const body = lim ? r.slice(0, lim.index) : r;
  if (!body.trim()) return null;
  try {
    const fn = compile(body, false, user);
    fn({ [v]: 1 }); // catches unknown names now, not on every point
    const { lo, hi } = lim ? parseDomain(lim[1], v) : { lo: -Infinity, hi: Infinity };
    return { across: left === 'x' ? 'y' : 'x', v, name: named?.[1], fn, lo, hi };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

/** Every row, with the named ones callable from the others; a loop (f uses g, g uses f) stops instead of hanging. */
export function plotRows(rows: Row[]) {
  const ready: Record<string, Plot> = {};
  const user: UserFns = {};
  let depth = 0;
  // names exist before any row compiles, so rows can use functions defined further down
  for (const { l } of rows) {
    const name = l.replace(/\s/g, '').match(/^([a-z])\([a-z]\)$/i)?.[1];
    if (name) user[name] = (x) => {
      const p = ready[name];
      if (!p) return NaN;
      if (++depth > 40) throw (depth = 0), new Error('A function uses itself');
      try {
        return p.fn({ [p.v]: x });
      } finally {
        depth = Math.max(0, depth - 1);
      }
    };
  }
  return rows.map((row) => {
    const p = parseRow(row, user);
    if (p && 'fn' in p && p.name) ready[p.name] = p;
    return p;
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** "x^(2+1)" or "x^2" to x<sup>2+1</sup>, "log_(2)" to log<sub>2</sub>: how the graph's input shows saved rows. */
export function toHtml(src: string): string {
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if ((c !== '^' && c !== '_') || i === src.length - 1) {
      out += esc(c);
      continue;
    }
    let inner: string;
    if (src[i + 1] === '(') {
      let depth = 0, j = i + 1;
      for (; j < src.length; j++) if ((depth += src[j] === '(' ? 1 : src[j] === ')' ? -1 : 0) === 0) break;
      inner = src.slice(i + 2, j);
      i = j;
    } else {
      inner = src.slice(i + 1).match(/^[\w.π]+/)?.[0] ?? '';
      if (!inner) {
        out += esc(c);
        continue;
      }
      i += inner.length;
    }
    const tag = c === '^' ? 'sup' : 'sub';
    out += `<${tag}>${toHtml(inner)}</${tag}>`;
  }
  return out;
}

// ---------- the empty graph's placeholder: the /study. logo, drawn with equations ----------
// each stroke in letter units (x-height 1, baseline 0): T is x for "y" strokes and y for "x" strokes, between lo and hi
type Stroke = [across: 'y' | 'x', expr: string, lo: number, hi: number];
const arc = (cx: number, cy: number, r: number, sign: '+' | '-', across: 'y' | 'x' = 'y') => `${across === 'y' ? cy : cx}${sign}sqrt(max(0,${r * r}-(T-${across === 'y' ? cx : cy})^2))`;
const GLYPHS: [width: number, accent: boolean, strokes: Stroke[]][] = [
  [0.55, true, [['y', '-0.25+3.09T', 0, 0.55]]], // /
  [0.5, false, [['y', arc(0.25, 0.75, 0.25, '+'), 0, 0.47], ['x', arc(0.25, 0.75, 0.25, '-', 'x'), 0.5, 0.75], ['x', arc(0.25, 0.25, 0.25, '+', 'x'), 0.25, 0.5], ['y', arc(0.25, 0.25, 0.25, '-'), 0.03, 0.5]]], // s
  [0.45, false, [['x', '0.15', 0.2, 1.35], ['y', '1', 0, 0.45], ['y', arc(0.35, 0.2, 0.2, '-'), 0.15, 0.45]]], // t
  [0.6, false, [['x', '0', 0.3, 1], ['y', arc(0.3, 0.3, 0.3, '-'), 0, 0.6], ['x', '0.6', 0, 1]]], // u
  [0.6, false, [['y', '0.5+0.5sqrt(max(0,1-((T-0.3)/0.3)^2))', 0, 0.6], ['y', '0.5-0.5sqrt(max(0,1-((T-0.3)/0.3)^2))', 0, 0.6], ['x', '0.6', 0, 1.45]]], // d
  [0.6, false, [['x', '0', 0.3, 1], ['y', arc(0.3, 0.3, 0.3, '-'), 0, 0.6], ['x', '0.6', -0.15, 1], ['y', arc(0.3, -0.15, 0.3, '-'), 0.05, 0.6]]], // y
  [0.12, true, [['y', arc(0.06, 0.06, 0.03, '+'), 0.03, 0.09], ['y', arc(0.06, 0.06, 0.03, '-'), 0.03, 0.09], ['y', '0.06', 0.035, 0.085]]], // . (a ring with a line across fills in)
];
/** The logo as graph rows, centred on the origin; accent marks the "/" and the ".". */
export const LOGO: (Row & { accent: boolean })[] = (() => {
  const k = 2.5, gap = 0.2, oy = -1.2; // letter size in graph units, letter gap, baseline
  const width = GLYPHS.reduce((t, [w]) => t + w + gap, -gap);
  let ox = (-width * k) / 2;
  const rows: (Row & { accent: boolean })[] = [];
  const n = (x: number) => +x.toFixed(4);
  for (const [w, accent, strokes] of GLYPHS) {
    for (const [across, expr, lo, hi] of strokes) {
      if (across === 'y') rows.push({ accent, l: 'y', r: `${n(oy)}+${k}(${expr.replace(/T/g, `((x-${n(ox)})/${k})`)}) {${n(ox + k * lo)}<x<${n(ox + k * hi)}}` });
      else rows.push({ accent, l: 'x', r: `${n(ox)}+${k}(${expr.replace(/T/g, `((y-${n(oy)})/${k})`)}) {${n(oy + k * lo)}<y<${n(oy + k * hi)}}` });
    }
    ox += (w + gap) * k;
  }
  return rows;
})();
