import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useTitle } from '../lib/useAsync';
import { SteamButton } from '../components/SteamButton';
import { GameSearch } from '../components/GameSearch';
import { JumpBackIn } from '../components/NowPlaying';
import { ChartRow, ComingSoonRow } from './Browse';
import { SaveCrystal } from '../components/SaveCrystal';
import { Coach, TOUR_NEXT } from '../components/companion/Coach';
import { LuckyD20 } from '../components/LuckyD20';
import { useAuth } from '../lib/auth';
import { getShelf, nameHref, type Shelf } from '../platform/steamClient';
import { lastSeen } from '../lib/memo';
import { useAsync } from '../lib/useAsync';
import { Countdown } from '../components/Countdown';
import { PriceAlerts } from '../components/Price';
import { SteamImg } from '../components/Poster';
import { IconBook, IconNote, IconTrophy, IconNews, IconEye, IconEyeOff, IconArrow, IconLock } from '../components/Icons';

/**
 * A tiny, static sketch of the companion page (lines and boxes, no text), with the part a feature card talks about
 * lit up and the rest dimmed: the same layout as the real page (game header, "where I left off" bar, the wiki beside
 * missed achievements, patch notes under everything, and for notes the card you type in), so the hover shows where
 * that feature lives. The colours come from the theme.
 */
