import { reducedMotion } from './a11y';
/**
 * Horizontal sliders: when scrolling stops, glide to the nearest item edge, slowly and softly,
 * like the row settled into place on its own.
 */

/** Glide duration for a distance in px: short hops feel snappy, long ones coast. Exported for tests. */
export const glideMs = (dist: number) => Math.round(Math.min(950, Math.max(480, 420 + Math.abs(dist) * 2)));
/** ease-in-out sine: starts gently from where the scroll stopped, lands softly */
export const easeOut = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;
/** The snap point closest to the current position. Exported for tests. */
export const nearestPoint = (pts: number[], cur: number) => pts.reduce((best, p) => (Math.abs(p - cur) < Math.abs(best - cur) ? p : best), pts[0] ?? cur);

/**
 * Where a flick would coast to, as one smooth slowdown that starts at the flick's speed: the landing is the item
 * edge nearest the natural coast point, and the duration is set so the ease-out cubic starts at that speed.
 * v in px/ms. Exported for tests.
 */
export function coast(cur: number, v: number, pts: number[]): { target: number; ms: number } {
  const target = nearestPoint(pts, cur + v * 325); // 325 ms: the decay iOS uses for momentum scrolling
  const dist = Math.abs(target - cur);
  const ms = Math.abs(v) > 0.05 ? (3 * dist) / Math.abs(v) : glideMs(dist);
  return { target, ms: Math.round(Math.min(1400, Math.max(320, ms))) };
}
const outCubic = (x: number) => 1 - (1 - x) ** 3;

