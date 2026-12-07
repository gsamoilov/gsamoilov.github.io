import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { peekTheme, setTheme, themeById, useMenuThemes, useTheme } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';

const PEEK_MS = 280;

/**
 * Palette button in the top bar. Opens a full-screen theme picker; resting the pointer on a theme (or holding a
 * finger on it) previews its colours without the animated background, and clicking picks it. Stays open so you
 * can try a few.
 */
export function ThemeSwitcher() {
  const current = useTheme();
  const themes = useMenuThemes();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const timer = useRef(0);
  const peeked = useRef<string | null>(null);

  const stopPeek = () => {
    clearTimeout(timer.current);
    if (peeked.current) peekTheme(null);
    peeked.current = null;
  };
  const startPeek = (id: string) => {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      peeked.current = id;
      peekTheme(id);
    }, PEEK_MS);
  };
  const close = () => {
    stopPeek();
    setHover(null);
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
      stopPeek();
    };
  }, [open]);

  const shown = themeById(hover ?? current.id);
  return (
    <div class="theme-switch">
      <button class="theme-btn" aria-haspopup="dialog" aria-expanded={open} aria-label={`Theme: ${current.name}. Change theme`} onClick={() => (open ? close() : setOpen(true))}>
        <span class="theme-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(current, { glow: true }) }} />
      </button>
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
            <div class="theme-grid" role="radiogroup" aria-label="Themes">
              {themes.map((t) => (
                <button
                  role="radio"
                  aria-checked={t.id === current.id}
                  class="theme-tile"
                  style={{ background: `radial-gradient(circle at 50% 30%, ${t.swatch[1]}40, ${t.swatch[0]} 72%)` }}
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
                  onPointerCancel={stopPeek}
                  onContextMenu={(e) => e.preventDefault()}
                  onFocus={() => setHover(t.id)}
                  onClick={(e) => {
                    const el = e.currentTarget as HTMLElement;
                    if (el.dataset.skipClick) return void delete el.dataset.skipClick;
                    stopPeek();
                    setTheme(t.id);
                  }}
                >
                  <span class="theme-tile-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
                  <span class="theme-tile-name">{t.name}</span>
                  {t.secret && <span class="theme-tile-secret">secret</span>}
                </button>
              ))}
            </div>
            <p class="theme-hint muted">Rest on a theme to preview its colours. Click to pick.</p>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
