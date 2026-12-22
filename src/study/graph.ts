// Graph rows: "left = right". Left is y, x, a named function like f(x), or a variable like a; right may end with limits,
// "{0 < x < 2}". Rows can sit in groups, and rows or whole groups can be hidden without losing them.
import { compile, isConst, names, parseDomain, type Fn, type UserFns } from './math';

export type Row = { l: string; r: string };
export type Plot = { across: 'x' | 'y'; v: string; name?: string; fn: Fn; lo: number; hi: number };
/** missing: variables nobody has defined yet, which a slider could be. */
export type Parsed = Plot | { name: string; value: number } | { error: string; missing?: string[] } | null;

const squash = (l: string) => l.replace(/\s/g, '') || 'y';
const asFunction = (l: string) => squash(l).match(/^([a-z])\(([a-z])\)$/i);
const asVariable = (l: string) => squash(l).match(/^(?![xy]$)[a-z]$/i)?.[0];

/** What every row draws or defines. Functions and variables work from any row, above or below, hidden or not. */
export function plotRows(rows: Row[]): Parsed[] {
  const user: UserFns = {};
  const vars: Record<string, number> = {};
  const defined = new Set(rows.flatMap(({ l, r }) => (r.trim() && asVariable(l)) || []));
  const out: Parsed[] = rows.map(() => null);
  let depth = 0;
  // names exist before any row compiles, so rows can use functions defined further down
  rows.forEach(({ l }, i) => {
    const name = asFunction(l)?.[1];
    if (name) user[name] = (x) => {
      const p = out[i];
      if (!p || !('fn' in p)) return NaN;
      if (++depth > 40) throw (depth = 0), new Error('A function uses itself'); // stops a loop instead of hanging
      try {
        return p.fn({ [p.v]: x });
      } finally {
        depth = Math.max(0, depth - 1);
      }
    };
  });
  const open = (src: string, own?: string) => names(src).filter((n) => n !== own && !user[n] && !defined.has(n));
  const unknown = (list: string[]): Parsed => {
    const missing = list.filter((n) => !/^[xy]$/i.test(n));
    return { error: `Unknown “${list[0]}”`, ...(missing.length === list.length ? { missing } : {}) };
  };
  const waiting: { i: number; name: string; fn: Fn }[] = [];
  const limits: { i: number; text: string }[] = [];
  const seen = new Set<string>();
  rows.forEach(({ l, r }, i) => {
    if (!r.trim()) return;
    const left = squash(l), named = asFunction(l), name = asVariable(l);
    try {
      if (name) {
        if (isConst(name)) throw new Error(`“${name}” already has a value`);
        if (seen.has(name)) throw new Error(`“${name}” is already defined above`);
        seen.add(name);
        const loose = open(r);
        if (loose.length) return void (out[i] = unknown(loose));
        waiting.push({ i, name, fn: compile(r, false, user) });
        return;
      }
      if (!named && left !== 'y' && left !== 'x') throw new Error('Left side: y, x, a letter like a, or a name like f(x)');
      const v = named ? named[2] : left === 'x' ? 'y' : 'x';
      const lim = r.match(/\{([^{}]*)\}\s*$/);
      const body = lim ? r.slice(0, lim.index) : r;
      if (!body.trim()) return;
      const raw = compile(body, false, user);
      const loose = [...new Set([...open(body, v), ...(lim ? open(lim[1].replace(/[<>=]/g, ' '), v) : [])])];
      if (loose.length) return void (out[i] = unknown(loose));
      // variables are looked up behind the row's own x, so f(a) = a^2 keeps its own a
      const scope: Record<string, number> = Object.create(vars);
      out[i] = { across: left === 'x' ? 'y' : 'x', v, name: named?.[1], fn: (at) => ((scope[v] = at[v]), raw(scope)), lo: -Infinity, hi: Infinity };
      if (lim) limits.push({ i, text: lim[1] });
    } catch (e) {
      out[i] = { error: (e as Error).message };
    }
  });
  // a variable may need others first: keep going round until nothing new can be worked out
  for (let left = waiting, before = Infinity; left.length && left.length < before; ) {
    before = left.length;
    left = left.filter(({ i, name, fn }) => {
      try {
        out[i] = { name, value: (vars[name] = fn(vars)) };
        return false;
      } catch {
        out[i] = { error: 'These variables need each other' };
        return true;
      }
    });
  }
  for (const { i, text } of limits) {
    const p = out[i] as Plot;
    try {
      Object.assign(p, parseDomain(text, p.v, vars));
    } catch (e) {
      out[i] = { error: (e as Error).message };
    }
  }
  return out;
}

