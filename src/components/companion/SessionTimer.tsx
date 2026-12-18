import { useEffect, useState } from 'preact/hooks';
import { IconPause, IconRefresh, IconResume } from '../Icons';

interface Saved { acc: number; since: number | null }
const key = (game: number | string) => `samoilov:session:${game}`;

/** h:mm:ss, or m:ss under an hour. Exported for tests. */
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

/** This tab's session time for a game so far, or null if no timer ran for it. */
export function sessionTime(game: number | string): number | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(key(game)) ?? 'null') as Saved | null;
    return v ? v.acc + (v.since !== null ? Date.now() - v.since : 0) : null;
  } catch {
    return null;
  }
}

/**
 * How long this play session has run: starts by itself when the companion opens, pause/play beside it.
 * Per tab (sessionStorage): a reload keeps counting, a new tab is a new session. It keeps running while you're
 * in the game and this tab is in the background — that's the point.
 */
export function SessionTimer({ game }: { game: number | string }) {
  const [s, setS] = useState<Saved>(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem(key(game)) ?? 'null');
      if (v && typeof v.acc === 'number') return v;
    } catch { /* corrupt: start over */ }
    return { acc: 0, since: Date.now() };
  });
  const [, tick] = useState(0);
  useEffect(() => {
    try { sessionStorage.setItem(key(game), JSON.stringify(s)); } catch { /* blocked */ }
    if (s.since === null) return;
    const id = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [s, game]);
  const running = s.since !== null;
  const ms = s.acc + (running ? Date.now() - s.since! : 0);
  return (
    <span class={`session-timer ${running ? '' : 'is-paused'}`}>
      <span class="st-time" role="timer" aria-label={`This session: ${clock(ms)}`}>{clock(ms)}</span>
      <button
        type="button"
        class="st-btn"
        aria-label={running ? 'Pause the session timer' : 'Resume the session timer'}
        onClick={() => setS(running ? { acc: ms, since: null } : { acc: s.acc, since: Date.now() })}
      >
        {running ? <IconPause /> : <IconResume />}
      </button>
      {/* back to 0:00, offered while paused so a stray tap can't wipe a running session */}
      {!running && ms > 0 && (
        <button type="button" class="st-btn" aria-label="Reset the session timer to zero" onClick={() => setS({ acc: 0, since: null })}>
          <IconRefresh />
        </button>
      )}
    </span>
  );
}
