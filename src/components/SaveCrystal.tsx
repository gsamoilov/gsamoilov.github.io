import { useEffect, useRef } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { usePlaying, gameHref } from '../lib/playing';
import type { CrystalControls } from '../three/saveCrystal';

/** The home page centrepiece. three.js loads after the page is up, so it never slows first paint. */
export function SaveCrystal() {
  const el = useRef<HTMLDivElement>(null);
  const ctl = useRef<CrystalControls | null>(null);
  const playing = usePlaying();
  const { route } = useLocation();
  const target = useRef<string | null>(null);

  const current = playing.games.find((g) => g.game_id === localStorage.getItem('samoilov:playing-tab')) ?? playing.games[0];
  target.current = current ? gameHref(current.platform, current.game_id) : null;

  useEffect(() => {
    let cancelled = false;
    const start = () =>
      import('../three/saveCrystal').then(({ mountSaveCrystal }) => {
        if (cancelled || !el.current) return;
        ctl.current = mountSaveCrystal(el.current, () => {
          if (target.current) route(target.current);
          else document.getElementById('game-q')?.focus();
        });
        ctl.current.setActive(!!target.current);
      });
    const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
    idle(start);
    return () => {
      cancelled = true;
      ctl.current?.stage.dispose();
      ctl.current = null;
    };
  }, []);

  useEffect(() => ctl.current?.setActive(!!target.current), [target.current]);

  return (
    <div
      class="crystal"
      ref={el}
      role="img"
      aria-label={current ? `Save crystal. Tap to continue ${current.game_name}` : 'Save crystal. Drag to spin'}
      title={current ? `Tap to continue ${current.game_name}` : 'Drag to spin'}
    >
      <span class="crystal-hint">{current ? `Tap to continue ${current.game_name}` : 'Drag to spin'}</span>
    </div>
  );
}
