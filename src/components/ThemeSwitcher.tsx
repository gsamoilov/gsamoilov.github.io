import { useEffect, useRef, useState } from 'preact/hooks';
import { setTheme, THEMES, useTheme } from '../lib/theme';
import { crystalSvg } from '../lib/crystalIcon';

/** Palette button in the top bar; opens a list of themes. */
export function ThemeSwitcher() {
  const current = useTheme();
  const [open, setOpen] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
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
        <span class="theme-ico" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(current, { glow: true }) }} />
      </button>
      {open && (
        <div class="theme-menu" role="menu" aria-label="Themes">
          <div class="theme-menu-head">
            <p class="eyebrow">Theme</p>
            <button class="picker-x" aria-label="Close" onClick={() => setOpen(false)}>✕</button>
          </div>
          <div class="theme-grid">
            {THEMES.filter((t) => !t.hubOnly).map((t) => (
              <button
                role="menuitemradio"
                aria-checked={t.id === current.id}
                class="theme-tile"
                style={{ background: `radial-gradient(circle at 50% 35%, ${t.swatch[1]}33, ${t.swatch[0]} 70%)` }}
                title={t.blurb}
                onMouseEnter={() => setHover(t.id)}
                onFocus={() => setHover(t.id)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setTheme(t.id)} // stays open so you can try a few
              >
                <span class="theme-tile-ic" aria-hidden="true" dangerouslySetInnerHTML={{ __html: crystalSvg(t) }} />
                <span class="theme-tile-name">{t.name}</span>
              </button>
            ))}
          </div>
          <p class="theme-blurb">{(THEMES.find((t) => t.id === (hover ?? current.id)) ?? current).blurb}</p>
        </div>
      )}
    </div>
  );
}
