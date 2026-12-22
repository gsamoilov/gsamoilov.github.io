import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { calc, fmt } from '../math';
import { firstGraph, keyPoints, LOGO_ID, logoRows, minded, newLogo, outlines, plotRows, toHtml, type GraphRow, type GraphState, type Group, type Parsed, type Plot, type Row } from '../graph';
import { get, uid, useSaved } from '../store';
import { Icon, IconBtn, Tabs, toast } from '../ui';
import { Stats } from './Stats';
import { DumpTruck, EGGS, loadTruck } from './DumpTruck';

export function Calc() {
  const [tab, setTab] = useSaved<'sci' | 'graph' | 'stats'>('calc-tab', 'sci');
  return (
    <>
      <div class="head">
        <h1>Calculator</h1>
        <p>A scientific calculator, a graphing calculator and statistics. Type maths the way you'd write it: <span class="mono">2sin(x)^2</span>, <span class="mono">√16</span>, <span class="mono">5!</span></p>
      </div>
      <Tabs label="Calculator" value={tab} onChange={setTab} options={[['sci', 'Scientific'], ['graph', 'Graphing'], ['stats', 'Statistics']]} />
      <div style="margin-top:20px">{tab === 'sci' ? <Scientific /> : tab === 'graph' ? <Graph /> : <Stats />}</div>
    </>
  );
}

const KEYS: [string, string, string?][] = [
  ['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'], ['(', '('], [')', ')'], ['⌫', '⌫', 'op'],
  ['asin(', 'sin⁻¹'], ['acos(', 'cos⁻¹'], ['atan(', 'tan⁻¹'], ['7', '7'], ['8', '8'], ['9', '9'],
  ['ln(', 'ln'], ['log(', 'log'], ['^', 'xʸ', 'op'], ['4', '4'], ['5', '5'], ['6', '6'],
  ['sqrt(', '√'], ['^2', 'x²', 'op'], ['!', 'n!', 'op'], ['1', '1'], ['2', '2'], ['3', '3'],
  [' nCr ', 'nCr', 'op'], [' nPr ', 'nPr', 'op'], [', ', ',', 'op'], ['mean(', 'mean'], ['median(', 'med'], ['stdev(', 'sd'],
  ['pi', 'π'], ['e', 'e'], ['ans', 'ans'], ['0', '0'], ['.', '.'], ['/', '÷', 'op'],
  ['C', 'C', 'op'], ['%', 'mod', 'op'], ['-', '−', 'op'], ['+', '+', 'op'], ['*', '×', 'op'], ['=', '=', 'eq'],
];

// functions without a key; tapping one types it
const MORE: [string, string][] = [
  ['normcdf(', 'normcdf(low, high, mean, sd): the area under a normal curve'],
  ['invnorm(', 'invnorm(area, mean, sd): the value with that area to its left'],
  ['binompdf(', 'binompdf(n, p, k): the chance of exactly k successes'],
  ['binomcdf(', 'binomcdf(n, p, k): the chance of k successes or fewer'],
  ['stdevp(', 'stdevp(1, 2, 3): standard deviation of a whole population; stdev is for a sample'],
  ['var(', 'var(1, 2, 3): variance of a sample; varp for a whole population'],
  ['sum(', 'sum(1, 2, 3)'], ['log2(', 'log2(8): log with any base'],
];

