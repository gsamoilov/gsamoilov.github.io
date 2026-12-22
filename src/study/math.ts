// A small maths parser for the calculators: compiles "2sin(x)^2 + 3!" into a function. Never uses eval.
export type Fn = (vars: Record<string, number>) => number;

const FNS: Record<string, (deg: boolean) => (...a: number[]) => number> = {
  sin: (d) => (x) => Math.sin(d ? (x * Math.PI) / 180 : x),
  cos: (d) => (x) => Math.cos(d ? (x * Math.PI) / 180 : x),
  tan: (d) => (x) => {
    const r = d ? (x * Math.PI) / 180 : x;
    // at 90° the cosine is 0, give or take rounding: no answer, not a huge one
    return Math.abs(Math.cos(r)) < 1e-15 * Math.max(1, Math.abs(r)) ? NaN : Math.tan(r);
  },
  asin: (d) => (x) => Math.asin(x) * (d ? 180 / Math.PI : 1),
  acos: (d) => (x) => Math.acos(x) * (d ? 180 / Math.PI : 1),
  atan: (d) => (x) => Math.atan(x) * (d ? 180 / Math.PI : 1),
  sinh: () => Math.sinh, cosh: () => Math.cosh, tanh: () => Math.tanh,
  sqrt: () => Math.sqrt, cbrt: () => Math.cbrt, abs: () => Math.abs, exp: () => Math.exp,
  ln: () => (x) => (x > 0 ? Math.log(x) : NaN),
  // log2 and log10 are exact where Math.log(x) / Math.log(b) is a hair off
  log: () => (x, b = 10) => (!(x > 0) || !(b > 0) || b === 1 ? NaN : b === 10 ? Math.log10(x) : b === 2 ? Math.log2(x) : Math.log(x) / Math.log(b)),
  floor: () => Math.floor, ceil: () => Math.ceil, round: () => Math.round,
  min: () => Math.min, max: () => Math.max,
  nCr: () => choose, ncr: () => choose, nPr: () => arrange, npr: () => arrange,
  sum: () => (...a) => a.reduce((x, y) => x + y, 0),
  mean: () => (...a) => describe(a)?.mean ?? NaN,
  median: () => (...a) => describe(a)?.median ?? NaN,
  stdev: () => (...a) => describe(a)?.sd ?? NaN,
  stdevp: () => (...a) => describe(a)?.sdp ?? NaN,
  var: () => (...a) => (describe(a)?.sd ?? NaN) ** 2,
  varp: () => (...a) => (describe(a)?.sdp ?? NaN) ** 2,
  normcdf: () => (lo, hi, m = 0, s = 1) => (s > 0 ? phi((hi - m) / s) - phi((lo - m) / s) : NaN),
  invnorm: () => (p, m = 0, s = 1) => (p > 0 && p < 1 && s > 0 ? m + s * invPhi(p) : NaN),
  binompdf: () => (n, p, k) => (p >= 0 && p <= 1 ? choose(n, k) * p ** k * (1 - p) ** (n - k) : NaN),
  binomcdf: () => (n, p, k) => {
    let t = 0;
    for (let i = 0; i <= k; i++) t += FNS.binompdf(false)(n, p, i);
    return t;
  },
};

// ---------- statistics ----------
const whole = (...a: number[]) => a.every((x) => Number.isInteger(x) && x >= 0);
/** n choose r, multiplied up so 200 choose 2 doesn't overflow on 200! */
function choose(n: number, r: number) {
  if (!whole(n, r)) return NaN;
  if (r > n) return 0;
  let c = 1;
  for (let i = 1, k = Math.min(r, n - r); i <= k; i++) c = (c * (n - Math.min(r, n - r) + i)) / i;
  return c < 2 ** 53 ? Math.round(c) : c;
}
function arrange(n: number, r: number) {
  if (!whole(n, r)) return NaN;
  let c = 1;
  for (let i = 0; i < r && c; i++) c *= n - i;
  return c;
}
/** The standard normal's area to the left of z (Marsaglia's series, good to about 15 decimals). */
function phi(z: number) {
  if (z < -8) return 0;
  if (z > 8) return 1;
  let s = z, t = z;
  for (let i = 3; s + t !== s; i += 2) s += t = (t * z * z) / i;
  return 0.5 + (s * Math.exp((-z * z) / 2)) / Math.sqrt(2 * Math.PI);
}
function invPhi(p: number) {
  let lo = -8, hi = 8;
  for (let i = 0; i < 60; i++) phi((lo + hi) / 2) < p ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
  return (lo + hi) / 2;
}
/** One list of numbers, summed up; quartiles are the medians of the lower and upper half, as on school calculators. */
export function describe(list: number[]) {
  const n = list.length;
  if (!n) return null;
  const a = [...list].sort((x, y) => x - y);
  const mid = (l: number[]) => (l.length ? (l[(l.length - 1) >> 1] + l[l.length >> 1]) / 2 : NaN);
  const sum = a.reduce((x, y) => x + y, 0), mean = sum / n;
  const ss = a.reduce((t, x) => t + (x - mean) ** 2, 0);
  const count = new Map<number, number>();
  for (const x of a) count.set(x, (count.get(x) ?? 0) + 1);
  const most = Math.max(...count.values());
  const q1 = n > 1 ? mid(a.slice(0, n >> 1)) : a[0], q3 = n > 1 ? mid(a.slice(Math.ceil(n / 2))) : a[0];
  return { n, sum, mean, median: mid(a), mode: most > 1 ? [...count].filter(([, c]) => c === most).map(([x]) => x) : [], sd: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, sdp: Math.sqrt(ss / n), min: a[0], max: a[n - 1], q1, q3 };
}
/** The line of best fit y = mx + b through pairs, and how well it fits (r). */
export function fitLine(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 2 || n !== ys.length) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  xs.forEach((x, i) => ((sxy += (x - mx) * (ys[i] - my)), (sxx += (x - mx) ** 2), (syy += (ys[i] - my) ** 2)));
  if (!sxx) return null; // all at the same x
  return { m: sxy / sxx, b: my - (sxy / sxx) * mx, r: syy ? sxy / Math.sqrt(sxx * syy) : NaN };
}
const CONSTS: Record<string, number> = { pi: Math.PI, π: Math.PI, e: Math.E, tau: 2 * Math.PI };

