import { useEffect, useRef, useState } from 'preact/hooks';
import { useAuth } from '../lib/auth';
import { companionHref, reorderPlaying, setPlaying, setPlayingGame, usePlaying, type PlayingGame } from '../lib/playing';
import { formatPlaytime, useAsync } from '../lib/useAsync';
import { getMyStats, getRecent } from '../platform/steamClient';
import { Poster } from './Poster';
import { IconArrow, IconClock, IconPencil, IconPlay, IconTrophy } from './Icons';
import { GamePicker } from './ProfileEditor';

const TAB_KEY = 'samoilov:playing-tab';
const capsule = (appid: number | string) => `https://cdn.akamai.steamstatic.com/steam/apps/${appid}/capsule_184x69.jpg`;

function PlayingCard({ g, userId }: { g: PlayingGame; userId: string }) {
  const isSteam = g.platform === 'steam';
  const appid = isSteam ? Number(g.game_id) : 0;
  const href = companionHref(g.platform, g.game_id);
  const me = useAsync(isSteam ? () => getMyStats(appid, userId) : null, [appid, userId]);
  const stats = me.status === 'ok' ? me.data : null;
  const pct = stats && stats.achievementsTotal ? Math.round((stats.achievementsEarned / stats.achievementsTotal) * 100) : null;
  return (
    <div class="np-card">
      <a class="np-cover" href={href} aria-hidden="true" tabIndex={-1}>
        <Poster key={g.platform + g.game_id} appid={appid} src={isSteam ? undefined : g.cover_url ?? ''} name={g.game_name} caption={false} eager />
      </a>
      <div class="np-body">
        <h3>{g.game_name || `Game ${g.game_id}`}</h3>
        {isSteam && (
          <p class="np-stats">
            <span><IconClock class="ic" /> {stats?.playtimeKnown ? formatPlaytime(stats.playtimeMinutes) : '—'}</span>
            <span><IconTrophy class="ic" /> {pct !== null ? `${pct}%` : '—'}</span>
            {stats && stats.achievementsTotal > stats.achievementsEarned && (
              <span class="muted">{stats.achievementsTotal - stats.achievementsEarned} achievements left</span>
            )}
          </p>
        )}
        <div class="np-actions">
          <a class="btn btn-primary" href={href}>
            Open companion <IconArrow class="ic" />
          </a>
        </div>
      </div>
    </div>
  );
}

/**
 * Phones: the Playing games as a row of big covers you swipe through; the one in the middle is the selected game.
 * Snaps to the nearest cover; tapping a cover slides it to the middle.
 */
function CoverCarousel({ games, current, choose }: { games: PlayingGame[]; current: PlayingGame; choose: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  const raf = useRef(0);
  const centre = (id: string, smooth = true) => {
    const el = ref.current;
    const item = el?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (el && item) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  /** Size and brightness follow the finger: each cover grows and lights up as it nears the middle. */
  const paint = () => {
    const el = ref.current;
    if (!el) return null;
    const mid = el.scrollLeft + el.clientWidth / 2;
    let best: HTMLElement | null = null, bestD = Infinity;
    for (const c of el.querySelectorAll<HTMLElement>('.npc-item')) {
      const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
      const k = Math.min(1, d / (c.clientWidth + 14));
      c.style.transform = `scale(${1 - 0.14 * k})`;
      c.style.opacity = String(1 - 0.45 * k);
      if (d < bestD) [best, bestD] = [c, d];
    }
    return best;
  };
  useEffect(() => {
    centre(current.game_id, false);
    paint();
  }, [games.length]);
  const onScroll = () => {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(paint);
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const id = paint()?.dataset.id;
      if (id && id !== current.game_id) choose(id);
    }, 60);
  };
  return (
    <div class="npc">
      <div class="npc-track" ref={ref} onScroll={onScroll} role="tablist" aria-label="Your Playing games">
        {games.map((g) => (
          <button
            key={g.platform + g.game_id} class="npc-item" data-id={g.game_id} role="tab" aria-selected={g.game_id === current.game_id} aria-label={g.game_name || g.game_id}
            onClick={() => (choose(g.game_id), centre(g.game_id))}
          >
            <Poster appid={g.platform === 'steam' ? Number(g.game_id) : 0} src={g.platform === 'steam' ? undefined : g.cover_url ?? ''} name={g.game_name} caption={false} eager />
          </button>
        ))}
      </div>
      {games.length > 1 && (
        <div class="npc-dots" aria-hidden="true">
          {games.map((g) => <span class={g.game_id === current.game_id ? 'on' : ''} />)}
        </div>
      )}
    </div>
  );
}

