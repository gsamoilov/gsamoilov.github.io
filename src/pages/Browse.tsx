import { getUpcoming } from '../platform/steamClient';
import { chartWithout, SoftwareToggle, useShowSoftware } from '../lib/software';
import { FloatTip } from '../components/FloatTip';
import { PlatformIcon } from '../components/PlatformBadges';
import { groupPlatforms } from '../lib/platforms';
import { untilText } from '../lib/time';
import { useEffect, useState } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import { GameSearch } from '../components/GameSearch';
import { Poster } from '../components/Poster';
import { PosterRow } from '../components/PosterRow';
import { getCharts, getIgdbGame, hitHref, searchGames, type ChartEntry } from '../platform/steamClient';
import { formatCount, useAsync } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { setPlayingGame, usePlaying } from '../lib/playing';
import { Wiki, useWikiMatch } from '../components/game/Wiki';
import { IconPlay } from '../components/Icons';
import { NotFound } from './NotFound';
import { normName } from '../../supabase/functions/_shared/names';
import { CompanionLayout, ConsolePanel, ConsoleStats, useConsoleGame, type CompanionPlatform } from '../components/companion/Companion';
import { GameTitle } from '../components/GameTitle';

/** /search?q=… — full results from every platform. */
export function SearchPage() {
  const { query, route } = useLocation();
  const q = (query.q ?? '').trim();
  const res = useAsync(q.length >= 2 ? () => searchGames(q) : null, [q]);
  // ?open: a link to a game we only know by name (a console game) — go straight to its page when the name matches exactly
  const exact = query.open !== undefined && res.status === 'ok' ? res.data.results.find((h) => normName(h.name) === normName(q)) : undefined;
  useEffect(() => void (exact && route(hitHref(exact), true)), [exact]);
  useEffect(() => void (document.title = q ? `${q} · search · samoilov.org` : 'Search · samoilov.org'), [q]);
  if (exact) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  return (
    <div class="wrap browse-page">
      <h1 class="page-title">Search</h1>
      <GameSearch key={q} initial={q} />
      {res.status === 'loading' && <div class="poster-grid">{[0, 1, 2, 3, 4, 5].map(() => <div class="poster skel" />)}</div>}
      {res.status === 'error' && <p class="muted">{res.error}</p>}
      {res.status === 'ok' && !!res.data.people?.length && (
        <section class="people-results">
          <h2 class="sub-head">People on samoilov</h2>
          <ul class="friend-list">
            {res.data.people.map((p) => (
              <li class="friend"><a href={`/u/${p.steamid}`}><img src={p.avatar} alt="" width={32} height={32} loading="lazy" /><span class="friend-name">{p.name}</span></a></li>
            ))}
          </ul>
        </section>
      )}
      {res.status === 'ok' && (
        res.data.results.length ? (
          <>
            <p class="page-lead">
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
  return (
    <FloatTip tip={label}>
      <span class={`pill ${kind === 'trending' ? 'pill-good' : ''}`} aria-label={label}>{text}</span>
    </FloatTip>
  );
}

/** What a chart shows: software left out unless asked for; Trending keeps only games that still climbed. */
const shownChart = (data: ChartEntry[], kind: 'popular' | 'trending', sw: boolean) =>
  chartWithout(data, sw).filter((e) => kind === 'popular' || e.change === null || e.change > 0);


const chartMeta = (e: ChartEntry, kind: 'popular' | 'trending') =>
  kind === 'trending'
    ? e.lastWeekRank ? <>#{e.lastWeekRank} <b>→ #{e.rank}</b></> : <>New at <b>#{e.rank}</b></>
    : e.current != null ? <><b>{formatCount(e.current)}</b> playing now</> : <><b>{formatCount(e.peak)}</b> peak this week</>;

/** /trending and /popular — Steam's weekly most-played chart, two views. */
export function ChartPage({ kind }: { kind: 'popular' | 'trending' }) {
  const chart = useAsync(() => getCharts(kind), [kind]);
  const [sw] = useShowSoftware();
  const list = chart.status === 'ok' ? shownChart(chart.data, kind, sw) : [];
  const swCount = chart.status === 'ok' ? chart.data.filter((e) => e.software).length : 0;
  const title = kind === 'trending' ? 'Trending on Steam' : 'Popular on Steam';
  useEffect(() => void (document.title = `${title} · samoilov.org`), [title]);
  return (
    <div class="wrap browse-page">
      <div class="section-head"><h1 class="page-title">{title}</h1><SoftwareToggle count={swCount} /></div>
      <p class="page-lead">
        {kind === 'trending'
          ? 'Climbing Steam’s weekly top 100. ▲ 12 = up 12 places since last week, NEW = just entered.'
          : 'Steam’s most-played games this week, with how many are in each right now.'}
      </p>
      {chart.status === 'loading' && <div class="poster-grid">{Array.from({ length: 12 }, () => <div class="poster skel" />)}</div>}
      {chart.status === 'error' && <p class="muted">{chart.error}</p>}
      {chart.status === 'ok' && (
        <div class="poster-grid">
          {list.map((e) => (
            <div class="hit-card">
              <Poster appid={e.appid} src={e.cover} name={e.name || `Steam app ${e.appid}`} href={`/game/${e.appid}`} badge={<ChartBadge e={e} kind={kind} />} />
              <span class="hit-meta">{chartMeta(e, kind)}</span>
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
  const [sw] = useShowSoftware();
  if (chart.status === 'error') return null;
  return (
    <section class="section">
      <div class="section-head">
        <div>
          <h2>{kind === 'trending' ? 'Trending on Steam' : 'Popular on Steam'}</h2>
          <p class="section-sub">{kind === 'trending' ? 'Climbing the most-played chart this week' : 'The most played right now'}</p>
        </div>
        <span class="section-acts">
          <SoftwareToggle count={chart.status === 'ok' ? chart.data.slice(0, count).filter((e) => e.software).length : 0} />
          <a class="eyebrow" href={`/${kind}`}>See all →</a>
        </span>
      </div>
      <PosterRow>
        {chart.status === 'ok'
          ? shownChart(chart.data, kind, sw).slice(0, count).map((e, i) => (
              <Poster appid={e.appid} src={e.cover} name={e.name || `Steam app ${e.appid}`} href={`/game/${e.appid}`} eager={i < 4} badge={<ChartBadge e={e} kind={kind} />} />
            ))
          : Array.from({ length: 6 }, () => <div class="poster skel" />)}
      </PosterRow>
    </section>
  );
}

/** A cover's bottom edge: one small mark per platform family (PC, PlayStation, Xbox, Switch…), names in the label. */
function PlatIcons({ platforms }: { platforms: string[] }) {
  const groups = groupPlatforms(platforms);
  if (!groups.length) return null;
  return (
    <span class="poster-plats" role="img" aria-label={`On ${groups.map((g) => g.label).join(', ')}`}>
      {groups.map((g) => (g.family === 'other' ? null : <PlatformIcon family={g.family} />))}
    </span>
  );
}

/** Home: the most anticipated games coming out soon (IGDB), soonest first. */
export function ComingSoonRow() {
  const list = useAsync(() => getUpcoming(), []);
  if (list.status === 'error' || (list.status === 'ok' && !list.data.length)) return null;
  return (
    <section class="section">
      <div class="section-head">
        <h2>Coming soon</h2>
        <span class="eyebrow">Most anticipated · next 6 months</span>
      </div>
      <PosterRow>
        {list.status === 'ok'
          ? list.data.map((g) => (
              <div class="hit-card soon-card">
                <Poster appid={0} src={g.cover} name={g.name} href={g.appid ? `/game/${g.appid}` : `/g/${g.igdbId}`}
                  badge={<FloatTip tip={`Out ${new Date(g.releaseAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })}`}><span class="pill">{untilText(g.releaseAt)}</span></FloatTip>}
                  foot={<PlatIcons platforms={g.platforms} />} />
              </div>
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
  const psn = useConsoleGame('psn', userId, name);
  const xbox = useConsoleGame('xbox', userId, name);
  const [platform, setPlatform] = useState<CompanionPlatform>('psn');
  // start on whichever console you've actually played it on
  useEffect(() => {
    if (xbox.game && !psn.game) setPlatform('xbox');
  }, [!!xbox.game, !!psn.game]);

  useEffect(() => {
    if (g.status === 'ok' && g.data.appid) route(`/game/${g.data.appid}/play`, true);
    if (name) document.title = `${name} · companion · samoilov.org`;
  }, [g.status, name]);

  if (!valid) return <NotFound />;
  if (g.status === 'error') return <div class="wrap empty-page"><p class="muted">{g.error}</p></div>;
  if (g.status !== 'ok' || g.data.appid) return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
  const d = g.data;
  const on = playing.isPlayingGame('igdb', String(id));
  const why = (c: ReturnType<typeof useConsoleGame>) => (!userId ? 'sign in' : !c.linked ? 'not linked' : c.loading ? '…' : !c.game ? 'not played' : undefined);
  const view = platform === 'xbox' ? xbox : psn;
  const consolePlatform = platform === 'xbox' ? 'xbox' : 'psn';

  return (
    <CompanionLayout
      cover={<Poster appid={0} src={d.cover} name={d.name} caption={false} eager />}
      title={<GameTitle appid={null} name={d.name} />}
      platformsText={d.platforms.slice(0, 5).join(' · ')}
      platform={consolePlatform}
      setPlatform={setPlatform}
      available={{
        pc: { ok: false, why: 'not on Steam' },
        // views are always selectable here: they explain what's missing (link your account, etc.)
        psn: { ok: true, ...(why(psn) ? { why: why(psn) } : {}) },
        xbox: { ok: true, ...(why(xbox) ? { why: why(xbox) } : {}) },
      }}
      stats={<ConsoleStats c={view} platform={consolePlatform} />}
      actions={
        <>
          <button
              class="btn btn-ghost btn-sm"
              aria-pressed={on}
              disabled={playing.status !== 'ok'}
              onClick={() => setPlayingGame(userId, { platform: 'igdb', id: String(id), name: d.name, cover: d.cover }, !on)}
            >
              <IconPlay class="ic" /> {on ? 'Playing' : 'Mark as Playing'}
            </button>
          <a class="btn btn-ghost btn-sm" href={`/g/${id}`}>Game info</a>
        </>
      }
      achievements={<ConsolePanel c={view} platform={consolePlatform} />}
      wiki={<Wiki gameName={d.name} match={match} />}
      notes={{ gameId: id, platform: 'igdb', userId }}
    />
  );
}