/** Dividing by zero has no answer, where JavaScript says ∞. */
const over = (a: number, b: number) => (b === 0 ? NaN : a / b);

function fact(n: number) {
  if (n < 0 || !Number.isInteger(n)) return NaN;
  if (n > 170) return Infinity;
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

type Tok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };
function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  const s = src.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').replace(/√/g, 'sqrt').replace(/²/g, '^2').replace(/³/g, '^3')
    // log2(8), log₂(8) and "log2 8" are log base 2; a bare "log2" stays log(2)
    .replace(/log([₀-₉]+)/g, (_, b) => `log_${[...b].map((c) => c.charCodeAt(0) - 0x2080).join('')}`)
    .replace(/log(\d+(?:\.\d+)?)(?=\s*\(|\s+[\w.π])/g, 'log_$1');
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) i++;
    else if (/[\d.]/.test(c)) {
      const m = s.slice(i).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i)!;
      if (!m) throw new Error('Unexpected “.”');
      out.push({ t: 'num', v: parseFloat(m[0]) });
      i += m[0].length;
    } else if (/[a-zπ]/i.test(c)) {
      const m = s.slice(i).match(/^(π|[a-z]+)/i)![0];
      // "pix" or "2xsin" etc: split a run of letters into known names
      let rest = m;
      while (rest) {
        const name = Object.keys(FNS).concat(Object.keys(CONSTS), ['ans']).sort((a, b) => b.length - a.length).find((k) => rest.startsWith(k)) ?? rest[0];
        out.push({ t: 'id', v: name });
        rest = rest.slice(name.length);
      }
      i += m.length;
    } else if ('+-*/^()!,|%_'.includes(c)) {
      out.push({ t: 'op', v: c });
      i++;
    } else throw new Error(`Unexpected “${c}”`);
  }
  return out;
}

/** The names an expression leaves open: not a known function or constant, so x, y, or somebody's a or f. */
export const names = (src: string) => [...new Set(tokenize(src).flatMap((t) => (t.t === 'id' && !FNS[t.v] && !(t.v in CONSTS) ? [t.v] : [])))];
export const isConst = (name: string) => name in CONSTS;

