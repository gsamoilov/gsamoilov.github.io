import { useEffect } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { GameSearch } from '../components/GameSearch';
import { Poster } from '../components/Poster';
import { PosterRow } from '../components/PosterRow';
import { getCharts, getIgdbGame, hitHref, searchGames, type ChartEntry } from '../platform/steamClient';
import { formatCount, useAsync } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { setPlayingGame, usePlaying } from '../lib/playing';
import { Wiki, useWikiMatch } from '../components/game/Wiki';
import { Notes } from '../components/game/Notes';
import { IconBook, IconNote, IconPlay } from '../components/Icons';
import { NotFound } from './NotFound';
import { ConsoleProgress } from '../components/Consoles';

/** /search?q=… — full results from every platform. */
export function SearchPage() {
  const { query } = useLocation();
  const q = (query.q ?? '').trim();
  const res = useAsync(q.length >= 2 ? () => searchGames(q) : null, [q]);
  useEffect(() => void (document.title = q ? `${q} · search · samoilov.org` : 'Search · samoilov.org'), [q]);
  return (
    <div class="wrap browse-page">
      <h1 class="page-title">Search</h1>
      <GameSearch key={q} initial={q} />
      {res.status === 'loading' && <div class="poster-grid">{[0, 1, 2, 3, 4, 5].map(() => <div class="poster skel" />)}</div>}
      {res.status === 'error' && <p class="muted">{res.error}</p>}
      {res.status === 'ok' && (
        res.data.results.length ? (
          <>
            <p class="muted small">
              {res.data.correctedTo ? (
                <>Showing results for <b>{res.data.correctedTo}</b> (you typed “{q}”) · </>
              ) : null}
              {res.data.results.length} {res.data.results.length === 1 ? 'game' : 'games'}, across all platforms
            </p>
            <div class="poster-grid">
              {res.data.results.map((h) => (
                <div class="hit-card">
                  <Poster appid={h.appid ?? 0} src={h.cover || (h.appid ? undefined : '')} name={h.name} href={hitHref(h)} />
                  <span class="hit-meta">{[h.year, h.platforms.slice(0, 3).join(' · ')].filter(Boolean).join(' — ')}</span>
                </div>
              ))}
            </div>
          </>
        ) : (
          <p class="muted">No games match “{q}”.</p>
        )
      )}
    </div>
  );
}

export const badgeExplain = (e: ChartEntry, kind: 'popular' | 'trending') =>
  kind === 'popular'
    ? `#${e.rank} most played on Steam this week`
    : e.change === null
      ? `New on Steam's top 100 most played this week (now #${e.rank})`
      : `Up ${e.change} ${e.change === 1 ? 'place' : 'places'} on Steam's most-played chart since last week (#${e.lastWeekRank} → #${e.rank})`;

function ChartBadge({ e, kind }: { e: ChartEntry; kind: 'popular' | 'trending' }) {
  const label = badgeExplain(e, kind);
  const text = kind === 'trending' ? (e.change === null ? 'NEW' : `▲ ${e.change}`) : `#${e.rank}`;
  return <span class={`pill ${kind === 'trending' ? 'pill-good' : ''}`} title={label} aria-label={label}>{text}</span>;
}

