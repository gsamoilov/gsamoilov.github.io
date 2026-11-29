import { useEffect, useRef, useState } from 'preact/hooks';
import { setTheme, THEMES, useTheme } from '../lib/theme';

/** Palette button in the top bar; opens a list of themes. */
export function ThemeSwitcher() {
  const current = useTheme();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <div class="theme-switch" ref={box}>
      <button class="theme-btn" aria-haspopup="true" aria-expanded={open} aria-label={`Theme: ${current.name}. Change theme`} onClick={() => setOpen(!open)}>
        <span class="theme-dot" style={{ background: `conic-gradient(${current.swatch[2]}, ${current.swatch[1]}, ${current.swatch[2]})` }} />
      </button>
      {open && (
        <div class="theme-menu" role="menu">
          <p class="eyebrow">Theme</p>
          {THEMES.map((t) => (
            <button
              role="menuitemradio"
              aria-checked={t.id === current.id}
              class="theme-item"
              onClick={() => {
                setTheme(t.id);
                setOpen(false);
              }}
            >
              <span class="theme-swatch" style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 0 40%, ${t.swatch[1]} 40% 70%, ${t.swatch[2]} 70%)` }} />
              <span class="theme-text">
                <b>{t.name}</b>
                <span>{t.blurb}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
