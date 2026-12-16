import { useEffect, useRef, useState } from 'preact/hooks';
import { getCharts, type ChartEntry } from '../platform/steamClient';
import { Poster } from './Poster';
import { IconArrow } from './Icons';
import type { D20Controls } from '../three/d20';
import { useTheme } from '../lib/theme';
import { IconDice } from './Icons';

/** "I'm feeling lucky": flick the D20 (or tap Roll). The number picks a game from Steam's Trending list. */
export function LuckyD20() {
  const el = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLElement>(null);
  const theme = useTheme();
  const ctl = useRef<D20Controls | null>(null);
  const lookRef = useRef(theme.die);
  const [state, setState] = useState<{ kind: 'ready' } | { kind: 'rolling' } | { kind: 'result'; n: number; game: ChartEntry | null }>({ kind: 'ready' });

  useEffect(() => {
    let cancelled = false;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      import('../three/d20').then(({ mountD20 }) => {
        if (cancelled || !el.current) return;
        ctl.current = mountD20(
          el.current,
          async (n) => {
            if (n === 20) dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'nat20' }));
            let list: ChartEntry[] = [];
            try {
              list = (await getCharts('trending')).filter((e) => !e.software);
              if (list.length < 5) list = (await getCharts('popular')).filter((e) => !e.software);
            } catch {
              /* show the number without a game */
            }
            setState({ kind: 'result', n, game: list.length ? list[(20 - n) % list.length] /* reversed: a 20 is the biggest climber, a 1 the 20th */ : null });
          },
          () => setState({ kind: 'rolling' }),
          card.current ?? undefined,
          lookRef.current,
        );
      });
    }, { rootMargin: '200px' });
    if (el.current) io.observe(el.current);
    return () => {
      cancelled = true;
      io.disconnect();
      ctl.current?.stage.dispose();
      ctl.current = null;
    };
  }, []);

  useEffect(() => {
    if (lookRef.current === theme.die) return;
    lookRef.current = theme.die;
    ctl.current?.setLook(theme.die);
  }, [theme.id]);

  return (
    <section class="section lucky" aria-label="I'm feeling lucky" ref={card}>
      <div class="lucky-die" ref={el}>
        <span class="crystal-hint">Flick to roll</span>
      </div>
      <div class="lucky-body">
        <p class="eyebrow">I'm feeling lucky</p>
        <h2>Roll for your next game.</h2>
        {state.kind === 'ready' && (
          <p class="muted">
            Flick the die (anywhere in this box works), or tap Roll. The number it lands on picks a game from what's <b>trending on Steam right now</b>.
            Roll a 20 and you get the biggest climber this week; the lower the roll, the further down the list.
          </p>
        )}
        {state.kind === 'rolling' && <p class="muted" aria-live="polite">Rolling…</p>}
        {state.kind === 'result' && (
          <div class="lucky-result" aria-live="polite">
            <p>
              You rolled a <b class="lucky-n">{state.n}</b>
              {state.game ? <> → <b>{state.game.name || `Steam app ${state.game.appid}`}</b></> : '.'}
            </p>
            {state.game && (
              <a class="lucky-card" href={`/game/${state.game.appid}`}>
                <Poster appid={state.game.appid} name={state.game.name} caption={false} />
                <span class="btn btn-primary btn-sm">Open companion <IconArrow class="ic" /></span>
              </a>
            )}
          </div>
        )}
        <button class="btn btn-ghost" onClick={() => ctl.current?.roll()} disabled={state.kind === 'rolling'}>
          <IconDice class="ic" /> Roll
        </button>
      </div>
    </section>
  );
}
