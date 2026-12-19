import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren } from 'preact';
import { TourNav, TOUR_NEXT } from './Coach';
import { FloatTip } from '../FloatTip';

/**
 * The companion intro, steps 2 and 3 (step 1 is /start). Opened with ?tour on a companion page: the page dims, and
 * a spotlight walks over each part with what it's for. ⏩ skips the descriptions. The end: "Enjoy the game." on black,
 * then the dark opens up from the middle onto the companion.
 */
interface Step { sel?: string; tab?: number; title: string; body: ComponentChildren }
const steps = (game: string): Step[] => [
  {
    title: 'Your second screen',
    body: `Keep this open while you play. Everything for ${game || 'your game'} is on this one page.`,
  },
  {
    sel: '.c-wiki', tab: 0, title: 'The wiki',
    body: <>The community wiki, without the ads. <FloatTip class="tour-why" tip="Most big game wikis left Fandom for their own sites. The editors went with them, so the Fandom copies are often out of date, and buried in ads.">Independent wikis first, Fandom only when there’s nothing else.</FloatTip>
      {/* keyboards only: phones have no "/" to press */}
      {matchMedia('(hover: hover)').matches && <> Press <kbd class="slash-key">/</kbd> anywhere on the page to search it.</>}</>,
  },
  {
    sel: '.c-ach', tab: 1, title: 'Missing achievements',
    body: 'Only the ones you haven’t got yet. Hidden ones stay blurred until you tap.',
  },
  {
    sel: '.session-timer', title: 'Session timer',
    body: 'It started when you opened this page. Pause it while you’re away; log it to your notes when you’re done.',
  },
  {
    sel: '.notes-strip', title: 'Notes',
    body: 'Where you left off, that door code, a checklist of collectibles. Saves as you type, no account needed.',
  },
  {
    sel: '.c-news', tab: 2, title: 'Patch notes',
    body: 'What changed in the latest update.',
  },
  {
    sel: '.platform-picker', title: 'Where you play',
    body: 'PC, PlayStation or Xbox: the achievements follow.',
  },
];

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;
const navH = () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 60;
type Box = { x: number; y: number; w: number; h: number };

const SEEN = 'samoilov:companion-seen';
const WEEK = 7 * 864e5;
/** the tour plays from /start (?tour), on your first companion visit, and when you haven't been back for a week */
function due() {
  try {
    const last = Number(localStorage.getItem(SEEN) ?? 0);
    localStorage.setItem(SEEN, String(Date.now()));
    return Date.now() - last > WEEK;
  } catch { return false; }
}
/** you got here by tapping the save point in the tutorial (once) */
function fromSavePoint() {
  try {
    const yes = sessionStorage.getItem(TOUR_NEXT) === '1';
    sessionStorage.removeItem(TOUR_NEXT);
    return yes;
  } catch { return false; }
}
/** the "Replay tutorial" button at the bottom of the companion */
export const replayTour = () => dispatchEvent(new Event('samoilov:tour'));