function Scientific() {
  const [expr, setExpr] = useState('');
  const [deg, setDeg] = useSaved('calc-deg', true);
  const [hist, setHist] = useSaved<{ e: string; r: string }[]>('calc-history', []);
  const [ans, setAns] = useSaved('calc-ans', 0);
  const input = useRef<HTMLInputElement>(null);
  const live = expr.trim() ? calc(expr, { ans }, deg) : null;
  const [egg, setEgg] = useState(0);
  const isEgg = EGGS.includes(expr.trim());
  const dump = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? toast('😂😂😂') : setEgg(Date.now()));
  useEffect(() => {
    if (!isEgg) return;
    loadTruck().catch(() => {}); // ready by the time it's needed
    // wait a second: "67" may just be the start of "678*4"
    const t = setTimeout(dump, 1000);
    return () => clearTimeout(t);
  }, [expr]);
  const run = () => {
    if (!live) return;
    if ('error' in live) return;
    if (!Number.isFinite(live.value)) return; // undefined isn't an answer to keep or carry on from
    if (isEgg) dump(); // "=" says they're done typing
    setHist([{ e: expr, r: fmt(live.value) }, ...hist].slice(0, 30));
    setAns(live.value);
    setExpr('');
  };
  const press = (k: string) => {
    if (k === '=') return run();
    if (k === 'C') return setExpr('');
    if (k === '⌫') return setExpr(expr.slice(0, -1));
    // a fresh sum straight after "=" starting with an operator continues from the answer
    setExpr((!expr && /^( n|[-+*/^!%])/.test(k) ? 'ans' : '') + expr + k);
    input.current?.focus();
  };
  return (
    <div class="cols">
      {egg > 0 && <DumpTruck key={egg} onDone={() => setEgg(0)} />}
      <div class="stack">
        <div class="calc-screen">
          <input ref={input} value={expr} onInput={(e) => setExpr(e.currentTarget.value)} onKeyDown={(e) => e.key === 'Enter' && run()} placeholder="0" aria-label="Expression" inputMode="text" autoComplete="off" spellcheck={false} />
          <div class="calc-result" aria-live="polite">{!live ? fmt(ans) : 'error' in live ? <span class="small muted">{live.error}</span> : fmt(live.value)}</div>
        </div>
        <div class="spread">
          <Tabs label="Angle unit" value={deg ? 'deg' : 'rad'} onChange={(v) => setDeg(v === 'deg')} options={[['deg', 'Degrees'], ['rad', 'Radians']]} />
        </div>
        <div class="keys">
          {KEYS.map(([k, label, cls]) => <button class={cls ?? ''} onClick={() => press(k)} aria-label={label === '⌫' ? 'Backspace' : undefined}>{label}</button>)}
        </div>
        <details>
          <summary class="small muted" style="cursor:pointer">More functions</summary>
          <ul class="list" style="margin-top:8px">
            {MORE.map(([k, help]) => <li><button class="grow small" style="text-align:left" onClick={() => press(k)}><b class="mono">{help.split(')')[0]})</b>{help.slice(help.indexOf(')') + 1)}</button></li>)}
          </ul>
        </details>
      </div>
      <div class="stack tight">
        <div class="spread"><h2>History</h2>{hist.length > 0 && <IconBtn icon="erase" label="Clear history" onClick={() => setHist([])} />}</div>
        {hist.length === 0 ? <p class="empty">Results show up here. Tap one to use it again.</p> : (
          <ul class="list">
            {hist.map((h) => (
              <li><button class="grow mono" style="text-align:left" onClick={() => setExpr(h.e)}>{h.e}<small style="display:block" class="muted">= {h.r}</small></button></li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ---------- graphing ----------
const COLORS = ['--acc', '--bad', '--good', '--ink', '--muted'];
const MAX_ROWS = 40; // the logo's own rows not counted
type View = { cx: number; cy: number; scale: number }; // centre, and pixels per unit

function niceStep(pxPerUnit: number) {
  const raw = 80 / pxPerUnit; // about a line every 80 px
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
}

/** The input's text: a superscript is "^(…)", a subscript "_(…)"; the blanks that hold the caret are dropped. */
const serialize = (n: Node): string => [...n.childNodes].map((c) => {
  if (c.nodeType === 3) return c.textContent!.replace(/\u200b/g, '');
  const inner = serialize(c);
  if (c.nodeName === 'SUP') return inner && `^(${inner})`;
  if (c.nodeName === 'SUB') return inner && `_(${inner})`;
  return c.nodeName === 'BR' ? '' : inner;
}).join('');

/** One line of maths: "^" and "_" move the caret up into a power or down into a subscript; → at its end, or the small arrow
 *  that shows beside it, comes back out. */
function MathInput({ value, onChange, label, placeholder, focus }: { value: string; onChange: (v: string) => void; label: string; placeholder: string; focus?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  // the power or subscript the caret is in, and where its way out goes
  const inside = useRef<Element | null>(null);
  const [exit, setExit] = useState<{ left: number; top: number } | null>(null);
  // only a change from outside redraws the box, never while you type in it: that would throw the caret to the start
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (value !== sent.current && document.activeElement !== el.current) el.current!.innerHTML = toHtml((sent.current = value));
  }, [value]);
  useEffect(() => {
    if (focus) el.current!.focus();
  }, []);
  const emit = () => onChange((sent.current = serialize(el.current!)));
  const caret = (node: Node, offset: number) => {
    const r = document.createRange();
    r.setStart(node, offset);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
  };
  const around = () => {
    const at = getSelection()?.anchorNode;
    const box = at && (at.nodeType === 3 ? at.parentElement : (at as Element))?.closest('sup, sub');
    return box && el.current!.contains(box) && document.activeElement === el.current ? box : null;
  };
  const look = () => {
    const box = around();
    // the box being typed in makes room for the arrow
    if (box !== inside.current) inside.current?.classList.remove('in'), box?.classList.add('in');
    inside.current = box;
    if (!box) return setExit(null);
    const b = box.getBoundingClientRect(), w = el.current!.getBoundingClientRect();
    setExit({ left: Math.min(b.right, w.right - 3) - w.left - 18, top: Math.max(2, Math.min(w.height - 20, b.top - w.top + (b.height - 18) / 2)) });
  };
  useEffect(() => {
    document.addEventListener('selectionchange', look);
    return () => document.removeEventListener('selectionchange', look);
  }, []);
  const leave = (box: Element) => {
    // step out to just after it, making a spot to type there if there's none
    let next = box.nextSibling;
    if (!next || next.nodeType !== 3) box.after((next = document.createTextNode('')));
    if (!next.textContent) next.textContent = '\u200b'; // an empty text node can't hold the caret
    if (!serialize(box)) box.remove();
    el.current!.focus();
    caret(next, next.textContent!.startsWith('\u200b') ? 1 : 0);
  };
  return (
    <div class="math-wrap">
      <div ref={el} class="math-in mono" contentEditable role="textbox" aria-label={label} data-placeholder={placeholder} spellcheck={false} autocapitalize="off"
        onInput={() => (emit(), look())}
        onScroll={look}
        onBlur={look}
        onPaste={(e) => (e.preventDefault(), document.execCommand('insertText', false, e.clipboardData?.getData('text/plain').replace(/\s+/g, ' ') ?? ''))}
        // not keydown: phone keyboards don't say which key it was
        onBeforeInput={(e) => {
          const { data, inputType } = e as InputEvent;
          if (inputType !== 'insertText' || (data !== '^' && data !== '_')) return;
          e.preventDefault();
          const r = getSelection()!.getRangeAt(0);
          r.deleteContents();
          const box = document.createElement(data === '^' ? 'sup' : 'sub');
          box.textContent = '\u200b';
          r.insertNode(box);
          caret(box.firstChild!, 1);
          emit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') return e.preventDefault();
          const sel = getSelection(), box = around();
          if (e.key !== 'ArrowRight' || !box || !sel?.isCollapsed) return;
          const rest = document.createRange();
          rest.setStart(sel.anchorNode!, sel.anchorOffset);
          rest.setEndAfter(box.lastChild ?? box);
          if (rest.toString().replace(/\u200b/g, '')) return;
          e.preventDefault();
          leave(box);
        }} />
      {exit && (
        // pressing it mustn't take the caret away first
        <button type="button" class="math-exit" style={{ left: `${exit.left}px`, top: `${exit.top}px` }} tabIndex={-1} title="Step back out (→)" aria-label="Step back out"
          onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => inside.current && leave(inside.current)}><Icon name="next" size={12} /></button>
      )}
    </div>
  );
}

const isNumber = (r: string) => /^\s*[-−]?(\d+\.?\d*|\.\d+)\s*$/.test(r);

/** One equation: its eye (in the curve's colour), both sides, its group, and a slider when it's a variable that wants one. */
function EquationRow({ row, parsed, groups, dim, focus, put, move, remove, slide }: {
  row: GraphRow; parsed: Parsed; groups: Group[]; dim: boolean; focus: boolean;
  put: (patch: Partial<GraphRow>) => void; move: (to: string) => void; remove: () => void; slide: (names: string[]) => void;
}) {
  const what = `${row.l || 'y'} = ${row.r}`;
  const variable = parsed && 'value' in parsed;
  const missing = parsed && 'error' in parsed ? parsed.missing : undefined;
  return (
    <div class={`fn-row${row.hidden || dim ? ' off' : ''}`}>
      {variable ? (
        <button class={`icon-btn fn-eye${row.slider ? ' on' : ''}`} aria-pressed={!!row.slider} disabled={!isNumber(row.r)} title={!isNumber(row.r) ? 'Worked out from the others' : row.slider ? 'Hide slider' : 'Show slider'} aria-label={`Slider for ${row.l}`} onClick={() => put({ slider: !row.slider })}><Icon name="slider" /></button>
      ) : (
        <button class="icon-btn fn-eye" style={row.hidden ? undefined : { color: `var(${COLORS[row.c % COLORS.length]})` }} aria-pressed={!row.hidden} title={row.hidden ? 'Show' : 'Hide'} aria-label={`${row.hidden ? 'Show' : 'Hide'} ${what}`} onClick={() => put({ hidden: !row.hidden })}><Icon name={row.hidden ? 'eyeoff' : 'eye'} /></button>
      )}
      <input class="mono fn-left" value={row.l} placeholder="y" aria-label="Left side" autocapitalize="off" onInput={(e) => put({ l: e.currentTarget.value })} />
      <span class="mono">=</span>
      <MathInput value={row.r} label={`Right side of ${row.l || 'y'}`} placeholder="2x + 1" focus={focus} onChange={(r) => put({ r })} />
      <label class="icon-btn fn-move" title="Move to a group">
        <Icon name="folder" />
        <select value={row.group ?? ''} aria-label={`Group of ${what}`} onChange={(e) => {
          const to = e.currentTarget.value;
          e.currentTarget.value = row.group ?? ''; // the row moves; if it can't, the menu shows where it still is
          move(to);
        }}>
          <option value="">No group</option>
          {groups.map((g) => <option value={g.id}>{g.name || 'Untitled'}</option>)}
          <option value="+">+ New group…</option>
        </select>
      </label>
      <button class="icon-btn" title="Remove" aria-label={`Remove ${what}`} onClick={remove}><Icon name="trash" /></button>
      {variable && row.slider && isNumber(row.r) && (
        <label class="fn-slider small num">
          <span>−10</span>
          <input type="range" min="-10" max="10" step="0.1" value={parsed.value} aria-label={row.l} onInput={(e) => put({ r: String(+(+e.currentTarget.value).toFixed(1)) })} />
          <span>10</span>
        </label>
      )}
      {missing ? (
        <span class="fn-err fn-missing small muted">
          Add a slider for
          {missing.map((n) => <button class="chip mono" onClick={() => slide([n])}>{n}</button>)}
          {missing.length > 1 && <button class="chip" onClick={() => slide(missing)}>all</button>}
        </span>
      ) : parsed && 'error' in parsed && <span class="small bad fn-err">{parsed.error}</span>}
    </div>
  );
}

function Graph() {
  const [state, setState] = useSaved<GraphState>('graph', firstGraph(get<Row[]>('graph-rows', get<string[]>('graph-fns', []).filter(Boolean).map((r) => ({ l: 'y', r })))));
  const oldLogo = state.rows.some((r) => /^logo\d/.test(r.id));
  useEffect(() => void (oldLogo && setState(newLogo)), [oldLogo]);
  const { rows, groups } = state;
  const change = (f: (s: GraphState) => GraphState) => setState((s) => minded(s, f(s)));
  const [theme] = useSaved('theme', 'paper');
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 40 });
  const [hover, setHover] = useState<{ px: number; py: number } | null>(null);
  const [marked, setMarked] = useSaved('graph-points', true); // roots and intersections
  const canvas = useRef<HTMLCanvasElement>(null);
  const plots = useMemo(() => plotRows(rows), [rows]);
  const off = new Set(groups.filter((g) => g.hidden).map((g) => g.id));
  const shown = (r: GraphRow) => !r.hidden && !off.has(r.group ?? '');
  const points = useMemo(() => {
    const w = (canvas.current?.clientWidth || 800) / 2 / view.scale, h = (canvas.current?.clientHeight || 440) / 2 / view.scale;
    const curves = plots.filter((p, i): p is Plot => !!p && 'fn' in p && shown(rows[i]) && rows[i].group !== LOGO_ID);
    return marked ? keyPoints(curves, [view.cx - w, view.cx + w], [view.cy - h, view.cy + h]) : [];
  }, [plots, state, view, marked]);

  useEffect(() => {
    const c = canvas.current!;
    const dpr = devicePixelRatio || 1;
    const w = c.clientWidth, h = c.clientHeight;
    c.width = w * dpr;
    c.height = h * dpr;
    const g = c.getContext('2d')!;
    g.scale(dpr, dpr);
    const cs = getComputedStyle(c);
    const col = (v: string) => cs.getPropertyValue(v).trim();
    const X = (x: number) => w / 2 + (x - view.cx) * view.scale;
    const Y = (y: number) => h / 2 - (y - view.cy) * view.scale;
    const x0 = view.cx - w / 2 / view.scale, x1 = view.cx + w / 2 / view.scale;
    const y0 = view.cy - h / 2 / view.scale, y1 = view.cy + h / 2 / view.scale;
    const step = niceStep(view.scale);
    g.font = '11px "Geist Mono", ui-monospace, monospace';
    g.lineWidth = 1;
    // grid and labels
    g.strokeStyle = col('--line');
    g.fillStyle = col('--muted');
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) {
      g.beginPath(), g.moveTo(X(x), 0), g.lineTo(X(x), h), g.stroke();
      if (Math.abs(x) > step / 2) g.fillText(fmt(+x.toPrecision(10)), X(x) + 3, Math.min(Math.max(Y(0) + 13, 13), h - 4));
    }
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) {
      g.beginPath(), g.moveTo(0, Y(y)), g.lineTo(w, Y(y)), g.stroke();
      if (Math.abs(y) > step / 2) g.fillText(fmt(+y.toPrecision(10)), Math.min(Math.max(X(0) + 4, 4), w - 40), Y(y) - 3);
    }
    // axes
    g.strokeStyle = col('--muted');
    g.lineWidth = 1.25;
    g.beginPath(), g.moveTo(X(0), 0), g.lineTo(X(0), h), g.moveTo(0, Y(0)), g.lineTo(w, Y(0)), g.stroke();
    // curves: one point per pixel across their limits (ends included); a jump off the screen (like tan at 90°) breaks the line
    g.lineCap = 'round';
    const draw = (p: Plot, color: string) => {
      const side = p.across === 'x';
      const from = Math.max(side ? x0 : y0, p.lo), to = Math.min(side ? x1 : y1, p.hi);
      if (from > to) return;
      g.strokeStyle = color;
      g.beginPath();
      const at = (t: number) => {
        try {
          return p.fn({ [p.v]: t });
        } catch {
          return NaN;
        }
      };
      const put = (t: number, u: number, line: boolean) => {
        const [px, py] = side ? [X(t), Y(u)] : [X(u), Y(t)];
        line ? g.lineTo(px, py) : g.moveTo(px, py);
      };
      let pen = false, last = 0, was = from;
      for (let t = from; ; t = Math.min(to, t + 1 / view.scale)) {
        const u = at(t), move = side ? Y(u) : X(u), ok = Number.isFinite(move);
        if (ok !== pen && t > from) {
          // the curve starts or stops between two pixels: close in on where, or a circle's sides would have gaps
          let [yes, no] = ok ? [t, was] : [was, t];
          for (let i = 0; i < 14; i++) {
            const mid = (yes + no) / 2;
            Number.isFinite(at(mid)) ? (yes = mid) : (no = mid);
          }
          const edge = at(yes);
          if (Math.abs(edge * view.scale) < 1e5) put(yes, edge, pen);
          if (ok && Math.abs(edge * view.scale) < 1e5) (pen = true), (last = side ? Y(edge) : X(edge));
        }
        if (!ok || (pen && Math.abs(move - last) > h * 2)) {
          pen = false;
          if (ok) put(t, u, false), (pen = true), (last = move);
        } else {
          put(t, u, pen);
          pen = true;
          last = move;
        }
        was = t;
        if (t >= to) break;
      }
      g.stroke();
    };
    plots.forEach((p, i) => {
      if (!p || !('fn' in p) || !shown(rows[i]) || rows[i].group === LOGO_ID) return;
      g.lineWidth = 2.25;
      draw(p, col(COLORS[rows[i].c % COLORS.length]));
    });
    // the logo's equations trace its letters, which are then filled in
    COLORS.forEach((color, c) => {
      const traced = plots.filter((p, i): p is Plot => !!p && 'fn' in p && rows[i].group === LOGO_ID && rows[i].c % COLORS.length === c && shown(rows[i]));
      if (!traced.length) return;
      g.beginPath();
      for (const line of outlines(traced)) line.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))), g.closePath();
      g.fillStyle = col(color), g.fill('evenodd');
    });
    // roots and intersections, labelled where the label fits; the one under the pointer always is
    const boxes: number[][] = [];
    const nearby = hover && points.find((p) => Math.hypot(X(p.x) - hover.px, Y(p.y) - hover.py) < 14);
    const spots = nearby ? [nearby, ...points.filter((p) => p !== nearby)] : points;
    for (const p of spots) {
      const px = X(p.x), py = Y(p.y), text = `(${fmt(+p.x.toFixed(3) + 0)}, ${fmt(+p.y.toFixed(3) + 0)})`, tw = g.measureText(text).width;
      g.beginPath(), g.arc(px, py, p === nearby ? 5 : 3.5, 0, 7);
      g.fillStyle = col(p.root ? '--bg' : '--ink'), g.fill();
      g.strokeStyle = col('--ink'), (g.lineWidth = 1.5), g.stroke();
      const spot = [[8, -8], [8, 18], [-tw - 8, -8], [-tw - 8, 18]].map(([dx, dy]) => [px + dx - 2, py + dy - 11, tw + 4, 15])
        .find(([x, y, bw, bh]) => x > 0 && x + bw < w && y > 0 && y + bh < h && !boxes.some(([a, b, c, d]) => x < a + c && a < x + bw && y < b + d && b < y + bh));
      if (!spot) continue;
      boxes.push(spot);
      g.fillStyle = col('--bg'), g.fillRect(spot[0], spot[1], spot[2], spot[3]);
      g.fillStyle = col('--ink'), g.fillText(text, spot[0] + 2, spot[1] + 11);
    }
    // under the pointer: where it is, and the point on each y-curve
    if (hover) {
      const x = x0 + hover.px / view.scale, y = y1 - hover.py / view.scale;
      const dp = Math.max(0, Math.ceil(Math.log10(view.scale)));
      g.strokeStyle = col('--line');
      g.lineWidth = 1;
      g.beginPath(), g.moveTo(hover.px, 0), g.lineTo(hover.px, h), g.moveTo(0, hover.py), g.lineTo(w, hover.py), g.stroke();
      const label = `(${fmt(+x.toFixed(dp))}, ${fmt(+y.toFixed(dp))})`;
      g.fillStyle = col('--muted');
      g.fillText(label, w - g.measureText(label).width - 10, 18);
      if (!nearby) plots.forEach((p, i) => {
        if (!p || !('fn' in p) || !shown(rows[i]) || rows[i].group === LOGO_ID || p.across !== 'x' || x < p.lo || x > p.hi) return;
        let v: number;
        try {
          v = p.fn({ [p.v]: x });
        } catch {
          return;
        }
        if (!Number.isFinite(v) || Y(v) < -10 || Y(v) > h + 10) return;
        g.fillStyle = col(COLORS[rows[i].c % COLORS.length]);
        g.beginPath(), g.arc(hover.px, Y(v), 4, 0, 7), g.fill();
        g.fillText(`(${fmt(+x.toFixed(3))}, ${fmt(+v.toFixed(3))})`, hover.px + 8, Y(v) - 8);
      });
    }
  }, [plots, state, view, hover, theme, points]);

  // drag to move, wheel or buttons to zoom; a tap (no drag) shows the coordinates there, for touch screens
  const drag = useRef<{ x: number; y: number; v: View; moved: boolean } | null>(null);
  const zoom = (f: number) => setView((v) => ({ ...v, scale: Math.min(5000, Math.max(0.5, v.scale * f)) }));
  useEffect(() => {
    const c = canvas.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      // zoom towards the pointer
      const r = c.getBoundingClientRect();
      const f = Math.exp(-e.deltaY * 0.0015);
      setView((v) => {
        const scale = Math.min(5000, Math.max(0.5, v.scale * f));
        const mx = e.clientX - r.left - r.width / 2, my = e.clientY - r.top - r.height / 2;
        return { scale, cx: v.cx + mx / v.scale - mx / scale, cy: v.cy - my / v.scale + my / scale };
      });
    };
    c.addEventListener('wheel', wheel, { passive: false });
    const resize = new ResizeObserver(() => setView((v) => ({ ...v })));
    resize.observe(c);
    return () => (c.removeEventListener('wheel', wheel), resize.disconnect());
  }, []);
  const at = (e: PointerEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { px: e.clientX - r.left, py: e.clientY - r.top };
  };

  // ---------- the list ----------
  const fresh = useRef(''); // the row just added, which takes the caret
  const mine = rows.filter((r) => r.group !== LOGO_ID).length;
  const free = (rs: GraphRow[]) => [0, 1, 2, 3, 4].map((c) => [rs.filter((r) => r.group !== LOGO_ID && r.c === c).length, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1])[0][1]; // the colour used least
  const add = (group?: string) => {
    const id = (fresh.current = uid());
    change((s) => ({ ...s, rows: [...s.rows, { id, l: 'y', r: '', c: free(s.rows), group }] }));
  };
  const addGroup = (id = uid()) => {
    change((s) => ({ ...s, groups: [...s.groups, { id, name: `Group ${s.groups.length}`, folded: false, hidden: false }] }));
    return id;
  };
  const putGroup = (id: string, patch: Partial<Group>) => change((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  const list = (group?: string) => rows.map((row, i) => row.group === group && (
    <EquationRow key={row.id} row={row} parsed={plots[i]} groups={groups} dim={off.has(row.group ?? '')} focus={fresh.current === row.id}
      put={(patch) => change((s) => ({ ...s, rows: s.rows.map((x) => (x.id === row.id ? { ...x, ...patch } : x)) }))}
      move={(to) => {
        const target = to === '+' ? addGroup() : to || undefined;
        change((s) => ({ ...s, rows: [...s.rows.filter((x) => x.id !== row.id), { ...row, group: target }] }));
      }}
      remove={() => change((s) => {
        const left = s.rows.filter((x) => x.id !== row.id);
        return { ...s, rows: left.some((x) => x.group !== LOGO_ID) ? left : [{ id: uid(), l: 'y', r: '', c: 0 }, ...left] };
      })}
      slide={(names) => change((s) => {
        // the new variables go right under the equation that needs them
        const at = s.rows.findIndex((x) => x.id === row.id) + 1;
        return { ...s, rows: [...s.rows.slice(0, at), ...names.map((l) => ({ id: uid(), l, r: '1', c: 0, group: row.group, slider: true })), ...s.rows.slice(at)] };
      })} />
  ));

  return (
    <div class="stack">
      <canvas
        ref={canvas}
        class="graph"
        role="img"
        aria-label={`Graph of ${[...rows.filter((r, i) => r.group !== LOGO_ID && shown(r) && plots[i] && 'fn' in plots[i]!).map((r) => `${r.l || 'y'} = ${r.r}`), ...(rows.some((r) => r.group === LOGO_ID && shown(r)) ? ['the /study. logo'] : [])].join(', ') || 'nothing yet'}`}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, v: view, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d && (d.moved || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4)) {
            d.moved = true;
            setHover(null);
            setView({ ...d.v, cx: d.v.cx - (e.clientX - d.x) / d.v.scale, cy: d.v.cy + (e.clientY - d.y) / d.v.scale });
          } else if (!d && e.pointerType === 'mouse') setHover(at(e));
        }}
        onPointerUp={(e) => {
          if (drag.current && !drag.current.moved) setHover(at(e));
          drag.current = null;
        }}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setHover(null)}
      />
      <div class="row">
        <IconBtn icon="plus" label="Zoom in" onClick={() => zoom(1.5)} />
        <IconBtn icon="minus" label="Zoom out" onClick={() => zoom(1 / 1.5)} />
        <IconBtn icon="reset" label="Reset view" onClick={() => setView({ cx: 0, cy: 0, scale: 40 })} />
        <IconBtn icon="points" label={marked ? 'Hide roots and intersections' : 'Show roots and intersections'} on={marked} onClick={() => setMarked(!marked)} />
        <span class="muted small">Drag to move, scroll to zoom. <span class="mono">^</span> types a power, <span class="mono">_</span> a log base, → steps back out. Name a number with <span class="mono">a = 5</span>. Limits go at the end: <span class="mono">{'{0 < x < 2}'}</span></span>
      </div>
      <div class="stack tight" style="max-width:640px">
        {list()}
        {[...groups.filter((g) => g.id !== LOGO_ID), ...groups.filter((g) => g.id === LOGO_ID)].map((g) => {
          const n = rows.filter((r) => r.group === g.id).length, logo = g.id === LOGO_ID, name = g.name || 'Untitled';
          return (
            <section key={g.id} class={`fn-group${g.hidden ? ' off' : ''}`}>
              <div class="fn-group-head">
                <button class="icon-btn fn-fold" aria-expanded={!g.folded} title={g.folded ? 'Unfold' : 'Fold'} aria-label={`${g.folded ? 'Unfold' : 'Fold'} ${name}`} onClick={() => putGroup(g.id, { folded: !g.folded })}><Icon name="down" /></button>
                {logo ? <button class="fn-group-name" onClick={() => putGroup(g.id, { folded: !g.folded })}>{g.name}</button> : <input class="fn-group-name" value={g.name} placeholder="Group name" aria-label="Group name" onInput={(e) => putGroup(g.id, { name: e.currentTarget.value })} />}
                <span class="small muted num">{n}</span>
                <IconBtn icon={g.hidden ? 'eyeoff' : 'eye'} label={`${g.hidden ? 'Show' : 'Hide'} ${name}`} onClick={() => putGroup(g.id, { hidden: !g.hidden })} />
                {logo ? (
                  JSON.stringify(rows.filter((r) => r.group === LOGO_ID)) !== JSON.stringify(logoRows()) && <IconBtn icon="reset" label="Restore the logo" onClick={() => change(newLogo)} />
                ) : (
                  <>
                    {mine < MAX_ROWS && <IconBtn icon="plus" label={`Add an equation to ${name}`} onClick={() => (g.folded && putGroup(g.id, { folded: false }), add(g.id))} />}
                    <IconBtn icon="trash" label={`Remove ${name}`} onClick={() => (!n || confirm(`Remove “${name}” and its ${n} equation${n === 1 ? '' : 's'}?`)) && change((s) => {
                      const left = s.rows.filter((r) => r.group !== g.id);
                      return { groups: s.groups.filter((x) => x.id !== g.id), rows: left.some((x) => x.group !== LOGO_ID) ? left : [{ id: uid(), l: 'y', r: '', c: 0 }, ...left] };
                    })} />
                  </>
                )}
              </div>
              <div class={`fold${g.folded ? '' : ' open'}`} inert={g.folded}><div class="stack tight">{n ? list(g.id) : <p class="small muted">Nothing here yet. Use + above, or the folder button on an equation.</p>}</div></div>
            </section>
          );
        })}
        <div class="row">
          {mine < MAX_ROWS && <button class="btn sm" onClick={() => add()}><Icon name="plus" size={15} /> Add equation</button>}
          <button class="btn sm" onClick={() => addGroup()}><Icon name="folder" size={15} /> Add group</button>
        </div>
      </div>
    </div>
  );
}