function FeaturePeek({ kind }: { kind: 'wiki' | 'ach' | 'notes' | 'news' }) {
  const L = (x: number, y: number, w: number, o = 0.25, h = 3) => <rect x={x} y={y} width={w} height={h} rx={h / 2} class="pk-line" opacity={o} />;
  const part = (id: typeof kind) => (id === kind ? 'pk-on' : 'pk-off');
  const panel = (id: typeof kind, x: number, y: number, w: number, h: number) => <rect x={x} y={y} width={w} height={h} rx={5} class={id === kind ? 'pk-hi' : 'pk-box'} />;
  return (
    <span class="feature-peek" aria-hidden="true">
      <svg viewBox="0 0 240 168">
        <rect x={0.5} y={0.5} width={239} height={167} rx={10} class="pk-frame" />
        {[12, 21, 30].map((x) => <circle cx={x} cy={10} r={2.6} class="pk-dot" />)}
        <rect x={0} y={18} width={240} height={1} class="pk-line" opacity={0.18} />
        {/* the game's header: cover, the companion badge, title, two stat boxes */}
        <g class="pk-off">
          <rect x={10} y={25} width={22} height={31} rx={3} class="pk-cover" />
          <rect x={38} y={26} width={30} height={7} rx={3.5} class="pk-acc" opacity={0.75} />
          {L(38, 37, 62, 0.6, 6)}
          <rect x={38} y={47} width={26} height={10} rx={2.5} class="pk-box" />
          <rect x={67} y={47} width={26} height={10} rx={2.5} class="pk-box" />
        </g>
        {/* "where I left off": the bar under the header shows your note's first lines */}
        <g class={part('notes')}>
          {panel('notes', 10, 62, 220, 15)}
          <rect x={15} y={66} width={7} height={7} rx={2} class="pk-acc" opacity={0.7} />
          {L(26, 66, 34, 0.45, 2.5)}
          {L(26, 71, 120, 0.3, 2.5)}
          <rect x={209} y={66} width={16} height={7} rx={3.5} class="pk-box" />
        </g>
        {/* the wiki panel: heading, search bar, article title, a picture and text */}
        <g class={part('wiki')}>
          {panel('wiki', 10, 81, 142, 52)}
          <rect x={16} y={87} width={5} height={5} rx={1} class="pk-acc" opacity={0.7} />
          {L(24, 88, 18, 0.4, 2.5)}
          <rect x={124} y={86} width={22} height={7} rx={3.5} class="pk-box" />
          <rect x={16} y={97} width={130} height={8} rx={4} class="pk-box" />
          {L(16, 109, 52, 0.65, 4)}
          <rect x={16} y={116} width={34} height={12} rx={2} class="pk-img" />
          {[117, 122, 127].map((y, i) => L(55, y, [86, 78, 60][i], 0.25, 2.5))}
        </g>
        {/* missed achievements: icon rows with a rarity pill; the one you still need is lit */}
        <g class={part('ach')}>
          {panel('ach', 156, 81, 74, 52)}
          <rect x={162} y={87} width={5} height={5} rx={1} class="pk-acc" opacity={0.7} />
          {L(170, 88, 34, 0.4, 2.5)}
          {[97, 107, 117].map((y, i) => {
            const lit = kind === 'ach' && i === 0;
            return (
              <g opacity={lit || kind !== 'ach' ? 1 : 0.5}>
                {lit && <rect x={159} y={y - 2} width={68} height={10} rx={3} class="pk-row" />}
                <rect x={162} y={y} width={6} height={6} rx={1.5} class={lit ? 'pk-acc' : 'pk-img'} />
                {L(171, y + 0.5, [30, 24, 28][i], lit ? 0.7 : 0.35, 2.5)}
                {L(171, y + 4, [38, 32, 36][i], 0.2, 1.6)}
                <rect x={213} y={y + 1} width={11} height={5} rx={2.5} class={lit ? 'pk-acc' : 'pk-img'} opacity={lit ? 0.9 : 1} />
              </g>
            );
          })}
        </g>
        {/* patch notes: across the page, under everything: a dated card with a few bullet lines */}
        <g class={part('news')}>
          {panel('news', 10, 137, 220, 24)}
          <rect x={16} y={142} width={5} height={5} rx={1} class="pk-acc" opacity={0.7} />
          {L(24, 143, 40, 0.4, 2.5)}
          <rect x={16} y={151} width={14} height={5} rx={2.5} class="pk-acc" opacity={kind === 'news' ? 0.85 : 0.4} />
          {L(34, 152, 60, 0.45, 2.5)}
          {[110, 168].map((x) => <><circle cx={x} cy={153} r={1.3} class="pk-acc" />{L(x + 4, 152, 46, 0.28, 2)}</>)}
        </g>
        {/* where you type it: the notes card that pops up from the Notes button, bottom right */}
        {kind === 'notes' && (
          <g class="pk-on">
            <rect x={138} y={84} width={94} height={60} rx={6} class="pk-solid" />
            <rect x={138} y={84} width={94} height={60} rx={6} class="pk-hi" />
            <rect x={144} y={90} width={5} height={5} rx={1} class="pk-acc" opacity={0.8} />
            {L(152, 91, 34, 0.55, 2.5)}
            <rect x={206} y={89} width={12} height={6} rx={3} class="pk-box" />
            <rect x={144} y={100} width={82} height={38} rx={3} class="pk-box" />
            {L(149, 105, 60, 0.45, 2.5)}
            {L(149, 111, 44, 0.45, 2.5)}
            <rect x={194} y={109.5} width={1.6} height={6} class="pk-acc pk-caret" />
            <rect x={198} y={149} width={32} height={12} rx={6} class="pk-acc" />
          </g>
        )}
      </svg>
    </span>
  );
}

const FEATURES = [
  { Icon: IconBook, peek: 'wiki' as const, title: 'The real wiki', body: 'The independent wiki for your game, shown in a clean panel here. No Fandom ads, no autoplay videos.' },
  { Icon: IconTrophy, peek: 'ach' as const, title: 'Missed achievements', body: 'Only the ones you still need. Hidden achievements stay blurred until you tap them.' },
  { Icon: IconNote, peek: 'notes' as const, title: 'Where I left off', body: 'Private notes for each game that save as you type, so you know what you were doing next time.' },
  { Icon: IconNews, peek: 'news' as const, title: 'Patch notes', body: 'The latest updates for your game, without a trip to the store page.' },
];

/**
 * Apple-style reveal: the hero fills the first screen and holds still for a moment while you scroll
 * (fading back a little), then the rest of the page slides up over it. Writes scroll progress to --p.
 * Only pins when the hero fits on screen; otherwise it scrolls normally (small phones, zoomed text).
 */
