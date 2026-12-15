import { useEffect, useRef, useState } from 'preact/hooks';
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
    body: `This page is made to stay open while you play: on a second monitor, or a tab you flip to. Everything you'd alt-tab out for in ${game || 'your game'}, in one place. Here's what's on it.`,
  },
  {
    sel: '.c-wiki', tab: 0, title: 'The wiki, minus the junk',
    body: 'The game’s community wiki, found for you and shown clean: no ads, no autoplay videos, no pile of tabs. Stuck on a boss or a puzzle? The answer is already open.',
  },
  {
    sel: '.c-ach', tab: 1, title: 'What you’ve still got left',
    body: 'Only the achievements you haven’t unlocked. Hidden ones stay blurred until you tap them, so nothing gets spoiled. Chase 100% without a checklist in another window.',
  },
  {
    sel: '.notes-strip', title: 'Where you left off',
    body: 'Jot down what you were doing, what to try next, that door code. Notes save as you type and are still here when you come back, even after you close the site. Signed in, they follow you to any device.',
  },
  {
    sel: '.c-news', tab: 2, title: 'What changed',
    body: 'The latest patch notes, before you load in. Know about the nerf before it costs you a run.',
  },
  {
    sel: '.platform-picker', title: 'PC, PlayStation or Xbox',
    body: 'Switch to where you play and the achievements follow. Link your accounts on your profile and they fill in on their own.',
  },
];

const visible = (el: Element | null): el is HTMLElement => !!el && (el as HTMLElement).offsetParent !== null;

export function CompanionTour() {
  const game = /· companion ·/.test(document.title) ? document.title.split(' · ')[0] : '';
  const [on, setOn] = useState(() => new URLSearchParams(location.search).has('tour'));
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<'enter' | 'tour' | 'end' | 'reveal'>('enter');
  const [rect, setRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const raf = useRef(0);
  const card = useRef<HTMLDivElement>(null);
  const list = steps(game).filter((s) => !s.sel || document.querySelector(s.sel)); // no patch notes for this game: no step
  const step = list[Math.min(i, list.length - 1)];

  // fade in from black, then the tour starts
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => setPhase('tour'), 900);
    return () => clearTimeout(t);
  }, [on]);

  // keep the spotlight on its part (it moves while the page loads, scrolls or resizes)
  useEffect(() => {
    if (!on || phase !== 'tour') return;
    const tabs = document.querySelectorAll<HTMLButtonElement>('.game-tabs button');
    if (step.tab !== undefined && visible(tabs[0]?.parentElement ?? null)) tabs[step.tab]?.click(); // phones: one panel at a time
    const target = step.sel ? document.querySelector(step.sel) : null;
    target?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const track = () => {
      const el = step.sel ? document.querySelector(step.sel) : null;
      if (visible(el)) {
        const r = el.getBoundingClientRect();
        // tall panels: light the top of it, the part you'd see first
        const h = Math.min(r.height, innerHeight * 0.5);
        setRect({ x: r.left - 8, y: Math.max(8, r.top - 8), w: r.width + 16, h: h + 16 });
      } else setRect(null);
      raf.current = requestAnimationFrame(track);
    };
    track();
    return () => cancelAnimationFrame(raf.current);
  }, [on, phase, i]);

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
    setRect(null);
    setTimeout(() => setPhase('reveal'), 1700);
    setTimeout(() => {
      setOn(false);
      history.replaceState(history.state, '', location.pathname);
      try { localStorage.setItem('samoilov:toured', '1'); } catch { /* fine */ }
    }, 1700 + 1300);
  };
  const next = () => (i >= list.length - 1 ? finish() : setI(i + 1));

  // the dark around the spotlight is one huge shadow; with no target it's a zero-size hole in the middle
  const hole = phase === 'reveal'
    ? { left: '50%', top: '50%', width: '300vmax', height: '300vmax', borderRadius: '50%', transform: 'translate(-50%, -50%)' }
    : rect && phase === 'tour'
      ? { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` }
      : { left: '50%', top: '50%', width: '0px', height: '0px' };
  // under the spotlight if it fits, else above it; always kept on screen (it may then overlap a tall panel)
  const ch = card.current?.offsetHeight ?? 240;
  const top = rect ? (rect.y + rect.h + 14 + ch < innerHeight ? rect.y + rect.h + 14 : rect.y - 14 - ch) : 0;
  const cardPos = rect && phase === 'tour'
    ? { top: `${Math.min(Math.max(8, top), innerHeight - ch - 8)}px`, left: `${Math.min(Math.max(12, rect.x), innerWidth - Math.min(380, innerWidth - 24) - 12)}px` }
    : null;

  return createPortal(
    <div class={`tour tour-${phase}`} role="dialog" aria-modal="true" aria-label="Companion tour">
      <div class={`tour-hole ${rect && phase === 'tour' ? 'has-target' : ''}`} style={hole} />
      {phase === 'tour' && (
        <div class={`tour-card card ${cardPos ? '' : 'centered'}`} style={cardPos ?? undefined} key={i} ref={card}>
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
      )}
      {(phase === 'end' || phase === 'reveal') && (
        <div class="tour-end">
          <p class="tour-end-step">Step 3 of 3</p>
          <p class="tour-end-title">Good gaming.</p>
          <p class="tour-end-sub">Leave this open and play. It's all here when you need it.</p>
        </div>
      )}
    </div>,
    document.body,
  );
}
