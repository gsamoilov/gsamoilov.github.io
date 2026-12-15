import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { attachDirectionalSnap } from '../lib/directionalSnap';

/** Horizontal cover slider that snaps to the next cover's edge in the direction you scroll. With a mouse, arrows at
 *  the sides page it along (hidden on touch screens, and at either end). */
export function PosterRow({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  // which arrows to show; checked on scroll and when the mouse comes over (the covers load in after the first render)
  const check = () => {
    const el = ref.current;
    if (el) setEnds({ start: el.scrollLeft < 4, end: el.scrollLeft > el.scrollWidth - el.clientWidth - 4 });
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const detach = attachDirectionalSnap(el);
    el.addEventListener('scroll', check, { passive: true });
    return () => { detach(); el.removeEventListener('scroll', check); };
  }, []);
  // a page along, landing on a cover's edge: the first cover that isn't fully in view becomes the first one shown
  const page = (dir: 1 | -1) => {
    const el = ref.current!;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const edges = [...el.children].map((c) => (c as HTMLElement).offsetLeft - pad);
    const step = el.clientWidth - pad * 2;
    const want = el.scrollLeft + dir * step;
    const to = dir > 0 ? [...edges].reverse().find((x) => x <= want + 1) ?? want : edges.find((x) => x >= want - 1) ?? 0;
    el.scrollTo({ left: Math.max(0, Math.min(el.scrollWidth - el.clientWidth, to)), behavior: 'smooth' });
  };
  return (
    <div class="poster-row-wrap" onMouseEnter={check}>
      <div class="poster-row" ref={ref}>
        {children}
      </div>
      {!ends.start && <button class="row-arrow row-prev" aria-label="Scroll back" onClick={() => page(-1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>}
      {!ends.end && <button class="row-arrow row-next" aria-label="Scroll on" onClick={() => page(1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>}
    </div>
  );
}
