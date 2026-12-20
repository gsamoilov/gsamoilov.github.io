import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { calc, compile, fmt, type Fn } from '../math';
import { useSaved } from '../store';
import { Icon, Tabs } from '../ui';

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
  const run = () => {
    if (!live) return;
    if ('error' in live) return;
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
        <div class="spread"><h2>History</h2>{hist.length > 0 && <button class="link" onClick={() => setHist([])}>Clear</button>}</div>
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
type View = { cx: number; cy: number; scale: number }; // centre, and pixels per unit

function niceStep(pxPerUnit: number) {
  const raw = 80 / pxPerUnit; // about a line every 80 px
  const p = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
}

function Graph() {
  const [fns, setFns] = useSaved<string[]>('graph-fns', ['sin(x)', 'x^2/4']);
  const [theme] = useSaved('theme', 'paper');
  const [view, setView] = useState<View>({ cx: 0, cy: 0, scale: 40 });
  const [hover, setHover] = useState<number | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const compiled = useMemo(() => fns.map((f) => {
    if (!f.trim()) return null;
    try {
      const fn = compile(f);
      fn({ x: 1 }); // catches unknown names now, not on every point
      return { fn } as { fn: Fn };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }), [fns]);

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
    // curves: one point per pixel; a jump off the screen (like tan at 90°) breaks the line
    g.lineWidth = 2.25;
    compiled.forEach((c2, i) => {
      if (!c2 || !('fn' in c2)) return;
      g.strokeStyle = col(COLORS[i % COLORS.length]);
      g.beginPath();
      let pen = false, lastY = 0;
      for (let px = 0; px <= w; px++) {
        const x = x0 + px / view.scale;
        let y: number;
        try {
          y = c2.fn({ x });
        } catch {
          y = NaN;
        }
        const py = Y(y);
        if (!Number.isFinite(py) || (pen && Math.abs(py - lastY) > h * 2)) {
          pen = false;
          continue;
        }
        pen ? g.lineTo(px, py) : g.moveTo(px, py);
        pen = true;
        lastY = py;
      }
      g.stroke();
    });
    // the point under the pointer on each curve
    if (hover !== null) {
      const x = x0 + hover / view.scale;
      g.strokeStyle = col('--line');
      g.lineWidth = 1;
      g.beginPath(), g.moveTo(hover, 0), g.lineTo(hover, h), g.stroke();
      compiled.forEach((c2, i) => {
        if (!c2 || !('fn' in c2)) return;
        const y = c2.fn({ x });
        if (!Number.isFinite(y)) return;
        g.fillStyle = col(COLORS[i % COLORS.length]);
        g.beginPath(), g.arc(hover, Y(y), 4, 0, 7), g.fill();
        g.fillText(`(${fmt(+x.toFixed(3))}, ${fmt(+y.toFixed(3))})`, hover + 8, Y(y) - 8);
      });
    }
  }, [compiled, view, hover, theme]);

  // drag to move, wheel or buttons to zoom
  const drag = useRef<{ x: number; y: number; v: View } | null>(null);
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

  return (
    <div class="stack">
      <canvas
        ref={canvas}
        class="graph"
        role="img"
        aria-label={`Graph of ${fns.filter(Boolean).map((f) => `y = ${f}`).join(', ')}`}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, y: e.clientY, v: view };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (drag.current) {
            const d = drag.current;
            setView({ ...d.v, cx: d.v.cx - (e.clientX - d.x) / d.v.scale, cy: d.v.cy + (e.clientY - d.y) / d.v.scale });
          } else if (e.pointerType === 'mouse') setHover(e.clientX - r.left);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => setHover(null)}
      />
      <div class="row">
        <button class="btn sm" onClick={() => zoom(1.5)} aria-label="Zoom in">+</button>
        <button class="btn sm" onClick={() => zoom(1 / 1.5)} aria-label="Zoom out">−</button>
        <button class="btn sm" onClick={() => setView({ cx: 0, cy: 0, scale: 40 })}>Reset view</button>
        <span class="muted small">Drag to move. Scroll or use the buttons to zoom.</span>
      </div>
      <div class="stack tight" style="max-width:560px">
        {fns.map((f, i) => {
          const c = compiled[i];
          return (
            <div class="fn-row">
              <span class="fn-dot" style={{ background: `var(${COLORS[i % COLORS.length]})` }} />
              <span class="mono small">y =</span>
              <input class="mono" value={f} aria-label={`Function ${i + 1}`} onInput={(e) => {
                const v = e.currentTarget.value;
                setFns(fns.map((x, j) => (j === i ? v : x)));
              }} placeholder="e.g. 2x + 1" />
              <button class="icon-btn" aria-label={`Remove function ${i + 1}`} onClick={() => setFns(fns.filter((_, j) => j !== i))}><Icon name="trash" /></button>
              {c && 'error' in c && <span class="small bad" style="white-space:nowrap">{c.error}</span>}
            </div>
          );
        })}
        {fns.length < COLORS.length && <div><button class="btn sm" onClick={() => setFns([...fns, ''])}><Icon name="plus" size={15} /> Add function</button></div>}
      </div>
    </div>
  );
}