/** User functions from the graph's other rows, like f in "f(x) = x^2". */
export type UserFns = Record<string, (x: number) => number>;
export function compile(src: string, deg = false, user: UserFns = {}): Fn {
  const toks = tokenize(src);
  let p = 0;
  const peek = () => toks[p];
  const isOp = (v: string) => peek()?.t === 'op' && peek().v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new Error(`Missing “${v}”`);
    p++;
  };
  function expr(): Fn {
    let l = term();
    while (isOp('+') || isOp('-')) {
      const op = toks[p++].v, a = l, b = term();
      l = op === '+' ? (v) => a(v) + b(v) : (v) => a(v) - b(v);
    }
    return l;
  }
  // a number, name or bracket straight after a value multiplies: 2x, 3(4), (1)(2), 2pi
  const startsValue = () => peek() && (peek().t !== 'op' || peek().v === '(' || (peek().v === '|' && absDepth === 0));
  function term(): Fn {
    let l = unary();
    for (;;) {
      if (isOp('*') || isOp('/') || isOp('%')) {
        const op = toks[p++].v, a = l, b = unary();
        l = op === '*' ? (v) => a(v) * b(v) : op === '/' ? (v) => over(a(v), b(v)) : (v) => a(v) % b(v);
      } else if (startsValue()) {
        const a = l, b = power();
        l = (v) => a(v) * b(v);
      } else return l;
    }
  }
  function unary(): Fn {
    if (isOp('-')) {
      p++;
      const a = unary();
      return (v) => -a(v);
    }
    if (isOp('+')) return p++, unary();
    return power();
  }
  function power(): Fn {
    const base = postfix();
    if (!isOp('^')) return base;
    p++;
    const e = unary(); // right-associative: 2^3^2 = 2^9
    return (v) => {
      const b = base(v), n = e(v);
      return b === 0 && n < 0 ? NaN : Math.pow(b, n);
    };
  }
  /** Is there a bracket at token i with a comma of its own in it? */
  function twoArgs(i: number) {
    for (let depth = 0, k = i; k < toks.length; k++) {
      const v = toks[k].t === 'op' ? toks[k].v : '';
      if (v === '(') depth++;
      if (v === ')') depth--;
      if (depth === 0) return false;
      if (v === ',' && depth === 1) return true;
    }
    return false;
  }
  function postfix(): Fn {
    let a = primary();
    for (;;) {
      const b = a, t = peek();
      if (isOp('!')) {
        p++;
        a = (v) => fact(b(v));
      } else if (t?.t === 'id' && /^n[cp]r$/i.test(t.v) && !twoArgs(p + 1)) {
        // "5 nCr 2", the way calculators write it; 2nCr(5,2) is still 2 × nCr(5,2)
        p++;
        const c = primary(), f = FNS[t.v](deg);
        a = (v) => f(b(v), c(v));
      } else return a;
    }
  }
  let absDepth = 0;
  function primary(): Fn {
    const t = peek();
    if (!t) throw new Error('Incomplete expression');
    p++;
    if (t.t === 'num') return () => t.v;
    if (t.t === 'op' && t.v === '(') {
      const a = expr();
      expect(')');
      return a;
    }
    if (t.t === 'op' && t.v === '|') {
      absDepth++;
      const a = expr();
      absDepth--;
      expect('|');
      return (v) => Math.abs(a(v));
    }
    if (t.t === 'id') {
      if (FNS[t.v]) {
        const f = FNS[t.v](deg);
        // log₂(8): the graph's input writes a subscript base as "log_(2)(8)"
        const base = t.v === 'log' && isOp('_') ? (p++, primary()) : null;
        if (isOp('(')) {
          p++;
          const args = [expr()];
          while (isOp(',')) p++, args.push(expr());
          expect(')');
          if (base) args[1] = base;
          return (v) => f(...args.map((a) => a(v)));
        }
        if (base) {
          const a = power();
          return (v) => f(a(v), base(v));
        }
        const a = power(); // sin x, sqrt 2
        return (v) => f(a(v));
      }
      if (t.v in CONSTS) return () => CONSTS[t.v];
      const name = t.v;
      if (user[name] && isOp('(')) {
        p++;
        const a = expr();
        expect(')');
        return (v) => user[name](a(v));
      }
      return (v) => {
        if (!(name in v)) throw new Error(`Unknown “${name}”`);
        return v[name];
      };
    }
    throw new Error(`Unexpected “${t.v}”`);
  }
  const f = expr();
  if (p < toks.length) throw new Error(`Unexpected “${(toks[p] as { v: string | number }).v}”`);
  return f;
}

/** A graph row's limits, the "{0 < x < 2}" at its end: the lowest and highest value of its variable. */
export function parseDomain(cond: string, v: string, vars: Record<string, number> = {}): { lo: number; hi: number } {
  const parts = cond.replace(/\s/g, '').split(/(<=|>=|<|>)/);
  const num = (s: string) => {
    const r = calc(s, vars);
    if ('error' in r || !Number.isFinite(r.value)) throw new Error(`Limits need numbers, like {0 < ${v} < 2}`);
    return r.value;
  };
  let lo = -Infinity, hi = Infinity;
  for (let i = 1; i < parts.length; i += 2) {
    const [a, op, b] = [parts[i - 1], parts[i][0], parts[i + 1]];
    // "a < v" or "v > a" raise the low end; the rest lower the high end
    if (b === v) op === '<' ? (lo = num(a)) : (hi = num(a));
    else if (a === v) op === '<' ? (hi = num(b)) : (lo = num(b));
    else throw new Error(`Limits are written like {0 < ${v} < 2}`);
  }
  if (parts.length < 3 || lo >= hi) throw new Error(`Limits are written like {0 < ${v} < 2}`);
  return { lo, hi };
}

/** Evaluate once; null with a reason when the input isn't valid maths. */
export function calc(src: string, vars: Record<string, number> = {}, deg = false): { value: number } | { error: string } {
  try {
    return { value: compile(src, deg)(vars) };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export const fmt = (n: number) => (!Number.isFinite(n) ? (Number.isNaN(n) ? 'undefined' : 'too large') : Math.abs(n) >= 1e12 || (n !== 0 && Math.abs(n) < 1e-6) ? n.toExponential(8).replace(/\.?0+e/, 'e') : String(+n.toPrecision(12)));
