import { countTowards } from '../lib/badges';
import { PlatformBadges } from '../components/PlatformBadges';
import { attachDirectionalSnap } from '../lib/directionalSnap';
import { useEffect, useRef, useState } from 'preact/hooks';
import { useLocation, useRoute } from 'preact-iso';
import DOMPurify from 'dompurify';
import { getIgdbGame, getLanding, getMyStats, hitHref, type Landing } from '../platform/steamClient';
import { steamArt, steamStoreUrl } from '../platform/steam';
import { formatCount, formatPlaytime, timeAgo, useAsync } from '../lib/useAsync';
import { useAuth } from '../lib/auth';
import { previewTheme, themeForGame } from '../lib/theme';
import { setPlayingGame, usePlaying } from '../lib/playing';
import { Poster, SteamImg } from '../components/Poster';
import { PosterRow } from '../components/PosterRow';
import { PriceLine } from '../components/Price';
import { FriendsHere } from '../components/Friends';
import { ConsoleProgress } from '../components/Consoles';
import { IconArrow, IconPlay } from '../components/Icons';
import { PlayingToggle } from './Game';
import { PlayedButton } from '../components/Shelf';
import { Coach } from '../components/companion/Coach';
import { GameTitle } from '../components/GameTitle';
import { NotFound } from './NotFound';
import { IconThumb } from '../components/Icons';

function Score({ value, label, sub, tone }: { value: string; label: string; sub?: string; tone?: 'good' | 'mid' | 'bad' }) {
  return (
    <div class={`stat score ${tone ?? ''}`}>
      <b>{value}</b>
      <span>{label}</span>
      {sub && <span class="score-sub">{sub}</span>}
    </div>
  );
}
const toneOf = (n: number) => (n >= 75 ? 'good' : n >= 50 ? 'mid' : 'bad');

