import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { PEEK_EVENT, THEMES, peekTheme, setTheme, themeById, useMenuThemes, useTheme } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';
import { showStillBackdrop } from '../lib/backdrop';
import { usePlaying } from '../lib/playing';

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
/** the debug panel's "ask about themes again" */
export const THEME_ASK = 'samoilov:theme-ask';

/**
 * Palette button in the top bar. Opens a full-screen theme picker; resting the pointer on a theme (or holding a
 * finger on it) previews its colours without the animated background, and clicking picks it. Stays open so you
 * can try a few.
 */
/** `nudge`: show the "Check out other themes!" bubble (home page only, so it never covers a page you are using). */
/** Visits to the site (a visit = a browser tab session). */
const visits = (() => {
  try {
    let n = Number(localStorage.getItem('samoilov:visits') ?? 0);
    if (!sessionStorage.getItem('samoilov:visit')) {
      sessionStorage.setItem('samoilov:visit', '1');
      localStorage.setItem('samoilov:visits', String(++n));
    }
    return n;
  } catch {
    return 1;
  }
})();

export function ThemeSwitcher({ nudge: onHome }: { nudge: boolean }) {
  // not on someone's first look: from their second visit, or once they've marked a game as Playing
  const playingSome = usePlaying().games.length > 0;
  const nudge = onHome && (visits >= 2 || playingSome);
  const current = useTheme();
  const themes = useMenuThemes();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  // the vault: the secret themes you've unlocked, a tap away at the top of the menu
  const [vault, setVault] = useState(false);
  // the nudge goes away for good once the picker has been opened
  const [seen, setSeen] = useState(() => !!localStorage.getItem('samoilov:themes-seen'));
  // five minutes after the first nudge, still on the default theme: ask once more, with an answer to keep it ('force': debug panel)
  const [ask, setAsk] = useState<false | true | 'force'>(false);
  const onDefault = current.id === THEMES[0].id;
  useEffect(() => {
    const force = () => setAsk('force');
    addEventListener(THEME_ASK, force);
    return () => removeEventListener(THEME_ASK, force);
  }, []);
  useEffect(() => {
    if (!nudge || !onDefault || localStorage.getItem('samoilov:themes-answered')) return;
    let first = Number(localStorage.getItem('samoilov:themes-first'));
    if (!first) localStorage.setItem('samoilov:themes-first', String((first = Date.now())));
    const t = setTimeout(() => setAsk(true), Math.max(0, first + 5 * 60_000 - Date.now()));
    return () => clearTimeout(t);
  }, [nudge, onDefault]);
  const answer = (look: boolean) => {
    localStorage.setItem('samoilov:themes-answered', look ? 'look' : 'keep');
    setAsk(false);
    if (look) setOpen(true);
  };
  // previewing with the pointer at rest: the menu fades out so you see the theme; moving brings it back
  const [ghost, setGhost] = useState(false);
  // the gem swap is heavy (a new 3D model): only once the menu has faded, never while sliding across tiles
  useEffect(() => {
    dispatchEvent(new CustomEvent(PEEK_EVENT, { detail: ghost ? peeked.current : null }));
  }, [ghost]);
  const rest = useRef(0);
  const awake = () => {
    setGhost(false);
    clearTimeout(rest.current);
    rest.current = window.setTimeout(() => peeked.current && setGhost(true), 900);
  };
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
    setGhost(false);
    setOpen(false);
    setVault(false);
  };

  useEffect(() => {
    if (open && !seen) {
      localStorage.setItem('samoilov:themes-seen', '1');
      setSeen(true);
    }
  }, [open]);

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
  // the regular themes, then any secret ones you've unlocked in a section of their own
  const regular = themes.filter((t) => !t.secret), secret = themes.filter((t) => t.secret);
  const shown = themeById(hover ?? current.id);
  const main = rectLayout(regular.length, fit);
  // secret tiles: the same size as the ones above (as many to a row as the first row), not stretched
  const perRow = main.cols / (main.spans[0] ?? 1);
  const tiles = (list: typeof themes, isMain: boolean) => {
    const layout = isMain ? main : { cols: perRow, spans: list.map(() => 1) };
    return (
      <div class="theme-grid" role="radiogroup" aria-label={isMain ? 'Themes' : 'Secret themes'} style={{ gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))` }}>
        {list.map((t, i) => (
          <button
            role="radio"
            aria-checked={t.id === current.id}
            class="theme-tile"
            style={{ gridColumn: `span ${layout.spans[i] ?? 1}`, background: `radial-gradient(circle at 50% 30%, ${t.swatch[1]}40, ${t.swatch[0]} 72%), ${t.swatch[0]}` }}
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
              setTheme(t.id);
            }}
          >
            <span class="theme-tile-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
            <span class="theme-tile-name">{t.name}</span>
          </button>
        ))}
      </div>
    );
  };
  return (
    <div class="theme-switch">
      <button class="theme-btn" aria-haspopup="dialog" aria-expanded={open} aria-label={`Theme: ${current.name}. Change theme`} onClick={() => (open ? close() : setOpen(true))}>
        <span class="theme-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(current, { glow: true }) }} />
      </button>
      {/* on the default theme, a nudge pointing at this button; gone as soon as another theme is picked */}
      {!open && (ask === 'force' || (ask && nudge && onDefault)) ? (
        <div class="theme-nudge theme-ask" role="dialog" aria-label="Try another theme?">
          <p>Still on {current.name}? There are {themes.filter((t) => !t.secret).length - 1} more themes to try.</p>
          <span class="theme-ask-acts">
            <button type="button" class="btn btn-sm" onClick={() => answer(true)}>Alright, I'll check it out…</button>
            <button type="button" class="btn btn-sm btn-ghost" onClick={() => answer(false)}>I like this one</button>
          </span>
        </div>
      ) : nudge && !open && !seen && onDefault && (
        <button type="button" class="theme-nudge" onClick={() => setOpen(true)}>
          Check out other themes!
        </button>
      )}
      {open && createPortal(
        <div class={`theme-overlay ${ghost ? 'is-ghost' : ''}`} onClick={(e) => e.target === e.currentTarget && close()} onPointerMove={awake}>
          <div class="theme-menu" role="dialog" aria-modal="true" aria-label="Themes">
            <div class="theme-menu-head">
              <div>
                <p class="eyebrow">Theme</p>
                <h2 class="theme-menu-title">{shown.name}</h2>
              </div>
              <div class="theme-menu-btns">
                {secret.length > 0 && (
                  <button class={`theme-vault${vault ? ' on' : ''}`} aria-pressed={vault} onClick={() => setVault(!vault)} title={vault ? 'Back to all themes' : 'Secret themes'}>
                    {vault ? '← All themes' : <><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="12" cy="12" r="4" /><path d="M12 8v1.5M12 14.5V16M8 12h1.5M14.5 12H16M6 20v1.5M18 20v1.5" /></svg>Vault <b>{secret.length}</b></>}
                  </button>
                )}
                <button class="picker-x" aria-label="Close" onClick={close}>✕</button>
              </div>
            </div>
            <p class="theme-blurb">{shown.blurb}</p>
            <div ref={grid} class="theme-grid-wrap">{vault ? tiles(secret, false) : tiles(regular, true)}</div>
            <p class="theme-hint muted">Rest on a theme to preview it. Click to pick.</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
