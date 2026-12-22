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
// The name's real letters: Geist at weight 600, spaced as in the corner of the page. Each has its left edge, whether it's in
// the accent colour, and its outline in font units (1000 to the letter height, baseline 0) as an SVG-style path.
const GLYPHS: [left: number, accent: boolean, outline: string][] = [
  [0, true, 'M34 -110L160 -110L456 750L330 750Z'],
  [440, false, 'M287 -12Q390 -12 452 30Q513 71 513 148Q513 192 492 224Q472 255 424 276Q376 297 294 309Q254 316 231 324Q208 333 198 347Q189 361 189 382Q189 412 212 430Q236 448 281 448Q317 448 339 436Q361 425 372 405Q383 385 384 360L514 366Q510 416 484 456Q459 497 410 522Q360 546 283 546Q172 546 114 500Q57 453 57 378Q57 332 76 301Q94 270 140 250Q186 229 267 215Q314 206 338 197Q363 188 372 176Q380 164 380 146Q380 115 356 100Q333 86 288 86Q231 86 204 109Q177 132 170 174L39 168Q43 116 71 75Q99 34 152 11Q206 -12 287 -12Z'],
  [945, false, 'M284 0L398 0L398 99L323 99Q289 99 273 114Q257 128 257 165L257 435L398 435L398 534L257 534L257 659L129 659L129 534L45 534L45 435L129 435L129 153Q129 74 166 37Q204 0 284 0Z'],
  [1350, false, 'M246 -12Q320 -12 365 27Q392 50 407 87L409 0L526 0L526 534L398 534L398 227Q398 161 370 126Q341 92 289 92Q243 92 220 124Q198 155 198 222L198 534L70 534L70 190Q70 95 118 42Q165 -12 246 -12Z'],
  [1917, false, 'M260 -12Q316 -12 360 12Q404 36 426 79L429 0L551 0L551 710L423 710L423 458Q401 500 358 523Q316 546 260 546Q193 546 143 512Q93 478 66 415Q39 352 39 267Q39 182 66 119Q93 56 142 22Q192 -12 260 -12ZM299 92Q241 92 206 140Q172 187 172 267Q172 349 206 396Q241 442 299 442Q339 442 366 422Q394 402 408 363Q423 324 423 267Q423 211 408 172Q394 132 366 112Q339 92 299 92Z'],
  [2508, false, 'M108 -150L199 -150Q257 -150 290 -128Q322 -106 340 -56L549 534L416 534L288 141L154 534L21 534L212 21L249 21L234 -16Q227 -35 214 -43Q202 -51 176 -51L108 -51Z'],
  [3003, true, 'M39 0L185 0L185 140L39 140Z'],
];
/** The logo as graph rows, written the way you'd type them: every piece of the outlines as a line or a parabola. */
export const LOGO: (Row & { accent: boolean })[] = GLYPHS.flatMap(([left, accent, outline]) => {
  const k = 1 / 275, put = (x: number, y: number) => [(x + left - 1604) * k, (y - 300) * k]; // centred on the origin
  const n = (x: number) => String(+x.toFixed(4) + 0), plus = (x: number) => (+n(x) < 0 ? n(x) : `+${n(x)}`);
  let start = [0, 0], pen = start;
  const rows: (Row & { accent: boolean })[] = [];
  for (const [, cmd, nums] of outline.matchAll(/([MLQZ])([^MLQZ]*)/g)) {
    const [a, b, c, d] = nums.split(' ').map(Number);
    const p = pen, q = cmd === 'Z' ? start : cmd === 'Q' ? put(c, d) : put(a, b);
    pen = q;
    if (cmd === 'M') start = q;
    if (cmd === 'M' || Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-9) continue;
    // y from x where the piece runs more across than up, x from y elsewhere
    const v = Math.abs(q[0] - p[0]) >= Math.abs(q[1] - p[1]) ? 0 : 1, o = 1 - v;
    const step = (q[o] - p[o]) / (q[v] - p[v]);
    let r = `${n(step)}${'xy'[v]}${plus(p[o] - step * p[v])}`;
    if (cmd === 'Q') {
      const ctrl = put(a, b), m = [0, 1].map((i) => (p[i] + 2 * ctrl[i] + q[i]) / 4); // halfway along: the parabola goes through it and both ends
      const s = (m[o] - p[o]) / (m[v] - p[v]), bend = ((q[o] - m[o]) / (q[v] - m[v]) - s) / (q[v] - p[v]);
      r = `${n(bend)}${'xy'[v]}^2${plus(s - bend * (p[v] + m[v]))}${'xy'[v]}${plus(p[o] - s * p[v] + bend * p[v] * m[v])}`;
    } else if (+n(step) === 0) r = n(p[o]);
    const [lo, hi] = [p[v], q[v]].sort((x, y) => x - y);
    rows.push({ accent, l: 'yx'[v], r: `${r} {${n(lo)}<${'xy'[v]}<${n(hi)}}` });
  }
  return rows;
});
/** Curves that meet end to end, joined into outlines that can be filled in. */
export function outlines(plots: Plot[]): [x: number, y: number][][] {
  const N = 16, near = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02;
  const out: [number, number][][] = [];
  let alone = false; // the last outline is one curve so far, so it could still run either way
  for (const p of plots) {
    const piece = Array.from({ length: N + 1 }, (_, i): [number, number] => {
      const t = p.lo + ((p.hi - p.lo) * i) / N, u = p.fn({ [p.v]: t });
      return p.across === 'x' ? [t, u] : [u, t];
    }).filter((c) => c.every(Number.isFinite));
    if (!piece.length) continue;
    const line = out.at(-1), ends = [piece[0], piece.at(-1)!];
    if (line && alone && !ends.some((e) => near(line.at(-1)!, e)) && ends.some((e) => near(line[0], e))) line.reverse();
    if (line && near(line.at(-1)!, ends[1])) piece.reverse();
    alone = !(line && near(line.at(-1)!, piece[0]));
    alone ? out.push(piece) : line!.push(...piece);
  }
  return out;
}