export function CompanionTour() {
  const game = /· companion ·/.test(document.title) ? document.title.split(' · ')[0] : '';
  const [tutorial] = useState(fromSavePoint);
  const [on, setOn] = useState(() => tutorial || new URLSearchParams(location.search).has('tour') || due());
  const hole = useRef<HTMLDivElement>(null);
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'enter' | 'tour' | 'end' | 'reveal'>('enter');
  // the lit part, in page coordinates: it scrolls with the page instead of chasing it
  const [box, setBox] = useState<Box | null>(null);
  const [ch, setCh] = useState(240);
  const card = useRef<HTMLDivElement>(null);
  const list = steps(game).filter((s) => !s.sel || document.querySelector(s.sel)); // no patch notes for this game: no step
  const step = list[Math.min(i, list.length - 1)];

  useEffect(() => {
    const replay = () => { setI(0); setPhase('enter'); setOn(true); scrollTo({ top: 0 }); };
    addEventListener('samoilov:tour', replay);
    return () => removeEventListener('samoilov:tour', replay);
  }, []);

  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setPhase('tour'), 900);
    return () => clearTimeout(t);
  }, [on]);

  useEffect(() => {
    if (!on || phase !== 'tour') return;
    const tabs = document.querySelectorAll<HTMLButtonElement>('.game-tabs button');
    if (step.tab !== undefined && visible(tabs[0]?.parentElement ?? null)) tabs[step.tab]?.click(); // phones: one panel at a time
    let el: HTMLElement | null = null;
    const measure = () => {
      if (!visible(el)) return setBox(null);
      const r = el.getBoundingClientRect();
      setBox({ x: r.left + scrollX - 8, y: r.top + scrollY - 8, w: r.width + 16, h: r.height + 16 });
    };
    const ro = new ResizeObserver(measure);
    const f = requestAnimationFrame(() => {
      el = step.sel ? document.querySelector<HTMLElement>(step.sel) : null;
      measure();
      if (visible(el)) {
        ro.observe(el);
        scrollTo({ top: el.getBoundingClientRect().top + scrollY - navH() - 24, behavior: 'smooth' });
      }
    });
    // sticky parts (the achievements column) move against the page while you scroll: follow them, without easing
    let still = 0;
    const scrolled = () => {
      if (hole.current) hole.current.style.transition = 'none';
      clearTimeout(still);
      still = window.setTimeout(() => hole.current && (hole.current.style.transition = ''), 150);
      measure();
    };
    addEventListener('resize', measure);
    addEventListener('scroll', scrolled, { passive: true });
    return () => { cancelAnimationFrame(f); ro.disconnect(); clearTimeout(still); removeEventListener('resize', measure); removeEventListener('scroll', scrolled); };
  }, [on, phase, i]);

  // the card's real height, once per step, to decide where it fits
  useLayoutEffect(() => { if (card.current) setCh(card.current.offsetHeight); }, [i, phase]);

  useEffect(() => {
    if (!on) return;
    const key = (e: KeyboardEvent) => {
      if (phase === 'end' && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) return open();
      if (phase !== 'tour') return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
      else if (e.key === 'Escape') finish();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!on) return null;
  // the end card stays until you tap ("Tap to continue" fades in after 2 s); the tap opens the page
  const finish = () => setPhase('end');
  const open = () => {
    if (phase !== 'end') return;
    setPhase('reveal');
    setTimeout(() => {
      setOn(false);
      history.replaceState(history.state, '', location.pathname);
    }, 1300);
  };
  const next = () => (i >= list.length - 1 ? finish() : setI(i + 1));

  const lit = phase === 'tour' && box;
  // the part and the card fit on screen together: card right under it (above it at the very bottom of the page).
  // A part taller than that (a long wiki): the card docks to the bottom of the screen instead.
  const fits = lit && box.h + ch + 14 < innerHeight - navH() - 24;
  const pageBottom = document.documentElement.scrollHeight;
  const cardStyle = fits
    ? {
        top: `${box.y + box.h + 14 + ch > pageBottom ? box.y - 14 - ch : box.y + box.h + 14}px`,
        left: `${Math.min(Math.max(12, box.x), innerWidth - Math.min(380, innerWidth - 24) - 12)}px`,
      }
    : undefined;
  const cardClass = !lit ? 'centered' : fits ? 'pinned' : 'docked';

  const body = (
    <div class={`tour-card card ${cardClass}`} style={cardStyle} key={i} ref={card}>
      <div class="tour-top">
        <span class="tour-step">{tutorial ? 'Tutorial · 4 of 4 · ' : ''}{i + 1} of {list.length}</span>
        <TourNav onBack={i > 0 ? () => setI(i - 1) : undefined} onNext={next} last={i >= list.length - 1} onSkip={finish} />
      </div>
      <h2 class="tour-title">{step.title}</h2>
      <p class="tour-body">{step.body}</p>
    </div>
  );

  return createPortal(
    <>
      {/* blocks clicks on the page; the dark is the lit box's shadow, or a black screen while nothing is lit */}
      <div class={`tour tour-${phase} ${lit ? 'has-lit' : ''}`} role="dialog" aria-modal="true" aria-label="Companion tour" onClick={open}>
        {!lit && <div class="tour-shade" />}
        {phase === 'tour' && !fits && body}
        {(phase === 'end' || phase === 'reveal') && (
          <div class="tour-end">
            <p class="tour-end-title">Enjoy the game.</p>
            <p class="tour-end-sub">Leave this open and play. Next time, mark it as Playing and the save point on the home page brings you straight back.</p>
            <p class="tour-end-tap">Tap to continue</p>
          </div>
        )}
      </div>
      {lit && <div class="tour-hole" ref={hole} style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }} />}
      {phase === 'tour' && fits && body}
    </>,
    document.body,
  );
}