// ---------- roots and intersections ----------
export type KeyPoint = { x: number; y: number; root: boolean };
/** Where h is zero between xs[0] and the last x: crossings, touching points (x² at 0) and zeros at the edge of its domain (√x at 0). */
function zeros(h: (t: number) => number, xs: number[], hs: number[]) {
  const out: number[] = [];
  if (hs.filter((v) => v === 0).length > 5) return out; // zero all along: the same curve twice, not a crossing
  const near = (t: number, scale: number) => Math.abs(h(t)) < 1e-6 * (1 + scale) && out.push(t);
  for (let i = 0; i < xs.length; i++) {
    const a = hs[i - 1], b = hs[i], c = hs[i + 1];
    if (b === 0) out.push(xs[i]);
    if (i === 0) continue;
    const ok = Number.isFinite(a), ok2 = Number.isFinite(b);
    if (ok !== ok2 && a !== 0 && b !== 0) {
      let [yes, no] = ok ? [xs[i - 1], xs[i]] : [xs[i], xs[i - 1]];
      for (let k = 0; k < 60; k++) Number.isFinite(h((yes + no) / 2)) ? (yes = (yes + no) / 2) : (no = (yes + no) / 2);
      near(yes, 0);
    } else if (ok && a * b < 0) {
      let [lo, hi] = [xs[i - 1], xs[i]];
      for (let k = 0; k < 60; k++) h((lo + hi) / 2) * a > 0 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      near(lo, Math.min(Math.abs(a), Math.abs(b))); // a jump, like tan at 90°, changes sign without a zero
    } else if (a * b > 0 && b * c > 0 && Math.abs(b) <= Math.abs(a) && Math.abs(b) <= Math.abs(c)) {
      let [lo, hi] = [xs[i - 1], xs[i + 1]];
      for (let k = 0; k < 80; k++) {
        const u = lo + (hi - lo) / 3, w = hi - (hi - lo) / 3;
        Math.abs(h(u)) < Math.abs(h(w)) ? (hi = w) : (lo = u);
      }
      if (Math.abs(h((lo + hi) / 2)) < 1e-9 * (1 + Math.abs(a))) out.push((lo + hi) / 2);
    }
  }
  return out;
}
/** Every root and intersection of these curves inside the view. */
export function keyPoints(plots: Plot[], [x0, x1]: [number, number], [y0, y1]: [number, number], n = 400): KeyPoint[] {
  const grid = (a: number, b: number) => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
  const at = (p: Plot) => (t: number) => {
    if (t < p.lo || t > p.hi) return NaN;
    try {
      return p.fn({ [p.v]: t });
    } catch {
      return NaN;
    }
  };
  const out: KeyPoint[] = [];
  const add = (x: number, y: number, root: boolean) => {
    if (!(x >= x0 && x <= x1 && y >= y0 && y <= y1)) return;
    if (!out.some((o) => Math.abs(o.x - x) < (x1 - x0) * 1e-5 && Math.abs(o.y - y) < (y1 - y0) * 1e-5)) out.push({ x, y, root });
  };
  // curves of the same kind share a grid, so each is only worked out once
  const [xs, ys] = [grid(x0, x1), grid(y0, y1)];
  const all = plots.map((p) => ({ up: p.across === 'x', f: at(p), vals: (p.across === 'x' ? xs : ys).map(at(p)) }));
  for (const { up, f, vals } of all) {
    if (up) zeros(f, xs, vals).forEach((x) => add(x, 0, true));
    else add(f(0), 0, true);
  }
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) {
      if (a.up === b.up) {
        const g = a.up ? xs : ys;
        zeros((t) => a.f(t) - b.f(t), g, a.vals.map((v, k) => v - b.vals[k])).forEach((t) => (a.up ? add(t, a.f(t), false) : add(a.f(t), t, false)));
      } else {
        const [y, x] = a.up ? [a, b] : [b, a]; // y = f(x) meets x = g(y) where g(f(x)) = x
        const h = (t: number) => x.f(y.f(t)) - t;
        zeros(h, xs, xs.map(h)).forEach((t) => add(t, y.f(t), false));
      }
    }
  });
  return out;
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

// ---------- the /study. logo, drawn with equations: a group of its own that shows while the graph is empty ----------
// each stroke in letter units (x-height 1, baseline 0). across is what the stroke gives: y from x, or x from y; lo to hi is the other one.
// line: slope and start; arc: an oval's centre and radii, and which half
type Stroke =
  | { across: 'y' | 'x'; line: [slope: number, at: number]; lo: number; hi: number }
  | { across: 'y' | 'x'; arc: [cx: number, cy: number, rx: number, ry: number, half: 1 | -1]; lo: number; hi: number };
