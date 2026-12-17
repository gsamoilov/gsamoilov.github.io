import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useLocation } from 'preact-iso';
import { companionHref, usePlaying, type PlayingGame } from '../lib/playing';
import { Poster } from './Poster';
import type { CrystalControls } from '../three/saveCrystal';
import { ASTRAL_PYLON, PEEK_EVENT, themeById, useTheme } from '../lib/theme';

// remembered across page changes, so coming back home still shows the astral pylon while the infection is out
let astralOut = false;
addEventListener('samoilov:astral', (e) => (astralOut = !!(e as CustomEvent<boolean>).detail));

/** "Continue where you left off": shown when you tap the save point with several saved games. */
function SavePicker({ games, onClose }: { games: PlayingGame[]; onClose: () => void }) {
  // the tutorial passes the game you just marked (?game=steam:367520): it's lit up in the list
  const mark = new URLSearchParams(location.search).get('game');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []);
  return (
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker" role="dialog" aria-modal="true" aria-labelledby="picker-title">
        <div class="picker-head">
          <h2 id="picker-title">Continue where you left off</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <ul class="picker-list">
          {games.map((g) => (
            <li class={mark === `${g.platform}:${g.game_id}` ? 'is-yours' : ''}>
              <a href={companionHref(g.platform, g.game_id)} onClick={onClose}>
                <span class="picker-cover">
                  <Poster appid={g.platform === 'steam' ? Number(g.game_id) : 0} src={g.platform === 'steam' ? undefined : g.cover_url ?? ''} name={g.game_name} caption={false} />
                </span>
                <span class="picker-name">{g.game_name || 'Loading name…'}</span>
                {mark === `${g.platform}:${g.game_id}` ? <span class="pill picker-yours">Just saved</span> : <span class="picker-go" aria-hidden="true">→</span>}
              </a>
            </li>
          ))}
        </ul>
        <p class="muted small">These are the games you've marked as Playing. Reorder, add or remove them with the pencil on the Playing tab.</p>
      </div>
    </div>
  );
}

/** The home page centrepiece. three.js loads after the page is up, so it never slows first paint. */
export function SaveCrystal() {
  const el = useRef<HTMLDivElement>(null);
  const ctl = useRef<CrystalControls | null>(null);
  const playing = usePlaying();
  const { route } = useLocation();
  const [picking, setPicking] = useState(false);
  const theme = useTheme();
  const games = playing.games;
  const latest = useRef(games);
  latest.current = games;
  const active = games.length > 0;
  const lookRef = useRef(astralOut && theme.crystal.shape === 'pylon' ? ASTRAL_PYLON : theme.crystal);

  useEffect(() => {
    let cancelled = false;
    const start = () =>
      import('../three/saveCrystal').then(({ mountSaveCrystal }) => {
        if (cancelled || !el.current) return;
        ctl.current = mountSaveCrystal(el.current, () => {
          const g = latest.current;
          if (g.length === 1) route(companionHref(g[0].platform, g[0].game_id));
          else if (g.length > 1) setPicking(true);
          else document.getElementById('game-q')?.focus();
        }, lookRef.current);
        ctl.current.setActive(latest.current.length > 0);
      });
    const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 200));
    idle(start);
    return () => {
      cancelled = true;
      ctl.current?.stage.dispose();
      ctl.current = null;
    };
  }, []);

  // theme change: swap the model in the same renderer (rebuilding WebGL made switching laggy)
  useEffect(() => {
    if (lookRef.current === theme.crystal) return;
    lookRef.current = theme.crystal;
    ctl.current?.setLook(theme.crystal);
  }, [theme.id]);

  // the overworld's "astrum" secret: while the astral infection is out, the pylon turns astral too
  useEffect(() => {
    const on = (e: Event) => {
      if (theme.crystal.shape !== 'pylon') return;
      const look = (e as CustomEvent<boolean>).detail ? ASTRAL_PYLON : theme.crystal;
      if (lookRef.current === look) return;
      lookRef.current = look;
      ctl.current?.setLook(look);
    };
    addEventListener('samoilov:astral', on);
    return () => removeEventListener('samoilov:astral', on);
  }, [theme.id]);

  // a theme previewed in the theme menu: its gem, until the preview ends
  useEffect(() => {
    let peeked: string | null = null;
    const on = (e: Event) => {
      const id = (e as CustomEvent<string | null>).detail;
      if (id === peeked) return; // no rebuild for nothing
      peeked = id;
      ctl.current?.setLook(id ? themeById(id).crystal : lookRef.current);
    };
    addEventListener(PEEK_EVENT, on);
    return () => removeEventListener(PEEK_EVENT, on);
  }, []);

  useEffect(() => ctl.current?.setActive(active), [active]);

  const hint = games.length > 1 ? `Tap to continue (${games.length} saved games)` : games.length === 1 ? `Tap to continue ${games[0].game_name || 'your game'}` : 'Mark a game as Playing and it waits here';
  return (
    <>
      <div class={`crystal ${active ? 'is-active' : ''}`} ref={el} role="img" aria-label={`Save point. ${hint}`}>
        <span class="crystal-aura" aria-hidden="true" />
        <span class={`crystal-hint ${games.length ? 'is-cta' : ''}`}>{hint}</span>
      </div>
      {/* rendered on <body>: the home hero is transformed while pinned, which would trap a fixed overlay inside it */}
      {picking && createPortal(<SavePicker games={games} onClose={() => setPicking(false)} />, document.body)}
    </>
  );
}
