import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { THEMES, peekTheme, setTheme, themeById, useMenuThemes, useTheme, variantsOf } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import { showStillBackdrop } from '../lib/backdrop';

/**
 * Splits n tiles into rows of near-equal size (at most `max` per row), preferring a column count that divides
 * n exactly. Every row then stretches to the full width, so the tiles always form a clean rectangle.
 * Returns the grid's column count (a common multiple of the row sizes) and how many columns each tile spans.
 */
export function rectLayout(n: number, max: number): { cols: number; spans: number[] } {
  if (n <= 0) return { cols: 1, spans: [] };
  max = Math.max(1, Math.min(max, n));
  let rows = Math.ceil(n / max);
  for (let c = max; c >= Math.ceil(max * 0.6); c--) if (n % c === 0) { rows = n / c; break; }
  const base = Math.floor(n / rows), extra = n % rows;
  const sizes = Array.from({ length: rows }, (_, i) => base + (i < extra ? 1 : 0));
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const cols = [...new Set(sizes)].reduce((l, k) => (l * k) / gcd(l, k), 1);
  return { cols, spans: sizes.flatMap((k) => Array(k).fill(cols / k)) };
}

const PEEK_MS = 280;

/**
 * Palette button in the top bar. Opens a full-screen theme picker; resting the pointer on a theme (or holding a
 * finger on it) previews its colours without the animated background, and clicking picks it. Stays open so you
 * can try a few.
 */
