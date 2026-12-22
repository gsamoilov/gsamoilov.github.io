import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { calc, fmt } from '../math';
import { LOGO, plotRows, toHtml, type Plot, type Row } from '../graph';
import { get, useSaved } from '../store';
import { Icon, IconBtn, Tabs, toast } from '../ui';
import { DumpTruck, EGGS, loadTruck } from './DumpTruck';

export function Calc() {
  const [tab, setTab] = useSaved<'sci' | 'graph'>('calc-tab', 'sci');
  return (
    <>
      <div class="head">
        <h1>Calculator</h1>
        <p>A scientific calculator and a graphing calculator. Type maths the way you'd write it: <span class="mono">2sin(x)^2</span>, <span class="mono">√16</span>, <span class="mono">5!</span></p>
      </div>
      <Tabs label="Calculator" value={tab} onChange={setTab} options={[['sci', 'Scientific'], ['graph', 'Graphing']]} />
      <div style="margin-top:20px">{tab === 'sci' ? <Scientific /> : <Graph />}</div>
    </>
  );
}

const KEYS: [string, string, string?][] = [
  ['sin(', 'sin'], ['cos(', 'cos'], ['tan(', 'tan'], ['(', '('], [')', ')'], ['⌫', '⌫', 'op'],
  ['asin(', 'sin⁻¹'], ['acos(', 'cos⁻¹'], ['atan(', 'tan⁻¹'], ['7', '7'], ['8', '8'], ['9', '9'],
  ['ln(', 'ln'], ['log(', 'log'], ['^', 'xʸ', 'op'], ['4', '4'], ['5', '5'], ['6', '6'],
  ['sqrt(', '√'], ['^2', 'x²', 'op'], ['!', 'n!', 'op'], ['1', '1'], ['2', '2'], ['3', '3'],
  ['pi', 'π'], ['e', 'e'], ['ans', 'ans'], ['0', '0'], ['.', '.'], ['/', '÷', 'op'],
  ['C', 'C', 'op'], ['%', 'mod', 'op'], ['-', '−', 'op'], ['+', '+', 'op'], ['*', '×', 'op'], ['=', '=', 'eq'],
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
    setExpr((!expr && /^[-+*/^!%]/.test(k) ? 'ans' : '') + expr + k);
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
const MAX_ROWS = 8;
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

/** One line of maths: "^" and "_" move the caret up into a power or down into a subscript; → at its end comes back out. */
function MathInput({ value, onChange, label, placeholder }: { value: string; onChange: (v: string) => void; label: string; placeholder: string }) {
  const el = useRef<HTMLDivElement>(null);
  // only a change from outside redraws the box, never while you type in it: that would throw the caret to the start
  const sent = useRef<string | null>(null);
  useEffect(() => {
    if (value !== sent.current && document.activeElement !== el.current) el.current!.innerHTML = toHtml((sent.current = value));
  }, [value]);
  const emit = () => onChange((sent.current = serialize(el.current!)));
  const caret = (node: Node, offset: number) => {
    const r = document.createRange();
    r.setStart(node, offset);
    getSelection()!.removeAllRanges();
    getSelection()!.addRange(r);
  };
  return (
    <div ref={el} class="math-in mono" contentEditable role="textbox" aria-label={label} data-placeholder={placeholder} spellcheck={false}
      onInput={emit}
      onPaste={(e) => (e.preventDefault(), document.execCommand('insertText', false, e.clipboardData?.getData('text/plain').replace(/\s+/g, ' ') ?? ''))}
      onKeyDown={(e) => {
        const sel = getSelection();
        if (!sel?.rangeCount) return;
        if (e.key === 'Enter') return e.preventDefault();
        if (e.key === '^' || e.key === '_') {
          e.preventDefault();
          const r = sel.getRangeAt(0);
          r.deleteContents();
          const box = document.createElement(e.key === '^' ? 'sup' : 'sub');
          box.textContent = '\u200b';
          r.insertNode(box);
          caret(box.firstChild!, 1);
          return emit();
        }
        if (e.key === 'ArrowRight' && sel.isCollapsed) {
          const at = sel.anchorNode!;
          const box = (at.nodeType === 3 ? at.parentElement : (at as Element))?.closest('sup, sub');
          if (!box || !el.current!.contains(box)) return;
          const rest = document.createRange();
          rest.setStart(at, sel.anchorOffset);
          rest.setEndAfter(box.lastChild ?? box);
          if (rest.toString().replace(/\u200b/g, '')) return;
          e.preventDefault();
          // step out to just after the power, making a spot to type there if there's none
          let next = box.nextSibling;
          if (!next || next.nodeType !== 3) box.after((next = document.createTextNode('')));
          if (!next.textContent) next.textContent = '\u200b'; // an empty text node can't hold the caret
          caret(next, next.textContent!.startsWith('\u200b') ? 1 : 0);
        }
      }} />
  );
}

const LOGO_PLOTS = plotRows(LOGO);

function Graph() {
  const [rows, setRows] = useSaved<Row[]>('graph-rows', (() => {
    const old = get<string[]>('graph-fns', []).filter(Boolean).map((r) => ({ l: 'y', r }));
    return old.length ? old : [{ l: 'y', r: '' }];
  })());
  const [theme] = useSaved('theme', 'paper');
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 40 });
  const [hover, setHover] = useState<{ px: number; py: number } | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const plots = useMemo(() => plotRows(rows), [rows]);
  const empty = rows.every((r) => !r.r.trim());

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
    g.lineWidth = 2.25;
    g.lineCap = 'round';
    const draw = (p: Plot, color: string) => {
      const side = p.across === 'x';
      const from = Math.max(side ? x0 : y0, p.lo), to = Math.min(side ? x1 : y1, p.hi);
      if (from > to) return;
      g.strokeStyle = color;
      g.beginPath();
      let pen = false, last = 0;
      for (let t = from; ; t = Math.min(to, t + 1 / view.scale)) {
        let u: number;
        try {
          u = p.fn({ [p.v]: t });
        } catch {
          u = NaN;
        }
        const [px, py] = side ? [X(t), Y(u)] : [X(u), Y(t)];
        const move = side ? py : px;
        if (!Number.isFinite(move) || (pen && Math.abs(move - last) > h * 2)) pen = false;
        else {
          pen ? g.lineTo(px, py) : g.moveTo(px, py);
          pen = true;
          last = move;
        }
        if (t >= to) break;
      }
      g.stroke();
    };
    g.lineWidth = empty ? 3.2 : 2.25; // the logo's strokes are as bold as its letters
    if (empty) LOGO_PLOTS.forEach((p, i) => p && 'fn' in p && draw(p, col(LOGO[i].accent ? '--acc' : '--ink')));
    plots.forEach((p, i) => p && 'fn' in p && draw(p, col(COLORS[i % COLORS.length])));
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
      plots.forEach((p, i) => {
        if (!p || !('fn' in p) || p.across !== 'x' || x < p.lo || x > p.hi) return;
        let v: number;
        try {
          v = p.fn({ [p.v]: x });
        } catch {
          return;
        }
        if (!Number.isFinite(v) || Y(v) < -10 || Y(v) > h + 10) return;
        g.fillStyle = col(COLORS[i % COLORS.length]);
        g.beginPath(), g.arc(hover.px, Y(v), 4, 0, 7), g.fill();
        g.fillText(`(${fmt(+x.toFixed(3))}, ${fmt(+v.toFixed(3))})`, hover.px + 8, Y(v) - 8);
      });
    }
  }, [plots, view, hover, theme, empty]);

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

  return (
    <div class="stack">
      <canvas
        ref={canvas}
        class="graph"
        role="img"
        aria-label={empty ? 'Empty graph showing the /study. logo' : `Graph of ${rows.filter((r) => r.r.trim()).map((r) => `${r.l || 'y'} = ${r.r}`).join(', ')}`}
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
        <span class="muted small">Drag to move, scroll to zoom. <span class="mono">^</span> types a power, <span class="mono">_</span> a log base, → steps back out. Limits go at the end: <span class="mono">{'{0 < x < 2}'}</span></span>
      </div>
      <div class="stack tight" style="max-width:640px">
        {rows.map((row, i) => {
          const p = plots[i];
          const put = (patch: Partial<Row>) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, ...patch } : x)));
          return (
            <div class="fn-row">
              <span class="fn-dot" style={{ background: `var(${COLORS[i % COLORS.length]})` }} />
              <input class="mono fn-left" value={row.l} placeholder="y" aria-label={`Left side of function ${i + 1}`} onInput={(e) => put({ l: e.currentTarget.value })} />
              <span class="mono">=</span>
              <MathInput value={row.r} label={`Right side of function ${i + 1}`} placeholder="2x + 1" onChange={(r) => put({ r })} />
              <button class="icon-btn" aria-label={`Remove function ${i + 1}`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, j) => j !== i) : [{ l: 'y', r: '' }])}><Icon name="trash" /></button>
              {p && 'error' in p && <span class="small bad fn-err">{p.error}</span>}
            </div>
          );
        })}
        {rows.length < MAX_ROWS && <div><button class="btn sm" onClick={() => setRows([...rows, { l: 'y', r: '' }])}><Icon name="plus" size={15} /> Add function</button></div>}
      </div>
    </div>
  );
}