/** /trending and /popular — Steam's weekly most-played chart, two views. */
export function ChartPage({ kind }: { kind: 'popular' | 'trending' }) {
  const chart = useAsync(() => getCharts(kind), [kind]);
  const title = kind === 'trending' ? 'Trending on Steam' : 'Popular on Steam';
  useEffect(() => void (document.title = `${title} · samoilov.org`), [title]);
  return (
    <div class="wrap browse-page">
      <h1 class="page-title">{title}</h1>
      <p class="muted small">
        {kind === 'trending'
          ? 'Games climbing Steam’s weekly top 100 most played. ▲ 12 means up 12 places since last week; NEW means it just entered the chart. Biggest jumps first. Hover a badge for details.'
          : 'Steam’s most-played games this week, by peak players.'}
      </p>
      {chart.status === 'loading' && <div class="poster-grid">{Array.from({ length: 12 }, () => <div class="poster skel" />)}</div>}
      {chart.status === 'error' && <p class="muted">{chart.error}</p>}
      {chart.status === 'ok' && (
        <div class="poster-grid">
          {chart.data.map((e) => (
            <div class="hit-card">
              <Poster appid={e.appid} name={e.name || `Steam app ${e.appid}`} href={`/game/${e.appid}`} badge={<ChartBadge e={e} kind={kind} />} />
              <span class="hit-meta">{formatCount(e.peak)} peak players</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Home page row: first few of a chart, with "See all". */
export function ChartRow({ kind, count = 10 }: { kind: 'popular' | 'trending'; count?: number }) {
  const chart = useAsync(() => getCharts(kind), [kind]);
  if (chart.status === 'error') return null;
  return (
    <section class="section">
      <div class="section-head">
        <h2>{kind === 'trending' ? 'Trending on Steam' : 'Popular on Steam'}</h2>
        <a class="eyebrow" href={`/${kind}`}>See all →</a>
      </div>
      <PosterRow>
        {chart.status === 'ok'
          ? chart.data.slice(0, count).map((e, i) => (
              <Poster appid={e.appid} name={e.name || `Steam app ${e.appid}`} href={`/game/${e.appid}`} eager={i < 4} badge={<ChartBadge e={e} kind={kind} />} />
            ))
          : Array.from({ length: 6 }, () => <div class="poster skel" />)}
      </PosterRow>
    </section>
  );
}

/** /g/:id/play — companion page for a game from any platform (IGDB). Steam games redirect to theirs. */
export function IgdbCompanionPage() {
  const { params } = useRoute();
  const { route } = useLocation();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const g = useAsync(valid ? () => getIgdbGame(id) : null, [id]);
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const playing = usePlaying();
  const name = g.status === 'ok' ? g.data.name : null;
  const match = useWikiMatch(name, 0);

  useEffect(() => {
    if (g.status === 'ok' && g.data.appid) route(`/game/${g.data.appid}/play`, true);
    if (name) document.title = `${name} · companion · samoilov.org`;
  }, [g.status, name]);

  if (!valid) return <NotFound />;
  if (g.status === 'error') return <div class="wrap empty-page"><p class="muted">{g.error}</p></div>;
  if (g.status !== 'ok' || g.data.appid) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  const d = g.data;
  const on = playing.isPlayingGame('igdb', String(id));

  return (
    <>
      <section class="game-hero">
        <div class="game-hero-art" aria-hidden="true" />
        <div class="wrap game-head">
          <div class="game-cover"><Poster appid={0} src={d.cover} name={d.name} caption={false} eager /></div>
          <div class="game-meta">
            <p class="eyebrow">Companion · {d.platforms.slice(0, 4).join(' · ')}</p>
            <h1>{d.name}</h1>
            {d.developers.length > 0 && <p class="muted small">by {d.developers.slice(0, 2).join(', ')}</p>}
            <div class="game-actions">
              {userId ? (
                <button
                  class="btn btn-ghost btn-sm"
                  aria-pressed={on}
                  disabled={playing.status !== 'ok'}
                  onClick={() => setPlayingGame(userId, { platform: 'igdb', id: String(id), name: d.name, cover: d.cover }, !on)}
                >
                  <IconPlay class="ic" /> {on ? 'Playing' : 'Mark as Playing'}
                </button>
              ) : (
                <button class="btn btn-ghost btn-sm" aria-disabled="true" title="Sign in to mark games as Playing"><IconPlay class="ic" /> Mark as Playing</button>
              )}
              <a class="btn btn-ghost btn-sm" href={`/g/${id}`}>Game info</a>
            </div>
          </div>
        </div>
      </section>
      <div class="wrap igdb-grid">
        <section class="panel is-active wiki" aria-label="Wiki">
          <div class="panel-head"><IconBook class="ic" /><h2>Wiki</h2></div>
          <Wiki gameName={d.name} match={match} />
        </section>
        <aside class="igdb-side">
          <div class="panel is-active" aria-label="Where I left off">
            <div class="panel-head"><IconNote class="ic" /><h2>Where I left off</h2></div>
            <Notes appid={id} platform="igdb" userId={userId} />
          </div>
          {userId ? (
            <div class="panel is-active" aria-label="Your progress">
              <div class="panel-head"><h2>Your progress</h2></div>
              <ConsoleProgress userId={userId} gameName={d.name} />
              <p class="muted small">Shows PlayStation / Xbox progress if you've linked those accounts on your profile and played this game.</p>
            </div>
          ) : (
            <p class="muted small">Sign in and link PlayStation or Xbox on your profile to see your progress here.</p>
          )}
        </aside>
      </div>
    </>
  );
}
