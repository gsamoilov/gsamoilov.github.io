import { useEffect, useRef, useState } from 'preact/hooks';
import { useAuth } from '../lib/auth';
import { companionHref, setPlaying, setPlayingGame, usePlaying, type PlayingGame } from '../lib/playing';
import { formatPlaytime, useAsync } from '../lib/useAsync';
import { getMyStats, getRecent } from '../platform/steamClient';
import { Poster } from './Poster';
import { IconArrow, IconClock, IconPlay, IconTrophy } from './Icons';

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
          <button class="btn btn-ghost btn-sm" onClick={() => setPlayingGame(userId, { platform: g.platform, id: g.game_id, name: g.game_name }, false)}>
            Stop playing
          </button>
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
  const centre = (id: string, smooth = true) => {
    const el = ref.current;
    const item = el?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
    if (el && item) el.scrollTo({ left: item.offsetLeft - (el.clientWidth - item.clientWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
  };
  useEffect(() => centre(current.game_id, false), []);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      const mid = el.scrollLeft + el.clientWidth / 2;
      let best: HTMLElement | null = null, bestD = Infinity;
      for (const c of el.querySelectorAll<HTMLElement>('.npc-item')) {
        const d = Math.abs(c.offsetLeft + c.clientWidth / 2 - mid);
        if (d < bestD) [best, bestD] = [c, d];
      }
      const id = best?.dataset.id;
      if (id && id !== current.game_id) choose(id);
    }, 90);
  };
  return (
    <div class="npc">
      <div class="npc-track" ref={ref} onScroll={onScroll} role="tablist" aria-label="Your Playing games">
        {games.map((g) => (
          <button
            class="npc-item" data-id={g.game_id} role="tab" aria-selected={g.game_id === current.game_id} aria-label={g.game_name || g.game_id}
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

/** Top-of-home section for signed-in users with Playing games. Several games -> tabs. */
export function NowPlaying() {
  const { session } = useAuth();
  const playing = usePlaying();
  const [sel, setSel] = useState<string | null>(() => localStorage.getItem(TAB_KEY));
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
