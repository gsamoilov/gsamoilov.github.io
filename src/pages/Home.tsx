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

const FEATURES = [
  { Icon: IconBook, title: 'The real wiki', body: 'The independent wiki for your game, shown in a clean panel here. No Fandom ads, no autoplay videos.' },
  { Icon: IconTrophy, title: 'Missed achievements', body: 'Only the ones you still need. Hidden achievements stay blurred until you tap them.' },
  { Icon: IconNote, title: 'Where I left off', body: 'Private notes for each game that save as you type, so you know what you were doing next time.' },
  { Icon: IconNews, title: 'Patch notes', body: 'The latest updates for your game, without a trip to the store page.' },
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
            {FEATURES.map(({ Icon, title, body }) => (
              <div class="feature card">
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
