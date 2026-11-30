import { useEffect, useRef } from 'preact/hooks';
import { useTitle } from '../lib/useAsync';
import { SteamButton } from '../components/SteamButton';
import { GameSearch } from '../components/GameSearch';
import { JumpBackIn } from '../components/NowPlaying';
import { ChartRow, ComingSoonRow } from './Browse';
import { SaveCrystal } from '../components/SaveCrystal';
import { LuckyD20 } from '../components/LuckyD20';
import { IconArrow, IconBook, IconNote, IconTrophy, IconNews } from '../components/Icons';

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
    let raf = 0;
    const touch = matchMedia('(hover: none)').matches;
    let lastW = 0;
    const range = { px: innerHeight * 0.55 };
    const measure = () => {
      // phones: the address bar changes the height while scrolling; only re-measure when the width changes
      if (touch && lastW === innerWidth) return;
      lastW = innerWidth;
      range.px = innerHeight * 0.55;
      const hero = el.querySelector<HTMLElement>('.hero-inner');
      const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 60;
      const fits = !!hero && hero.offsetHeight <= innerHeight - nav - 8;
      el.classList.toggle('is-pinned', fits && !reduced);
      update();
    };
    const update = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        el.style.setProperty('--p', String(Math.min(1, Math.max(0, scrollY / range.px))));
      });
    };
    measure();
    const ro = new ResizeObserver(() => {
      lastW = 0; // content size changed (fonts, search results): measure again
      measure();
    });
    ro.observe(el.querySelector('.hero-inner')!);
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

export function Home() {
  useTitle('');
  const pin = useHeroPin();

  return (
    <>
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
          <p class="lede">
            Keep it open next to your PC, PlayStation or Xbox. Your game's wiki, the achievements and trophies you've still
            got to get, notes on where you left off and the latest patches, all in one place. Link your accounts and
            your profile fills itself with everything you've played. No ads.
          </p>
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
          <LuckyD20 />
          <ChartRow kind="popular" />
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