function useHeroPin() {
  const pin = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = pin.current;
    if (!el) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // browsers with scroll-driven animations run the fade in CSS, off the main thread (see pages.css)
    const native = CSS.supports?.('animation-timeline: scroll()') ?? false;
    const inner = el.querySelector<HTMLElement>('.hero-inner');
    const more = el.querySelector<HTMLElement>('.hero-more');
    let raf = 0;
    let scrolled = false;
    const touch = matchMedia('(hover: none)').matches;
    let lastW = 0;
    const range = { px: innerHeight * 0.55 };
    const measure = () => {
      // phones: the address bar changes the height while scrolling; only re-measure when the width changes
      if (touch && lastW === innerWidth) return;
      lastW = innerWidth;
      range.px = innerHeight * 0.55;
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 60;
      const fits = !!inner && inner.offsetHeight <= innerHeight - nav - 8;
      el.classList.toggle('is-pinned', fits && !reduced);
      update();
    };
    const update = () => {
      // while the hero is fading, its frosted-glass chips/fields drop their blur (re-blurring every frame is slow)
      const now = scrollY > 4;
      if (now !== scrolled) el.classList.toggle('is-scrolled', (scrolled = now));
      if (native || !inner) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (!el.classList.contains('is-pinned')) {
          inner.style.transform = inner.style.opacity = '';
          return;
        }
        // only transform and opacity change: no layout, no restyling of the hero's contents
        const p = Math.min(1, Math.max(0, scrollY / range.px));
        inner.style.transform = `translate3d(0, ${(-28 * p).toFixed(1)}px, 0) scale(${(1 - 0.05 * p).toFixed(4)})`;
        inner.style.opacity = String(Math.max(0, 1 - p * 1.25));
        if (more) more.style.opacity = String(Math.max(0, 1 - p * 3));
      });
    };
    measure();
    const ro = new ResizeObserver(() => {
      lastW = 0; // content size changed (fonts, search results): measure again
      measure();
    });
    if (inner) ro.observe(inner);
    addEventListener('resize', measure);
    addEventListener('scroll', update, { passive: true });
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      removeEventListener('resize', measure);
      removeEventListener('scroll', update);
    };
  }, []);
  return pin;
}

/** The eye button: hides the whole interface so you can look at the theme's scene (and play with it). Esc brings it back. */
function GuiToggle() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    document.body.classList.toggle('gui-off', off);
    if (!off) return;
    scrollTo({ top: 0 }); // the scene is at its brightest at the top of the page
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOff(false);
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [off]);
  useEffect(() => () => document.body.classList.remove('gui-off'), []);
  return createPortal(
    <button type="button" class="gui-toggle" aria-pressed={off} aria-label={off ? 'Show the page again' : 'Hide the page to admire the theme'} onClick={() => setOff(!off)}>
      {off ? <IconEyeOff class="ic" /> : <IconEye class="ic" />}
    </button>,
    document.body,
  );
}