/** Edit sheet for the Playing list: reorder (arrows), remove, and add games. */
function PlayingEditor({ userId, onClose }: { userId: string; onClose: () => void }) {
  const playing = usePlaying();
  const games = playing.games;
  const [err, setErr] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []);
  const move = async (i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= games.length) return;
    const next = [...games];
    [next[i], next[j]] = [next[j], next[i]];
    if (!(await reorderPlaying(next))) setErr('Could not save the new order. Try again.');
  };
  const remove = async (g: PlayingGame) => {
    if (!(await setPlayingGame(userId, { platform: g.platform, id: g.game_id, name: g.game_name }, false))) setErr(`Could not remove ${g.game_name}.`);
  };
  return (
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker np-editor" role="dialog" aria-modal="true" aria-labelledby="np-ed-title">
        <div class="picker-head">
          <h2 id="np-ed-title">Edit Playing</h2>
          <button class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <ul class="np-ed-list">
          {games.map((g, i) => (
            <li key={g.platform + g.game_id}>
              <span class="picker-cover">
                <Poster appid={g.platform === 'steam' ? Number(g.game_id) : 0} src={g.platform === 'steam' ? undefined : g.cover_url ?? ''} name={g.game_name} caption={false} />
              </span>
              <span class="picker-name">{g.game_name || g.game_id}</span>
              <span class="np-ed-btns">
                <button aria-label={`Move ${g.game_name} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button aria-label={`Move ${g.game_name} down`} disabled={i === games.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button class="np-ed-x" aria-label={`Remove ${g.game_name} from Playing`} onClick={() => remove(g)}>✕</button>
              </span>
            </li>
          ))}
          {!games.length && <li class="muted small">Nothing here yet. Add a game below.</li>}
        </ul>
        <GamePicker
          label="Add a game you're playing…"
          onPick={(h) =>
            void setPlayingGame(userId, h.appid ? { platform: 'steam', id: String(h.appid), name: h.name } : { platform: 'igdb', id: String(h.igdbId), name: h.name, cover: h.cover }, true)
          }
        />
        {err && <p class="error small">{err}</p>}
      </div>
    </div>
  );
}

/** Top-of-home section for signed-in users with Playing games. Several games -> tabs. */
export function NowPlaying() {
  const { session } = useAuth();
  const playing = usePlaying();
  const [sel, setSel] = useState<string | null>(() => localStorage.getItem(TAB_KEY));
  const [editing, setEditing] = useState(false);
  const games = playing.games;

  useEffect(() => {
    if (games.length && !games.some((g) => g.game_id === sel)) setSel(games[0].game_id);
  }, [games, sel]);

  if (!session || !games.length) return null;
  const current = games.find((g) => g.game_id === sel) ?? games[0];
  const choose = (id: string) => {
    setSel(id);
    localStorage.setItem(TAB_KEY, id);
  };

  return (
    <section class="now-playing" aria-label="Now playing">
      <div class="np-head">
        <span class="eyebrow"><span class="dot live" /> Now playing</span>
        <button class="np-edit" aria-label="Edit your Playing list" title="Reorder, remove or add games" onClick={() => setEditing(true)}>
          <IconPencil class="ic" />
        </button>
        {games.length > 1 && (
          <div class="np-tabs" role="tablist" aria-label="Your Playing games">
            {games.map((g) => (
              <button role="tab" aria-selected={g.game_id === current.game_id} onClick={() => choose(g.game_id)}>
                {g.game_name || g.game_id}
              </button>
            ))}
          </div>
        )}
      </div>
      <CoverCarousel games={games} current={current} choose={choose} />
      <PlayingCard key={current.game_id} g={current} userId={session.user.id} />
      {editing && <PlayingEditor userId={session.user.id} onClose={() => setEditing(false)} />}
    </section>
  );
}

/** Steam's recently played list with one-tap "mark as Playing". */
export function JumpBackIn({ limit = 6 }: { limit?: number }) {
  const { session } = useAuth();
  const playing = usePlaying();
  const userId = session?.user.id ?? null;
  const recent = useAsync(userId ? () => getRecent(userId) : null, [userId]);
  if (!userId || recent.status !== 'ok') return null;
  const list = recent.data.filter((g) => !playing.isPlaying(g.appid)).slice(0, limit);
  if (!list.length) return null;
  return (
    <section class="jump-back" aria-label="Recently played on Steam">
      <div class="section-head">
        <h2>Jump back in</h2>
        <span class="eyebrow">Played on Steam in the last 2 weeks</span>
      </div>
      <ul class="jb-list">
        {list.map((g) => (
          <li>
            <a class="jb-game" href={`/game/${g.appid}/play`}>
              <img src={capsule(g.appid)} alt="" width={92} height={35} loading="lazy" />
              <span class="jb-text">
                <span class="jb-name">{g.name || `Steam app ${g.appid}`}</span>
                <span class="jb-time">{formatPlaytime(g.minutes2Weeks)} in the last 2 weeks</span>
              </span>
            </a>
            <button
              class="btn btn-ghost btn-sm"
              aria-label={`Mark ${g.name} as Playing`}
              onClick={() => setPlaying(userId, g.appid, g.name, true)}
              disabled={playing.status !== 'ok'}
            >
              <IconPlay class="ic" /> Playing
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
