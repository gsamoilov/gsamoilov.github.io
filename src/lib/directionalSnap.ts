/**
 * Horizontal sliders: when scrolling stops, line up with the edge of the next item in the direction you were
 * scrolling (right → the next item on the right, left → the next item on the left), instead of the nearest one.
 */
export function attachDirectionalSnap(el: HTMLElement): () => void {
  let last = el.scrollLeft;
  let dir = 0;
  let timer = 0;
  let programmatic = false;
  let pointerDown = false;

  const snapPoints = () => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const max = el.scrollWidth - el.clientWidth;
    return [...el.children].map((c) => Math.min(max, Math.max(0, (c as HTMLElement).offsetLeft - pad)));
  };

  const settle = () => {
    if (programmatic) {
      programmatic = false;
      return;
    }
    if (pointerDown || !dir) return;
    const cur = el.scrollLeft;
    const pts = snapPoints();
    if (pts.some((p) => Math.abs(p - cur) < 2)) return; // already on an edge
    const target = dir > 0 ? pts.find((p) => p > cur) : [...pts].reverse().find((p) => p < cur);
    if (target === undefined) return;
    programmatic = true;
    el.scrollTo({ left: target, behavior: 'smooth' });
  };

  const onScroll = () => {
    const now = el.scrollLeft;
    if (now !== last && !programmatic) dir = now > last ? 1 : -1;
    last = now;
    clearTimeout(timer);
    timer = window.setTimeout(settle, 140); // fallback for browsers without 'scrollend'
  };
  const onEnd = () => {
    clearTimeout(timer);
    settle();
  };
  const down = () => (pointerDown = true);
  const up = () => {
    pointerDown = false;
    clearTimeout(timer);
    timer = window.setTimeout(settle, 140);
  };

  el.addEventListener('scroll', onScroll, { passive: true });
  el.addEventListener('scrollend', onEnd);
  el.addEventListener('pointerdown', down);
  window.addEventListener('pointerup', up);
  return () => {
    clearTimeout(timer);
    el.removeEventListener('scroll', onScroll);
    el.removeEventListener('scrollend', onEnd);
    el.removeEventListener('pointerdown', down);
    window.removeEventListener('pointerup', up);
  };
}
