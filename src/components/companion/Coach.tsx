import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren } from 'preact';

/** After the home page's save point step: the next companion page you open plays its tour (CompanionTour reads this). */
export const TOUR_NEXT = 'samoilov:tour-next';

/**
 * The tutorial's steps before the companion: everything dims except one thing on the page (`sel`), which you use
 * for real (the "Mark as Playing" button, the save point). A small card next to it says what to do.
 */
export function Coach({ sel, title, children, step, over, nav }: { sel: string; title: string; children: ComponentChildren; step: string; /** above dialogs (the profile editor) */ over?: boolean; /** ← → ⏩ in the corner (TourNav) */ nav?: ComponentChildren }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  useEffect(() => {
    let el: HTMLElement | null = null;
    const measure = () => {
      el = document.querySelector<HTMLElement>(sel);
      if (!el || !el.offsetParent) return setBox(null);
      const r = el.getBoundingClientRect();
      setBox({ x: r.left + scrollX - 8, y: r.top + scrollY - 8, w: r.width + 16, h: r.height + 16 });
    };
    // follows the button as it changes ("Mark as Playing" → "Playing") and as the page moves under it (a logo
    // loading above it): its own size and the page's height are watched
    const ro = new ResizeObserver(() => measure());
    let watched: HTMLElement | null = null;
    const track = () => {
      measure();
      if (el && el !== watched) {
        if (watched) ro.unobserve(watched);
        ro.observe((watched = el));
      }
    };
    ro.observe(document.body);
    // the button may appear a moment after the page (once the Playing list loads), or be re-drawn
    const t = setInterval(track, 300);
    const f = requestAnimationFrame(() => {
      track();
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    });
    addEventListener('resize', measure);
    addEventListener('scroll', measure, { passive: true });
    return () => { clearInterval(t); cancelAnimationFrame(f); ro.disconnect(); removeEventListener('resize', measure); removeEventListener('scroll', measure); };
  }, [sel]);
  if (!box) return null;
  // the card goes under the lit part, or over it; when neither has room (a tall section on a phone) it docks to the screen's bottom
  const ROOM = 210, top = box.y - scrollY, bottom = top + box.h;
  const below = bottom + ROOM < innerHeight;
  const above = !below && top - ROOM > 70;
  const docked = !below && !above;
  return createPortal(
    <>
      <div class={`tour-hole coach-hole ${over ? 'coach-over' : ''}`} style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }} />
      <div
        class={`tour-card card coach-card ${over ? 'coach-over' : ''} ${docked ? 'coach-docked' : ''}`}
        role="status"
        style={docked ? undefined : {
          left: `${Math.min(Math.max(12, box.x + box.w / 2 - 170), innerWidth - Math.min(340, innerWidth - 24) - 12)}px`,
          ...(below ? { top: `${box.y + box.h + 14}px` } : { top: `${box.y - 14}px`, transform: 'translateY(-100%)' }),
        }}
      >
        <div class="tour-top">
          <span class="tour-step">{step}</span>
          {nav}
        </div>
        <h2 class="tour-title">{title}</h2>
        <div class="tour-body">{children}</div>
      </div>
    </>,
    document.body,
  );
}

/** ⏩: skip the rest of a tour */
export const SkipButton = ({ onClick }: { onClick: () => void }) => (
  <button class="tour-skip" onClick={onClick} aria-label="Skip the tour" title="Skip">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l8 6-8 6zM12 6l8 6-8 6z" fill="currentColor" /></svg>
  </button>
);

/** A tour's controls, all in its top corner: ← back, → next (✓ on the last step), ⏩ skip. */
export function TourNav({ onBack, onNext, last, onSkip }: { onBack?: () => void; onNext?: () => void; last?: boolean; onSkip: () => void }) {
  return (
    <span class="tour-nav">
      {onBack && (
        <button class="tour-skip" onClick={onBack} aria-label="Back" title="Back">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
      )}
      {onNext && (
        <button class="tour-skip tour-next" onClick={onNext} aria-label={last ? 'Done' : 'Next'} title={last ? 'Done' : 'Next'}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={last ? 'M5 12.5l4.5 4.5L19 7.5' : 'M9 5l7 7-7 7'} fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      )}
      <SkipButton onClick={onSkip} />
    </span>
  );
}