const up = (x: number, lo: number, hi: number): Stroke => ({ across: 'x', line: [0, x], lo, hi });
const flat = (y: number, lo: number, hi: number): Stroke => ({ across: 'y', line: [0, y], lo, hi });
const arc = (across: 'y' | 'x', cx: number, cy: number, r: number, half: 1 | -1, lo: number, hi: number): Stroke => ({ across, arc: [cx, cy, r, r, half], lo, hi });
const GLYPHS: [width: number, accent: boolean, strokes: Stroke[]][] = [
  [0.55, true, [{ across: 'y', line: [3.09, -0.25], lo: 0, hi: 0.55 }]], // /
  [0.5, false, [arc('y', 0.25, 0.75, 0.25, 1, 0, 0.47), arc('x', 0.25, 0.75, 0.25, -1, 0.5, 0.75), arc('x', 0.25, 0.25, 0.25, 1, 0.25, 0.5), arc('y', 0.25, 0.25, 0.25, -1, 0.03, 0.5)]], // s
  [0.45, false, [up(0.15, 0.2, 1.35), flat(1, 0, 0.45), arc('y', 0.35, 0.2, 0.2, -1, 0.15, 0.45)]], // t
  [0.6, false, [up(0, 0.3, 1), arc('y', 0.3, 0.3, 0.3, -1, 0, 0.6), up(0.6, 0, 1)]], // u
  [0.6, false, [{ across: 'y', arc: [0.3, 0.5, 0.3, 0.5, 1], lo: 0, hi: 0.6 }, { across: 'y', arc: [0.3, 0.5, 0.3, 0.5, -1], lo: 0, hi: 0.6 }, up(0.6, 0, 1.45)]], // d
  [0.6, false, [up(0, 0.3, 1), arc('y', 0.3, 0.3, 0.3, -1, 0, 0.6), up(0.6, -0.15, 1), arc('y', 0.3, -0.15, 0.3, -1, 0.05, 0.6)]], // y
  [0.12, true, [arc('y', 0.06, 0.06, 0.03, 1, 0.03, 0.09), arc('y', 0.06, 0.06, 0.03, -1, 0.03, 0.09), flat(0.06, 0.035, 0.085)]], // . (a ring with a line across fills in)
];
/** The logo as graph rows, centred on the origin and written the way you'd type them; accent marks the "/" and the ".". */
export const LOGO: (Row & { accent: boolean })[] = (() => {
  const k = 2.5, gap = 0.2, oy = -1.2; // letter size in graph units, letter gap, baseline
  const width = GLYPHS.reduce((t, [w]) => t + w + gap, -gap);
  let ox = (-width * k) / 2;
  const n = (x: number) => String(+x.toFixed(3));
  const plus = (x: number) => (+n(x) === 0 ? '' : +n(x) < 0 ? n(x) : `+${n(x)}`);
  const rows: (Row & { accent: boolean })[] = [];
  for (const [w, accent, strokes] of GLYPHS) {
    for (const s of strokes) {
      const v = s.across === 'y' ? 'x' : 'y';
      // where the letter's zero lands, along what's given and along what comes out
      const [o, out] = s.across === 'y' ? [ox, oy] : [oy, ox];
      let r: string;
      if ('line' in s) {
        const [m, at] = s.line;
        r = m ? `${m}${v}${plus(out + k * at - m * o)}` : n(out + k * at);
      } else {
        const [cx, cy, rx, ry, half] = s.arc;
        const [c, mid, along, high] = s.across === 'y' ? [o + k * cx, out + k * cy, k * rx, k * ry] : [o + k * cy, out + k * cx, k * ry, k * rx];
        const x = plus(-c) ? `(${v}${plus(-c)})` : v, sign = half > 0 ? '+' : '-';
        r = along === high ? `${n(mid)}${sign}sqrt(${n(along * along)}-${x}^2)` : `${n(mid)}${sign}${n(high)}sqrt(1-${x}^2/${n(along * along)})`;
        r = r.replace(/^0(?=[+-])\+?/, '');
      }
      rows.push({ accent, l: s.across, r: `${r} {${n(o + k * s.lo)}<${v}<${n(o + k * s.hi)}}` });
    }
    ox += (w + gap) * k;
  }
  return rows;
})();

// ---------- what's saved: rows, and the groups they sit in ----------
/** c: its colour's place in the calculator's list, kept for good so deleting a row never repaints the others. */
export type GraphRow = Row & { id: string; c: number; group?: string; hidden?: boolean; slider?: boolean };
export type Group = { id: string; name: string; folded: boolean; hidden: boolean };
export type GraphState = { rows: GraphRow[]; groups: Group[] };
export const LOGO_ID = 'logo';
export const logoRows = (): GraphRow[] => LOGO.map(({ l, r, accent }, i) => ({ id: `logo${i}`, l, r, c: accent ? 0 : 3, group: LOGO_ID }));

/** The first graph: whatever was there before groups existed, and the logo folded away at the end. */
export function firstGraph(old: Row[]): GraphState {
  const rows: GraphRow[] = (old.length ? old : [{ l: 'y', r: '' }]).map(({ l, r }, i) => ({ id: `r${i}`, l, r, c: i % 5 }));
  return { rows: [...rows, ...logoRows()], groups: [{ id: LOGO_ID, name: '/study.', folded: true, hidden: rows.some((r) => r.r.trim()) }] };
}

/** The logo steps aside when something new is typed, and comes back once the graph is empty again. */
export function minded(prev: GraphState, next: GraphState): GraphState {
  const filled = (s: GraphState) => s.rows.filter((r) => r.group !== LOGO_ID && r.r.trim());
  const before = new Set(prev.rows.filter((r) => r.r.trim()).map((r) => r.id)), now = filled(next);
  const hidden = now.some((r) => !before.has(r.id)) ? true : !now.length && filled(prev).length ? false : null;
  return hidden === null ? next : { ...next, groups: next.groups.map((g) => (g.id === LOGO_ID ? { ...g, hidden } : g)) };
}