/** `nudge`: show the "Check out other themes!" bubble (home page only, so it never covers a page you are using). */
export function ThemeSwitcher({ nudge }: { nudge: boolean }) {
  const current = useTheme();
  const themes = useMenuThemes();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  // a tile with unlocked takes on it (Overworld → Astral Infection) opens a little dropdown instead of picking
  const [drop, setDrop] = useState<{ id: string; x: number; y: number; w: number } | null>(null);
  const timer = useRef(0);
  const peeked = useRef<string | null>(null);

  const restore = useRef(0);
  const endPeek = () => {
    clearTimeout(restore.current);
    if (peeked.current) {
      peekTheme(null);
      showStillBackdrop(null);
    }
    peeked.current = null;
  };
  /** Leaving a tile: go back to your theme, after a beat (so sliding to the next tile doesn't flash). */
  const stopPeek = (now = false) => {
    clearTimeout(timer.current);
    if (!peeked.current) return;
    clearTimeout(restore.current);
    if (now) endPeek();
    else restore.current = window.setTimeout(endPeek, 160);
  };
  const doPeek = (id: string) => {
    clearTimeout(restore.current);
    peeked.current = id;
    peekTheme(id);
    // a still picture of that theme's background (the live one is hidden while previewing)
    showStillBackdrop(id === current.id ? null : themeById(id));
  };
  const startPeek = (id: string) => {
    clearTimeout(timer.current);
    // already previewing (moving across the grid): switch straight away; otherwise wait for a resting pointer
    if (peeked.current) doPeek(id);
    else timer.current = window.setTimeout(() => doPeek(id), PEEK_MS);
  };
  const close = () => {
    stopPeek(true);
    setHover(null);
    setDrop(null);
    setOpen(false);
  };

  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
      stopPeek(true);
    };
  }, [open]);

  // how many tiles fit across, from the grid's width
  const grid = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(6);
  useEffect(() => {
    const el = grid.current;
    if (!open || !el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const min = w < 600 ? 104 : 116;
      setFit(Math.max(2, Math.floor((w + 10) / (min + 10))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [open]);
  const layout = rectLayout(themes.length, fit);

  const shown = themeById(hover ?? current.id);
  return (
    <div class="theme-switch">
      <button class="theme-btn" aria-haspopup="dialog" aria-expanded={open} aria-label={`Theme: ${current.name}. Change theme`} onClick={() => (open ? close() : setOpen(true))}>
        <span class="theme-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(current, { glow: true }) }} />
      </button>
      {/* on the default theme, a nudge pointing at this button; gone as soon as another theme is picked */}
      {nudge && !open && current.id === THEMES[0].id && (
        <button type="button" class="theme-nudge" onClick={() => setOpen(true)}>
          Check out other themes!
        </button>
      )}
      {open && createPortal(
        <div class="theme-overlay" onClick={(e) => e.target === e.currentTarget && close()}>
          <div class="theme-menu" role="dialog" aria-modal="true" aria-label="Themes">
            <div class="theme-menu-head">
              <div>
                <p class="eyebrow">Theme</p>
                <h2 class="theme-menu-title">{shown.name}</h2>
              </div>
              <button class="picker-x" aria-label="Close" onClick={close}>✕</button>
            </div>
            <p class="theme-blurb">{shown.blurb}</p>
            <div ref={grid} class="theme-grid" role="radiogroup" aria-label="Themes" style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
              {themes.map((t, i) => {
                const variants = variantsOf(t.id);
                const face = current.variantOf === t.id ? current : t;
                return (
                <button
                  role="radio"
                  aria-checked={face === current}
                  aria-haspopup={variants.length ? 'menu' : undefined}
                  class="theme-tile"
                  style={{ gridColumn: `span ${layout.spans[i] ?? 1}`, background: `radial-gradient(circle at 50% 30%, ${t.swatch[1]}40, ${t.swatch[0]} 72%)` }}
                  onPointerEnter={(e) => {
                    setHover(t.id);
                    if (e.pointerType === 'mouse') startPeek(t.id);
                  }}
                  onPointerLeave={() => {
                    setHover(null);
                    stopPeek();
                  }}
                  onPointerDown={(e) => e.pointerType !== 'mouse' && startPeek(t.id)}
                  onPointerUp={(e) => {
                    if (e.pointerType === 'mouse') return;
                    // a long press only previews; let go to go back
                    if (peeked.current) {
                      stopPeek();
                      (e.currentTarget as HTMLElement).dataset.skipClick = '1';
                    } else clearTimeout(timer.current);
                  }}
                  onPointerCancel={() => stopPeek()}
                  onContextMenu={(e) => e.preventDefault()}
                  onFocus={() => setHover(t.id)}
                  onClick={(e) => {
                    const el = e.currentTarget as HTMLElement;
                    if (el.dataset.skipClick) return void delete el.dataset.skipClick;
                    stopPeek(true);
                    if (!variants.length) return setTheme(t.id);
                    const r = el.getBoundingClientRect();
                    setDrop(drop?.id === t.id ? null : { id: t.id, x: Math.max(8, Math.min(r.left, innerWidth - Math.max(r.width, 180) - 8)), y: r.bottom + 6 + 50 * (variants.length + 1) > innerHeight ? r.top - 6 - 50 * (variants.length + 1) : r.bottom + 6, w: r.width });
                  }}
                >
                  <span class="theme-tile-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(face) }} />
                  <span class="theme-tile-name">{face.name}{variants.length > 0 && <span class="theme-tile-caret" aria-hidden="true"> ▾</span>}</span>
                  {face.secret && <span class="theme-tile-secret">secret</span>}
                </button>
                );
              })}
            </div>
            <p class="theme-hint muted">Rest on a theme to preview it. Click to pick.</p>
          </div>
          {/* outside the menu: its scrolling box would clip the dropdown */}
          {drop && (
            <>
              <div class="theme-drop-scrim" onClick={() => setDrop(null)} />
              <div class="theme-drop" role="menu" style={{ left: `${drop.x}px`, top: `${drop.y}px`, minWidth: `${Math.max(drop.w, 180)}px` }}>
                {[themeById(drop.id), ...variantsOf(drop.id)].map((v) => (
                  <button role="menuitemradio" aria-checked={v.id === current.id} class="theme-drop-item"
                    onPointerEnter={(e) => { setHover(v.id); if (e.pointerType === 'mouse') startPeek(v.id); }}
                    onPointerLeave={() => { setHover(null); stopPeek(); }}
                    onClick={() => { stopPeek(true); setDrop(null); setTheme(v.id); }}>
                    <span class="theme-drop-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(v) }} />
                    {v.name}
                    {v.secret && <span class="theme-tile-secret">secret</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>,
        document.body,
      )}
    </div>
  );
}
