import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';

/**
 * The companion intro, steps 2 and 3 (step 1 is /start). Opened with ?tour on a companion page: the page dims, and
 * a spotlight walks over each part with what it's for. ⏩ skips the descriptions. The end: "Good gaming." on black,
 * then the dark opens up from the middle onto the companion.
 */
interface Step { sel?: string; tab?: number; title: string; body: string }
const steps = (game: string): Step[] => [
  {
    title: 'Your second screen',
    body: `Keep this open while you play, on a second monitor or in a tab you flip to. The wiki, the achievements you're missing, your notes and the latest patch for ${game || 'your game'} are all on this one page.`,
  },
  {
    sel: '.c-wiki', tab: 0, title: 'The wiki',
    body: 'The game’s community wiki, shown clean. We skip Fandom when we can: its pages are full of ads and autoplay videos, they’re slow on phones, and many communities have moved to their own wikis, so the Fandom copy often goes stale. If Fandom is the only wiki a game has, we link it, or show it here without the ads when we can.',
  },
  {
    sel: '.c-ach', tab: 1, title: 'Missing achievements',
    body: 'Only the ones you haven’t unlocked yet. Hidden ones stay blurred until you tap them, so nothing gets spoiled.',
  },
  {
    sel: '.notes-strip', title: 'Notes',
    body: 'Where you left off, what to try next, that door code. Notes save as you type and are still here next time, even after you close the site. Sign in and they come with you to any device.',
  },
  {
    sel: '.c-news', tab: 2, title: 'Patch notes',
    body: 'The game’s latest updates, so you know what changed before you load in.',
  },
  {
    sel: '.platform-picker', title: 'Where you play',
    body: 'Pick PC, PlayStation or Xbox and the achievements switch with it. Link your accounts on your profile and they fill in by themselves.',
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
/** the "Replay tutorial" button at the bottom of the companion */
export const replayTour = () => dispatchEvent(new Event('samoilov:tour'));

export function CompanionTour() {
  const game = /· companion ·/.test(document.title) ? document.title.split(' · ')[0] : '';
  const [on, setOn] = useState(() => new URLSearchParams(location.search).has('tour') || due());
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
      if (phase !== 'tour') return;
      if (e.key === 'ArrowRight' || e.key === 'Enter') next();
      else if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1));
      else if (e.key === 'Escape') finish();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  if (!on) return null;
  const finish = () => {
    setPhase('end');
    setTimeout(() => setPhase('reveal'), 1700);
    setTimeout(() => {
      setOn(false);
      history.replaceState(history.state, '', location.pathname);
    }, 1700 + 1300);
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
        <span class="tour-step">Step 2 of 3 · {i + 1}/{list.length}</span>
        <button class="tour-skip" onClick={finish} aria-label="Skip the descriptions" title="Skip">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l8 6-8 6zM12 6l8 6-8 6z" fill="currentColor" /></svg>
        </button>
      </div>
      <h2 class="tour-title">{step.title}</h2>
      <p class="tour-body">{step.body}</p>
      <div class="tour-actions">
        {i > 0 && <button class="btn btn-ghost btn-sm" onClick={() => setI(i - 1)}>Back</button>}
        <button class="btn btn-primary btn-sm" onClick={next}>{i >= list.length - 1 ? 'Let’s play' : 'Next'}</button>
      </div>
    </div>
  );

  return createPortal(
    <>
      {/* blocks clicks on the page; the dark is the lit box's shadow, or a black screen while nothing is lit */}
      <div class={`tour tour-${phase} ${lit ? 'has-lit' : ''}`} role="dialog" aria-modal="true" aria-label="Companion tour">
        {!lit && <div class="tour-shade" />}
        {phase === 'tour' && !fits && body}
        {(phase === 'end' || phase === 'reveal') && (
          <div class="tour-end">
            <p class="tour-end-step">Step 3 of 3</p>
            <p class="tour-end-title">Good gaming.</p>
            <p class="tour-end-sub">Leave this open and play. It's all here when you need it.</p>
          </div>
        )}
      </div>
      {lit && <div class="tour-hole" ref={hole} style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }} />}
      {phase === 'tour' && fits && body}
    </>,
    document.body,
  );
}
