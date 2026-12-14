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
  // wheel / trackpad: we move the row ourselves towards a target the wheel pushes along
  let wheelTarget: number | null = null;
  let wheelIdle = 0;

  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const max = () => el.scrollWidth - el.clientWidth;
  const snapPoints = () => {
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    return [...el.children].map((c) => Math.min(max(), Math.max(0, (c as HTMLElement).offsetLeft - pad)));
  };
  const stop = () => {
    cancelAnimationFrame(anim);
    programmatic = false;
    wheelTarget = null;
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
    if (!programmatic && !touching && wheelTarget === null) {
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
    if (programmatic || touching || wheelTarget !== null) return;
    const cur = el.scrollLeft, pts = snapPoints();
    if (pts.some((p) => Math.abs(p - cur) < 2)) return;
    run(nearestPoint(pts, cur), glideMs(nearestPoint(pts, cur) - cur), easeOut);
  };

  // sideways wheel / trackpad: the wheel pushes a raw target along; the row chases the item edge nearest it,
  // never one behind the way it's going, so it eases straight onto an edge with no snap back
  let raw = 0, pos = 0, from = 0, gesture = false;
  const wheel = (e: WheelEvent) => {
    const dx = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
    if (!dx || reduce()) return;
    e.preventDefault();
    if (!gesture) {
      // a new gesture starts from where the row is
      cancelAnimationFrame(anim);
      programmatic = false;
      gesture = true;
      raw = pos = from = el.scrollLeft;
    }
    raw = Math.min(max(), Math.max(0, raw + dx * (e.deltaMode === 1 ? 32 : 1)));
    const pts = snapPoints();
    let aim = nearestPoint(pts, raw);
    // a small push still moves one item; and never aim behind the way it's going
    if (raw - from > 24 && aim <= from + 0.5) aim = pts.find((q) => q > from + 0.5) ?? aim;
    if (from - raw > 24 && aim >= from - 0.5) aim = [...pts].reverse().find((q) => q < from - 0.5) ?? aim;
    if (dx > 0 && aim < pos - 0.5) aim = pts.find((q) => q > pos) ?? aim;
    if (dx < 0 && aim > pos + 0.5) aim = [...pts].reverse().find((q) => q < pos) ?? aim;
    const start = wheelTarget === null;
    wheelTarget = aim;
    clearTimeout(wheelIdle);
    wheelIdle = window.setTimeout(() => (gesture = false), 160);
    if (start) follow();
  };
  const follow = () => {
    programmatic = true;
    const step = () => {
      if (wheelTarget === null) { programmatic = false; return; }
      const d = wheelTarget - pos;
      if (Math.abs(d) < 0.6) {
        el.scrollLeft = pos = wheelTarget;
        wheelTarget = null;
        programmatic = false;
        anim = 0;
        return;
      }
      pos += d * 0.13; // a soft chase, kept as a float (scrollLeft rounds small steps away)
      el.scrollLeft = pos;
      anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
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