/** Signed in: the wishlisted games that aren't out yet, soonest first, each with a live countdown. */
function WishCountdowns({ userId }: { userId: string }) {
  const fresh = useAsync(() => getShelf(), [userId]);
  // the profile keeps your shelf on the device: show that while the fresh one loads
  const shelf = fresh.status === 'ok' ? fresh.data : lastSeen.get<Shelf>(`shelf:${userId}`);
  const soon = shelf ? shelf.quest.filter((g) => g.releaseAt).sort((a, b) => a.releaseAt! - b.releaseAt!).slice(0, 2) : [];
  if (!soon.length) return null;
  return (
    <ul class="wish-soon" aria-label="Coming soon from your wishlist">
      {soon.map((g) => (
        <li>
          <a href={g.platform === 'steam' ? `/game/${g.id}` : g.platform === 'igdb' ? `/g/${g.id}` : nameHref(g.name)}>
            {g.platform === 'steam' ? <SteamImg appid={Number(g.id)} kind="capsule" alt="" loading="lazy" /> : g.cover ? <img src={g.cover} alt="" loading="lazy" /> : <span class="ws-ph" />}
            <span class="ws-name">{g.name}</span>
            <Countdown at={g.releaseAt!} />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** A hero chip: glide down to its card in "What you get". */
function showFeature(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
}

export function Home() {
  useTitle('');
  const pin = useHeroPin();
  const { session, profile } = useAuth();
  // the tutorial, step 3: tap the save point; the companion it opens plays its own tour
  const tour = new URLSearchParams(location.search).get('tour') === 'crystal';
  useEffect(() => void (tour && sessionStorage.setItem(TOUR_NEXT, '1')), [tour]);

  return (
    <>
      <GuiToggle />
      {tour && (
        <Coach sel=".crystal" step="Tutorial · 3 of 4" title="Your save point">
          <p>Whatever you're playing waits in this crystal. Tap it to jump straight back in.</p>
        </Coach>
      )}
      <div class="hero-pin" ref={pin}>
      <section class="hero hero-full">
        <div class="hero-glow" aria-hidden="true" />
        <div class="wrap hero-inner">
          <SaveCrystal />
          {session ? <p class="hero-welcome">Welcome back{profile?.persona_name ? <>, <span class="welcome-name">{profile.persona_name}</span></> : ''}</p> : <p class="eyebrow">For PC, PlayStation &amp; Xbox</p>}
          <h1>
            Your save point
            <br />
            <span class="grad">for every game.</span>
          </h1>
          <ul class="hero-chips" aria-label="What you get">
            {([['wiki', IconBook, 'Wiki'], ['ach', IconTrophy, 'Missed achievements'], ['notes', IconNote, 'Where you left off'], ['news', IconNews, 'Patch notes']] as const).map(([id, Icon, label]) => (
              <li><button type="button" onClick={() => showFeature(`f-${id}`)}><Icon class="ic" /> {label}</button></li>
            ))}
          </ul>
          {!session && (
            <div class="hero-cta">
              <span class="hero-signin">
                <SteamButton />
                <span class="has-tip hero-lock" tabIndex={0} aria-label="Is signing in safe?">
                  <IconLock class="ic" />
                  <span role="tooltip" class="tip">
                    You sign in on Steam's own site, so we never see your password. We only read your public profile, and you can delete everything anytime. <a href="/privacy#steam">How it works</a>
                  </span>
                </span>
              </span>
              <span class="hero-cta-note">Free, and no account needed to start: search a game below. PlayStation and Xbox link after.</span>
            </div>
          )}
          <GameSearch />
          {session && <WishCountdowns userId={session.user.id} />}
          {session && <PriceAlerts />}
          <p class="hero-tag">No ads, no tracking. Made by a gamer, for gamers. <a href="/about">About</a></p>
        </div>
        <a class="hero-more" href="#popular" aria-label="Scroll to trending games">
          <span>Trending &amp; more</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </a>
      </section>
      </div>

      <div class="wrap home-rest">

        <div class="home-jump"><JumpBackIn limit={4} /></div>
        <div id="popular">
          <ChartRow kind="trending" />
          <ChartRow kind="popular" />
          <LuckyD20 />
        </div>

        <ComingSoonRow />

        <section class="section">
          <div class="section-head">
            <h2>What you get on every game</h2>
          </div>
          <div class="features">
            {FEATURES.map(({ Icon, peek, title, body }) => (
              <div class="feature card" id={`f-${peek}`}>
                <FeaturePeek kind={peek} />
                <span class="feature-ic"><Icon /></span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
          {/* a big } under the cards gathers them into the companion */}
          <div class="companion-cta">
            <svg class="cta-brace" viewBox="0 0 400 28" preserveAspectRatio="none" aria-hidden="true">
              <path d="M2 2c0 9 4 12 14 12h168c10 0 16 4 16 12 0-8 6-12 16-12h168c10 0 14-3 14-12" />
            </svg>
            <p class="cta-big">All in the companion!</p>
            <p class="cta-sub">One page per game, open next to it while you play.</p>
            <a class="btn btn-primary" href="/start">Try it out <IconArrow class="ic" /></a>
          </div>
        </section>

      </div>
    </>
  );
}
