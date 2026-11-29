/**
 * Horizontal sliders: when scrolling stops, line up with the edge of the next item in the direction you were
 * scrolling (right → the next item on the right, left → the next item on the left), instead of the nearest one.
 * The final glide is eased (fast start, long soft landing), like the row coasted into place.
 */

/** Glide duration for a distance in px: short hops feel snappy, long ones coast. Exported for tests. */
export const glideMs = (dist: number) => Math.round(Math.min(700, Math.max(320, 260 + Math.abs(dist) * 1.4)));
/** ease-out quint: most of the movement early, then a gentle settle */
export const easeOut = (x: number) => 1 - Math.pow(1 - x, 5);

export function attachDirectionalSnap(el: HTMLElement): () => void {
  let last = el.scrollLeft;
  let dir = 0;
  let timer = 0;
  let programmatic = false;
  let pointerDown = false;
  let anim = 0;

  const glide = (target: number) => {
    cancelAnimationFrame(anim);
    const from = el.scrollLeft;
    const dist = target - from;
    if (Math.abs(dist) < 1) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      programmatic = true;
      el.scrollLeft = target;
      return;
    }
    const dur = glideMs(dist);
    const t0 = performance.now();
    // scroll-snap and smooth-scroll would fight the animation
    const prevSnap = el.style.scrollSnapType, prevBehavior = el.style.scrollBehavior;
    el.style.scrollSnapType = 'none';
    el.style.scrollBehavior = 'auto';
    programmatic = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      el.scrollLeft = from + dist * easeOut(k);
      if (k < 1 && programmatic) anim = requestAnimationFrame(step);
      else {
        el.style.scrollSnapType = prevSnap;
        el.style.scrollBehavior = prevBehavior;
        programmatic = false;
        last = el.scrollLeft;
      }
    };
    anim = requestAnimationFrame(step);
  };
  const stopGlide = () => {
    if (!programmatic) return;
    cancelAnimationFrame(anim);
    programmatic = false;
    el.style.scrollSnapType = '';
    el.style.scrollBehavior = '';
  };

  const snapPoints = () => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    const max = el.scrollWidth - el.clientWidth;
    return [...el.children].map((c) => Math.min(max, Math.max(0, (c as HTMLElement).offsetLeft - pad)));
  };

  const settle = () => {
    if (programmatic) return;
    if (pointerDown || !dir) return;
    const cur = el.scrollLeft;
    const pts = snapPoints();
    if (pts.some((p) => Math.abs(p - cur) < 2)) return; // already on an edge
    const target = dir > 0 ? pts.find((p) => p > cur) : [...pts].reverse().find((p) => p < cur);
    if (target === undefined) return;
    dir = 0;
    glide(target);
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
  const down = () => {
    pointerDown = true;
    stopGlide();
  };
  const wheel = (e: WheelEvent) => Math.abs(e.deltaX) > Math.abs(e.deltaY) && stopGlide();
  const up = () => {
    pointerDown = false;
    clearTimeout(timer);
    timer = window.setTimeout(settle, 140);
  };

  el.addEventListener('scroll', onScroll, { passive: true });
  el.addEventListener('scrollend', onEnd);
  el.addEventListener('pointerdown', down);
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('wheel', wheel, { passive: true });
  window.addEventListener('pointerup', up);
  window.addEventListener('touchend', up);
  return () => {
    clearTimeout(timer);
    cancelAnimationFrame(anim);
    el.removeEventListener('touchstart', down);
    el.removeEventListener('wheel', wheel);
    window.removeEventListener('touchend', up);
    el.removeEventListener('scroll', onScroll);
    el.removeEventListener('scrollend', onEnd);
    el.removeEventListener('pointerdown', down);
    window.removeEventListener('pointerup', up);
  };
}
