import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { useTitle } from '../lib/useAsync';
import { SteamButton } from '../components/SteamButton';
import { GameSearch } from '../components/GameSearch';
import { JumpBackIn } from '../components/NowPlaying';
import { ChartRow, ComingSoonRow } from './Browse';
import { SaveCrystal } from '../components/SaveCrystal';
import { LuckyD20 } from '../components/LuckyD20';
import { IconArrow, IconBook, IconNote, IconTrophy, IconNews, IconEye, IconEyeOff } from '../components/Icons';

/**
 * A tiny static preview of each feature, shown when you hover (or tap) its card: a little app window drawn in
 * lines and blocks, no text. The colours come from the theme (accent, ink, borders).
 */
function FeaturePeek({ kind }: { kind: 'wiki' | 'ach' | 'notes' | 'news' }) {
  const L = (x: number, y: number, w: number, o = 0.22, h = 4) => <rect x={x} y={y} width={w} height={h} rx={h / 2} class="pk-line" opacity={o} />;
  let body;
  if (kind === 'wiki') {
    body = (
      <>
        {L(12, 30, 70, 0.55, 7)}
        {/* the infobox card on the right */}
        <rect x={138} y={28} width={70} height={98} rx={5} class="pk-box" />
        <rect x={145} y={35} width={56} height={6} rx={3} class="pk-acc" opacity={0.7} />
        <rect x={151} y={47} width={44} height={36} rx={3} class="pk-img" />
        {L(145, 91, 22)}{L(172, 91, 28, 0.35)}
        {L(145, 101, 18)}{L(172, 101, 22, 0.35)}
        {L(145, 111, 24)}{L(172, 111, 26, 0.35)}
        {[44, 52, 60, 68].map((y, i) => L(12, y, [116, 108, 118, 80][i]))}
        {L(12, 82, 54, 0.45, 5)}
        <rect x={12} y={90} width={116} height={1} class="pk-line" opacity={0.25} />
        {[98, 106, 114, 122].map((y, i) => L(12, y, [112, 118, 96, 104][i]))}
      </>
    );
  } else if (kind === 'ach') {
    // a short list: done ones faded with a tick, the one you missed lit up
    const rows = [
      { y: 30, done: true },
      { y: 56, missed: true },
      { y: 82, done: true },
      { y: 108, done: false },
    ];
    body = (
      <>
        {rows.map((r) => (
          <g opacity={r.done ? 0.4 : 1}>
            {r.missed && <rect x={8} y={r.y - 4} width={204} height={26} rx={6} class="pk-hi" />}
            <rect x={14} y={r.y} width={18} height={18} rx={4} class={r.missed ? 'pk-acc' : 'pk-img'} />
            {L(40, r.y + 3, r.missed ? 88 : 74, r.missed ? 0.7 : 0.4, 5)}
            {L(40, r.y + 12, r.missed ? 120 : 100, 0.22, 3)}
            {r.done && <path d={`M190 ${r.y + 9} l4 4 l8 -8`} class="pk-tick" />}
            {r.missed && <circle cx={196} cy={r.y + 9} r={4} class="pk-acc" />}
          </g>
        ))}
      </>
    );
  } else if (kind === 'notes') {
    body = (
      <>
        <rect x={12} y={28} width={196} height={98} rx={6} class="pk-box" />
        {L(22, 38, 60, 0.55, 5)}
        <circle cx={196} cy={40} r={3} class="pk-acc" />
        {[54, 64, 74].map((y, i) => L(22, y, [150, 132, 160][i], 0.3))}
        {L(22, 90, 84, 0.3)}
        <rect x={110} y={86} width={2} height={11} class="pk-acc pk-caret" />
        {L(22, 108, 40, 0.15)}
      </>
    );
  } else {
    body = (
      <>
        <rect x={12} y={30} width={38} height={10} rx={5} class="pk-acc" opacity={0.55} />
        {L(56, 33, 34, 0.25)}
        {L(12, 48, 120, 0.6, 7)}
        {[66, 78, 90, 102, 114].map((y, i) => (
          <>
            <circle cx={16} cy={y + 2} r={2} class="pk-acc" opacity={0.8} />
            {L(24, y, [150, 128, 168, 112, 140][i], 0.28)}
          </>
        ))}
      </>
    );
  }
  return (
    <span class="feature-peek" aria-hidden="true">
      <svg viewBox="0 0 220 140">
        <rect x={0.5} y={0.5} width={219} height={139} rx={10} class="pk-frame" />
        <circle cx={14} cy={12} r={3} class="pk-dot" />
        <circle cx={24} cy={12} r={3} class="pk-dot" />
        <circle cx={34} cy={12} r={3} class="pk-dot" />
        <rect x={0} y={21} width={220} height={1} class="pk-line" opacity={0.2} />
        {body}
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
    <button type="button" class="gui-toggle" aria-pressed={off} aria-label={off ? 'Show the page again' : 'Hide the page to admire the theme'} title={off ? 'Show the page (Esc)' : 'Hide the page and admire the theme'} onClick={() => setOff(!off)}>
      {off ? <IconEyeOff class="ic" /> : <IconEye class="ic" />}
    </button>,
    document.body,
  );
}

export function Home() {
  useTitle('');
  const pin = useHeroPin();

  return (
    <>
      <GuiToggle />
      <div class="hero-pin" ref={pin}>
      <section class="hero hero-full">
        <div class="hero-glow" aria-hidden="true" />
        <div class="wrap hero-inner">
          <SaveCrystal />
          <p class="eyebrow">For PC, PlayStation &amp; Xbox</p>
          <h1>
            Your save point
            <br />
            <span class="grad">for every game.</span>
          </h1>
          <ul class="hero-chips" aria-label="What you get">
            <li><IconBook class="ic" /> Wiki</li>
            <li><IconTrophy class="ic" /> Missed achievements</li>
            <li><IconNote class="ic" /> Where you left off</li>
            <li><IconNews class="ic" /> Patch notes</li>
          </ul>
          <div class="hero-cta">
            <SteamButton />
            <a class="btn btn-ghost" href="#popular">
              Browse games <IconArrow class="ic" />
            </a>
          </div>
          <GameSearch />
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
              // tabIndex: a tap focuses the card, which shows the preview on touch screens
              <div class="feature card" tabIndex={0}>
                <FeaturePeek kind={peek} />
                <span class="feature-ic"><Icon /></span>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </section>

      </div>
    </>
  );
}