export function attachDirectionalSnap(el: HTMLElement): () => void {
  let anim = 0;
  let programmatic = false;
  let touching = false;
  let samples: { t: number; x: number }[] = [];
  let timer = 0;
  let wheelIdle = 0;

  const reduce = () => reducedMotion();
  const max = () => el.scrollWidth - el.clientWidth;
  const snapPoints = () => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    return [...el.children].map((c) => Math.min(max(), Math.max(0, (c as HTMLElement).offsetLeft - pad)));
  };
  const stop = () => {
    cancelAnimationFrame(anim);
    programmatic = false;
  };
  /** Animate to target over ms with the given curve. */
  const run = (target: number, ms: number, ease: (x: number) => number) => {
    cancelAnimationFrame(anim);
    const from = el.scrollLeft, dist = target - from;
    if (Math.abs(dist) < 1) return;
    if (reduce()) { el.scrollLeft = target; return; }
    const t0 = performance.now();
    programmatic = true;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      el.scrollLeft = from + dist * ease(k);
      if (k < 1 && programmatic) anim = requestAnimationFrame(step);
      else programmatic = false;
    };
    anim = requestAnimationFrame(step);
  };

  // touch: on release, take over the momentum and coast to an item edge in one go
  const down = () => { touching = true; stop(); samples = []; };
  const onScroll = () => {
    if (touching) {
      const t = performance.now();
      samples.push({ t, x: el.scrollLeft });
      while (samples.length > 2 && t - samples[0].t > 100) samples.shift();
    }
    if (!programmatic && !touching && !gesture) {
      // something else moved it (keyboard, scrollbar, the arrows): settle softly once it stops
      clearTimeout(timer);
      timer = window.setTimeout(settle, 160);
    }
  };
  const up = () => {
    if (!touching) return;
    touching = false;
    const a = samples[0], b = samples[samples.length - 1];
    const v = a && b && b.t > a.t ? (b.x - a.x) / (b.t - a.t) : 0;
    if (!a || Math.abs(b.x - a.x) < 1) return settle();
    // stop the browser's own coasting (it would fight ours), then coast ourselves from the same speed
    el.style.overflowX = 'hidden';
    requestAnimationFrame(() => {
      el.style.overflowX = '';
      const { target, ms } = coast(el.scrollLeft, v, snapPoints());
      run(target, ms, outCubic);
    });
  };
  const settle = () => {
    if (programmatic || touching || gesture) return;
    const cur = el.scrollLeft, pts = snapPoints();
    if (pts.some((p) => Math.abs(p - cur) < 2)) return;
    run(nearestPoint(pts, cur), glideMs(nearestPoint(pts, cur) - cur), easeOut);
  };

  // sideways wheel / trackpad. While fingers move, the row follows them 1:1. Once the trackpad's own coasting kicks
  // in (the deltas start shrinking), we work out where that coast would end and take over with one slowdown that
  // starts at the same speed and ends on the item edge nearest it, so there's no lurch and no late snap. A slow drag
  // that just stops glides softly onto the nearest edge. A notched mouse wheel steps one item per notch.
  let raw = 0, gesture = false, landing = false, prev = 0, shrinking = 0, drops = 0, lastT = 0, notchTo: number | null = null;
  const pickEdge = (at: number, dir: number) => {
    const pts = snapPoints(), cur = el.scrollLeft;
    let aim = nearestPoint(pts, at);
    if (dir > 0 && aim < cur - 0.5) aim = pts.find((q) => q > cur) ?? aim;
    if (dir < 0 && aim > cur + 0.5) aim = [...pts].reverse().find((q) => q < cur) ?? aim;
    return aim;
  };
  const wheel = (e: WheelEvent) => {
    const dx = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0) * (e.deltaMode === 1 ? 32 : 1);
    if (!dx || reduce()) return;
    e.preventDefault();
    const now = performance.now();
    // a new swipe while we're still coasting from the last one: the deltas jump back up (or turn round)
    const fresh = !gesture || (landing && notchTo === null && (Math.sign(dx) !== Math.sign(prev) || Math.abs(dx) > Math.abs(prev) + 4));
    if (fresh) {
      cancelAnimationFrame(anim);
      programmatic = false;
      gesture = true;
      landing = false;
      shrinking = drops = 0;
      prev = 0;
      notchTo = null;
      raw = el.scrollLeft;
    }
    clearTimeout(wheelIdle);
    wheelIdle = window.setTimeout(() => {
      gesture = false;
      notchTo = null;
      if (!landing) { // a slow drag that stopped
        const to = pickEdge(raw, 0);
        run(to, glideMs(to - raw), easeOut);
      }
    }, 120);
    const dt = Math.max(8, Math.min(50, now - lastT));
    lastT = now;
    if (e.deltaMode !== 0 || (!prev && Number.isInteger(dx) && Math.abs(dx) >= 100) || notchTo !== null) {
      // a mouse-wheel notch: one item along per notch
      const base = notchTo ?? el.scrollLeft;
      const pts = snapPoints();
      notchTo = dx > 0 ? pts.find((q) => q > base + 0.5) ?? base : [...pts].reverse().find((q) => q < base - 0.5) ?? base;
      landing = true;
      prev = dx;
      return run(notchTo, 420, outCubic);
    }
    if (landing) { prev = dx; return; } // the coast is already being steered onto an edge
    raw = Math.min(max(), Math.max(0, raw + dx));
    programmatic = true; // our own move: don't let onScroll start a settle
    el.scrollLeft = raw;
    programmatic = false;
    // coasting: deltas that never grow and keep dropping (trackpads repeat whole numbers: 8, 8, 7, 7, 6…).
    // A steady slow drag repeats too, but never drops, so it isn't mistaken for a coast.
    if (Math.sign(dx) === Math.sign(prev) && Math.abs(dx) <= Math.abs(prev)) {
      shrinking++;
      if (Math.abs(dx) < Math.abs(prev)) drops++;
    } else shrinking = drops = 0;
    prev = dx;
    if (shrinking >= 3 && drops >= 2) {
      // the coast: deltas fall off roughly geometrically (×0.95 per event), so about 19× the last one is left
      landing = true;
      const v = Math.abs(dx) / dt; // px/ms right now
      const to = pickEdge(raw + dx * 19, Math.sign(dx));
      const ms = Math.min(1400, Math.max(260, (3 * Math.abs(to - raw)) / Math.max(v, 0.05))); // outCubic starts at 3·dist/ms
      run(to, ms, outCubic);
    }
  };

  el.addEventListener('scroll', onScroll, { passive: true });
  el.addEventListener('pointerdown', down);
  el.addEventListener('touchstart', down, { passive: true });
  el.addEventListener('wheel', wheel, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('touchend', up);
  window.addEventListener('touchcancel', up);
  return () => {
    stop();
    clearTimeout(timer);
    clearTimeout(wheelIdle);
    el.removeEventListener('scroll', onScroll);
    el.removeEventListener('pointerdown', down);
    el.removeEventListener('touchstart', down);
    el.removeEventListener('wheel', wheel);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('touchend', up);
    window.removeEventListener('touchcancel', up);
  };
}