function Trailers({ list }: { list: Landing['media']['trailers'] }) {
  const [playing, setPlaying] = useState<number | null>(null);
  if (!list.length) return null;
  return (
    <section class="section">
      <div class="section-head"><h2>Trailers</h2></div>
      <div class="trailer-grid">
        {list.map((t, i) => (
          <div class="trailer">
            {playing === i ? (
              t.kind === 'youtube' ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(t.id)}?autoplay=1&rel=0`}
                  title={t.name}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              ) : (
                <video src={t.url} poster={t.poster} controls autoPlay playsInline />
              )
            ) : (
              <button class="trailer-thumb" onClick={() => setPlaying(i)} aria-label={`Play ${t.name}`}>
                <img src={t.kind === 'youtube' ? `https://i.ytimg.com/vi/${encodeURIComponent(t.id)}/hqdefault.jpg` : t.poster} alt="" loading="lazy" />
                <span class="play-btn">▶</span>
              </button>
            )}
            <p class="trailer-name">{t.name}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function Screenshots({ list }: { list: Landing['media']['screenshots'] }) {
  const [open, setOpen] = useState<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  useEffect(() => (strip.current ? attachDirectionalSnap(strip.current) : undefined), [list.length > 0]);
  useEffect(() => {
    if (open === null) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key === 'ArrowRight') setOpen((i) => (i === null ? i : (i + 1) % list.length));
      if (e.key === 'ArrowLeft') setOpen((i) => (i === null ? i : (i - 1 + list.length) % list.length));
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open]);
  // the page behind the viewer stays put
  const isOpen = open !== null;
  useEffect(() => {
    if (!isOpen) return;
    const y = scrollY;
    const b = document.body.style;
    const prev = [b.overflow, b.position, b.top, b.width];
    Object.assign(b, { overflow: 'hidden', position: 'fixed', top: `-${y}px`, width: '100%' });
    return () => {
      [b.overflow, b.position, b.top, b.width] = prev;
      scrollTo(0, y);
    };
  }, [isOpen]);
  if (!list.length) return null;
  return (
    <section class="section">
      <div class="section-head"><h2>Screenshots</h2><span class="eyebrow">Tap to enlarge</span></div>
      <div class="shot-strip" ref={strip}>
        {list.map((s, i) => (
          <button class="shot" onClick={() => setOpen(i)} aria-label={`Screenshot ${i + 1}`}>
            <img src={s.thumb} alt="" loading="lazy" />
          </button>
        ))}
      </div>
      {open !== null && (
        <div class="lightbox" onClick={() => setOpen(null)} role="dialog" aria-modal="true">
          {/* the arrows sit on the picture's own edges, not the far sides of the screen */}
          <div class="lb-frame" onClick={(e) => e.stopPropagation()}>
            <img src={list[open].full} alt={`Screenshot ${open + 1}`} />
            {list.length > 1 && (
              <>
                <button class="lb-nav prev" aria-label="Previous screenshot" onClick={() => setOpen((open - 1 + list.length) % list.length)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
                </button>
                <button class="lb-nav next" aria-label="Next screenshot" onClick={() => setOpen((open + 1) % list.length)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
                </button>
              </>
            )}
            <span class="lb-count">{open + 1} / {list.length}</span>
          </div>
          <button class="lb-close" aria-label="Close" onClick={() => setOpen(null)}>✕</button>
        </div>
      )}
    </section>
  );
}

function Reviews({ steam }: { steam: NonNullable<Landing['steam']> }) {
  const [expanded, setExpanded] = useState<number | null>(null);
  if (!steam.reviews && !steam.topReviews.length) return null;
  return (
    <section class="section">
      <div class="section-head">
        <h2>Reviews</h2>
        {steam.reviews && <span class="eyebrow">{steam.reviews.total.toLocaleString()} on Steam</span>}
      </div>
      {steam.reviews && (
        <p class={`review-sum ${toneOf(steam.reviews.percent)}`}>
          <b>{steam.reviews.desc}</b> · {steam.reviews.percent}% of Steam reviews are positive
        </p>
      )}
      <div class="review-list">
        {steam.topReviews.map((r, i) => (
          <article class="review card">
            <p class="review-head">
              <span class={r.positive ? 'thumb up' : 'thumb down'}><IconThumb class="ic" /> {r.positive ? 'Recommended' : 'Not recommended'}</span>
              <span class="muted">{r.hoursPlayed}h played · {timeAgo(r.date)} · {r.helpful.toLocaleString()} found helpful</span>
            </p>
            <p class={`review-text ${expanded === i ? 'open' : ''}`}>{r.text}</p>
            {r.text.length > 280 && (
              <button class="link-btn" onClick={() => setExpanded(expanded === i ? null : i)}>{expanded === i ? 'Show less' : 'Read more'}</button>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

function GameRow({ title, list, note }: { title: string; list: Landing['dlcs']; note?: string }) {
  if (!list.length) return null;
  return (
    <section class="section">
      <div class="section-head"><h2>{title}</h2>{note && <span class="eyebrow">{note}</span>}</div>
      <PosterRow>
        {list.map((g) => (
          <Poster appid={g.appid ?? 0} src={g.cover || (g.appid ? undefined : '')} name={g.name} href={hitHref(g)} />
        ))}
      </PosterRow>
    </section>
  );
}

function YourProgress({ appid, name, userId, companion }: { appid: number | null; name: string; userId: string; companion: string }) {
  const me = useAsync(appid ? () => getMyStats(appid, userId) : null, [appid, userId]);
  const s = me.status === 'ok' ? me.data : null;
  const pct = s && s.achievementsTotal ? Math.round((s.achievementsEarned / s.achievementsTotal) * 100) : null;
  return (
    <section class="section">
      <div class="section-head"><h2>Your progress</h2><a class="eyebrow" href={companion}>Open companion →</a></div>
      <div class="card pad">
        {appid && (
          <p>
            <b>Steam</b> · {s?.playtimeKnown ? formatPlaytime(s.playtimeMinutes) : '—'} played
            {pct !== null && <> · {s!.achievementsEarned}/{s!.achievementsTotal} achievements ({pct}%)</>}
          </p>
        )}
        <ConsoleProgress userId={userId} gameName={name} />
        <h3 class="sub-head">Friends playing this now</h3>
        {appid ? <FriendsHere appid={appid} userId={userId} /> : <p class="muted small">Friends are only shown for Steam games.</p>}
      </div>
    </section>
  );
}

function LandingView({ d, appid, igdbId }: { d: Landing; appid: number | null; igdbId: number | null }) {
  const { session } = useAuth();
  // a game one of the themes is a nod to gets that theme while you're on its page
  const themed = themeForGame(d.name);
  useEffect(() => {
    if (!themed) return;
    previewTheme(themed);
    return () => previewTheme(null);
  }, [themed]);
  const userId = session?.user.id ?? null;
  const playing = usePlaying();
  const [heroOk, setHeroOk] = useState(true);
  const [aboutOpen, setAboutOpen] = useState(false);
  const companion = appid ? `/game/${appid}/play` : `/g/${igdbId}/play`;
  const critic = d.steam?.metacritic?.score ?? d.igdb?.criticScore ?? null;
  const heroSrc = appid ? steamArt(appid).hero : d.background;
  useEffect(() => void (document.title = `${d.name} · samoilov.org`), [d.name]);
  useEffect(() => countTowards('explorer', d.name, 25), [d.name]);
  // the tutorial (from /start): mark it as Playing, then on to the save point
  const { route } = useLocation();
  const tour = new URLSearchParams(location.search).get('tour') === 'play';
  const marked = appid ? playing.isPlaying(appid) : !!igdbId && playing.isPlayingGame('igdb', String(igdbId));

  return (
    <>
      {tour && playing.status === 'ok' && (marked ? (
        <Coach sel=".playing-btn" step="Tutorial · 2 of 4" title="Saved to your save point">
          <p>{d.name} is on your Playing list now. Next time, you won't need to search for it.</p>
          <button class="btn btn-primary btn-sm" onClick={() => route(`/?tour=crystal&game=${appid ? `steam:${appid}` : `igdb:${igdbId}`}`)}>Show me <IconArrow class="ic" /></button>
        </Coach>
      ) : (
        <Coach sel=".playing-btn" step="Tutorial · 1 of 4" title="Mark it as Playing">
          <p>Tap the button. It puts {d.name} on your save point, so it's one tap away from now on.</p>
        </Coach>
      ))}
      <section class="game-hero land-hero">
        <div class="game-hero-art" aria-hidden="true">
          {appid ? (
            <SteamImg key={appid} appid={appid} kind="hero" alt="" class="loaded" fallback={d.background && <img src={d.background} alt="" class="loaded" />} />
          ) : heroOk && heroSrc ? <img src={heroSrc} alt="" class="loaded" onError={() => setHeroOk(false)} /> : d.background && <img src={d.background} alt="" class="loaded" />}
        </div>
        <div class="wrap game-head">
          <div class="game-cover">
            <Poster appid={appid ?? 0} src={appid ? undefined : d.cover} name={d.name} caption={false} eager />
          </div>
          <div class="game-meta">
            <GameTitle appid={appid} name={d.name} />
            <PlatformBadges platforms={d.platforms} />
            <div class="stat-row score-row">
              {d.steam?.players !== null && d.steam?.players !== undefined && <Score value={formatCount(d.steam.players)} label="playing now" />}
              {d.steam?.reviews && <Score value={`${d.steam.reviews.percent}%`} label="Steam reviews" sub={d.steam.reviews.desc} tone={toneOf(d.steam.reviews.percent)} />}
              {critic !== null && <Score value={String(critic)} label="critic score" sub={d.steam?.metacritic ? 'Metacritic' : `${d.igdb?.criticCount ?? 0} critics`} tone={toneOf(critic)} />}
              {!d.steam && d.igdb?.userScore !== null && d.igdb?.userScore !== undefined && <Score value={String(d.igdb.userScore)} label="player rating" sub={`${d.igdb.userCount} ratings`} tone={toneOf(d.igdb.userScore)} />}
            </div>
            <div class="game-actions">
              <a class="btn btn-primary btn-sm" href={companion}>
                Open companion <IconArrow class="ic" />
              </a>
              {appid ? (
                <PlayingToggle appid={appid} name={d.name} userId={userId} />
              ) : igdbId ? (
                <button
                  class="btn btn-ghost btn-sm playing-btn"
                  aria-pressed={playing.isPlayingGame('igdb', String(igdbId))}
                  disabled={playing.status !== 'ok'}
                  onClick={() => setPlayingGame(userId, { platform: 'igdb', id: String(igdbId), name: d.name, cover: d.cover }, !playing.isPlayingGame('igdb', String(igdbId)))}
                >
                  <IconPlay class="ic" /> {playing.isPlayingGame('igdb', String(igdbId)) ? 'Playing' : 'Mark as Playing'}
                </button>
              ) : null}
              {(appid || igdbId) && <PlayedButton game={appid ? { platform: 'steam', id: String(appid), name: d.name, cover: '' } : { platform: 'igdb', id: String(igdbId), name: d.name, cover: d.cover }} />}
              {appid && <a class="btn btn-ghost btn-sm" href={steamStoreUrl(appid)} target="_blank" rel="noopener">Steam store</a>}
            </div>
            {appid && <PriceLine appid={appid} name={d.name} userId={userId} isFree={!!d.steam?.isFree} />}
          </div>
        </div>
      </section>

      <div class="wrap landing">
        <section class="section about">
          <div class="about-main">
            <h2>About</h2>
            <p class="about-summary">{d.summary}</p>
            {d.genres.length > 0 && (
              <div class="chips">
                {d.genres.map((g) => <span class="chip">{g}</span>)}
              </div>
            )}
            {d.aboutHtml && (
              <>
                <button class="link-btn" onClick={() => setAboutOpen(!aboutOpen)}>{aboutOpen ? 'Hide the full description' : 'Read the full description'}</button>
                {aboutOpen && <div class="rich about-more card pad" dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(d.aboutHtml, { FORBID_TAGS: ['style', 'script', 'iframe', 'video'], FORBID_ATTR: ['style'] }) }} />}
              </>
            )}
          </div>
          <div class="fact-cards">
            {d.developers.length > 0 && <div class="fact"><span>Developer</span><b>{d.developers.join(', ')}</b></div>}
            {d.publishers.length > 0 && <div class="fact"><span>Publisher</span><b>{d.publishers.join(', ')}</b></div>}
            {d.release && <div class="fact"><span>Released</span><b>{d.release}</b></div>}
            {d.igdb?.userScore !== null && d.igdb?.userScore !== undefined && (
              <div class="fact"><span>Player rating</span><b>{d.igdb.userScore}/100</b><em>{d.igdb.userCount.toLocaleString()} IGDB ratings</em></div>
            )}
          </div>
        </section>

        <Trailers list={d.media.trailers} />
        <Screenshots list={d.media.screenshots} />
        {userId && <YourProgress appid={appid} name={d.name} userId={userId} companion={companion} />}
        {d.steam && <Reviews steam={d.steam} />}
        <GameRow title="DLC & expansions" list={d.dlcs} />
        <GameRow title="Similar games" list={d.similar} />
      </div>
    </>
  );
}

function Loading() {
  return <div class="wrap empty-page"><div class="spinner" aria-hidden="true" /></div>;
}

/** /game/:appid — a Steam game's landing page. */
export function SteamLandingPage() {
  const { params } = useRoute();
  const appid = Number(params.appid);
  const valid = Number.isInteger(appid) && appid > 0;
  const d = useAsync(valid ? () => getLanding({ appid }) : null, [appid]);
  if (!valid) return <NotFound />;
  if (d.status === 'error') return /not a steam game/i.test(d.error) ? <NotFound /> : <div class="wrap empty-page"><p class="muted">{d.error}</p></div>;
  if (d.status !== 'ok') return <Loading />;
  return <LandingView d={d.data} appid={appid} igdbId={d.data.igdb?.id ?? null} />;
}

/** /g/:id — landing page for a game from any platform (IGDB). Steam games redirect to /game/:appid. */
export function IgdbLandingPage() {
  const { params } = useRoute();
  const { route } = useLocation();
  const id = Number(params.id);
  const valid = Number.isInteger(id) && id > 0;
  const basic = useAsync(valid ? () => getIgdbGame(id) : null, [id]);
  const d = useAsync(valid ? () => getLanding({ igdbId: id }) : null, [id]);
  useEffect(() => {
    if (basic.status === 'ok' && basic.data.appid) route(`/game/${basic.data.appid}`, true);
  }, [basic.status]);
  if (!valid) return <NotFound />;
  if (d.status === 'error') return <div class="wrap empty-page"><p class="muted">{d.error}</p></div>;
  if (d.status !== 'ok' || (basic.status === 'ok' && basic.data.appid)) return <Loading />;
  return <LandingView d={d.data} appid={null} igdbId={id} />;
}