// ---------- what's saved: rows, and the groups they sit in ----------
/** c: its colour's place in the calculator's list, kept for good so deleting a row never repaints the others. */
export type GraphRow = Row & { id: string; c: number; group?: string; hidden?: boolean; slider?: boolean };
export type Group = { id: string; name: string; folded: boolean; hidden: boolean };
export type GraphState = { rows: GraphRow[]; groups: Group[] };
export const LOGO_ID = 'logo';
export const logoRows = (): GraphRow[] => LOGO.map(({ l, r, accent }, i) => ({ id: `l${i}`, l, r, c: accent ? 0 : 3, group: LOGO_ID }));

/** The first graph: whatever was there before groups existed, and the logo folded away at the end. */
export function firstGraph(old: Row[]): GraphState {
  const rows: GraphRow[] = (old.length ? old : [{ l: 'y', r: '' }]).map(({ l, r }, i) => ({ id: `r${i}`, l, r, c: i % 5 }));
  return { rows: [...rows, ...logoRows()], groups: [{ id: LOGO_ID, name: '/study.', folded: true, hidden: rows.some((r) => r.r.trim()) }] };
}

/** Graphs saved while the logo was drawn with strokes (rows called logo0, logo1…) get the new one. */
export const newLogo = (s: GraphState): GraphState => ({ ...s, rows: [...s.rows.filter((r) => r.group !== LOGO_ID), ...logoRows()] });

/** The logo steps aside when something new is typed, and comes back once the graph is empty again. */
export function minded(prev: GraphState, next: GraphState): GraphState {
  const filled = (s: GraphState) => s.rows.filter((r) => r.group !== LOGO_ID && r.r.trim());
  const before = new Set(prev.rows.filter((r) => r.r.trim()).map((r) => r.id)), now = filled(next);
  const hidden = now.some((r) => !before.has(r.id)) ? true : !now.length && filled(prev).length ? false : null;
  return hidden === null ? next : { ...next, groups: next.groups.map((g) => (g.id === LOGO_ID ? { ...g, hidden } : g)) };
}
