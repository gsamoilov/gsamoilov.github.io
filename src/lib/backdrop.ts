/**
 * Animated site background: one effect per theme (src/backdrops/*), loaded on demand.
 * Handles the canvas, pointer tracking (position, velocity, button), clicks, pausing when the tab is hidden,
 * and a single still frame for prefers-reduced-motion.
 */
import type { BackdropKind } from './theme';
import type { Effect, Frame, Mouse } from '../backdrops/kit';

const LOADERS: Record<BackdropKind, () => Promise<{ default: (colors: string[]) => Effect }>> = {
  embers: () => import('../backdrops/embers'),
  space: () => import('../backdrops/space'),
  rain: () => import('../backdrops/code'),
  western: () => import('../backdrops/western'),
  summit: () => import('../backdrops/summit'),
  cyberpunk: () => import('../backdrops/cyberpunk'),
  anime: () => import('../backdrops/anime'),
  manga: () => import('../backdrops/manga'),
  realm: () => import('../backdrops/realm'),
  norse: () => import('../backdrops/norse'),
  hollow: () => import('../backdrops/hollow'),
  coast: () => import('../backdrops/coast'),
  subsea: () => import('../backdrops/subsea'),
  phosphor: () => import('../backdrops/phosphor'),
  ruins: () => import('../backdrops/ruins'),
};

export function startBackdrop(canvas: HTMLCanvasElement, kind: BackdropKind, colors: string[]): () => void {
  const ctx = canvas.getContext('2d')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let alive = true;
  let effect: Effect | null = null;
  let w = 0, h = 0;
  const mouse: Mouse = { x: -9999, y: -9999, vx: 0, vy: 0, down: false, active: false, nx: 0, ny: 0 };
  let lastX = 0, lastY = 0;
  const start = performance.now();
  let last = start;

  const frameInfo = (): Frame => {
    const now = performance.now();
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    return { ctx, w, h, t: (now - start) / 1000, dt, mouse };
  };

  // Phones: the address bar showing/hiding (e.g. pulling the page) fires resize with only the height changed.
  // Rebuilding then re-randomised the whole scene every frame, so on touch devices we only rebuild when the
  // width changes, and draw at the tallest height seen (the canvas is sized to the large viewport in CSS).
  const touch = matchMedia('(hover: none)').matches;
  if (touch) {
    // phones: canvas shadowBlur (glows) re-blurs every shape every frame and is the slowest thing effects do;
    // drop it there (most glows are cached sprites anyway)
    Object.defineProperty(ctx, 'shadowBlur', { get: () => 0, set: () => {}, configurable: true });
  }
  // phones: hold the animation still while the page is being scrolled, so scrolling gets the whole frame
  let scrollingUntil = 0;
  const onScroll = () => (scrollingUntil = performance.now() + 140);
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, touch ? 1.25 : 1.5);
    if (touch && effect && innerWidth === w) {
      if (innerHeight <= h) return;
    }
    w = innerWidth;
    h = touch ? Math.max(innerHeight, document.documentElement.clientHeight) : innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    effect?.resize(w, h);
  };
  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' && !effect?.touch) return; // cursor effects are for cursors, not fingers
    if (!mouse.active) {
      lastX = e.clientX;
      lastY = e.clientY;
    }
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.vx = mouse.vx * 0.6 + (e.clientX - lastX) * 0.4;
    mouse.vy = mouse.vy * 0.6 + (e.clientY - lastY) * 0.4;
    lastX = e.clientX;
    lastY = e.clientY;
    mouse.active = e.pointerType === 'mouse' || mouse.down;
    mouse.nx = e.clientX / w - 0.5;
    mouse.ny = e.clientY / h - 0.5;
  };
  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || (e.pointerType !== 'mouse' && !effect?.touch)) return; // no tap effects on touch screens (unless the effect wants them)
    mouse.down = true;
    mouse.active = true;
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    // background effects are for clicks on empty space, not on controls or fields
    if ((e.target as HTMLElement).closest('input, textarea, select, a, button, label, summary, [role=button], [role=menuitemradio], [role=dialog], .crystal, .lucky')) return;
    effect?.click?.(e.clientX, e.clientY, frameInfo());
  };
  const onUp = (e: PointerEvent) => {
    mouse.down = false;
    if (e.pointerType !== 'mouse') mouse.active = false;
  };
  const onLeave = () => {
    mouse.active = false;
    mouse.x = mouse.y = -9999;
  };

  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (document.hidden || !effect) return;
    if (touch && performance.now() < scrollingUntil) {
      last = performance.now(); // don't count the pause as one huge frame
      return;
    }
    const f = frameInfo();
    mouse.vx *= 0.9;
    mouse.vy *= 0.9;
    ctx.clearRect(0, 0, w, h);
    effect.frame(f);
  };

  LOADERS[kind]().then((m) => {
    if (!alive) return;
    effect = m.default(colors);
    resize();
    if (reduced) {
      // a single, still frame
      const f = frameInfo();
      for (let i = 0; i < 60; i++) effect.frame({ ...f, t: i / 60, dt: 1 / 60 });
    } else loop();
  });

  addEventListener('resize', resize);
  if (touch) addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointermove', onMove, { passive: true });
  addEventListener('pointerdown', onDown, { passive: true });
  // while dragging a toy with a finger, stop the page from scrolling under it
  const onTouchMove = (e: TouchEvent) => effect?.capturing?.() && e.cancelable && e.preventDefault();
  addEventListener('touchmove', onTouchMove, { passive: false });
  addEventListener('pointerup', onUp, { passive: true });
  document.addEventListener('pointerleave', onLeave);

  return () => {
    alive = false;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    removeEventListener('scroll', onScroll);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown);
    removeEventListener('touchmove', onTouchMove);
    removeEventListener('pointerup', onUp);
    document.removeEventListener('pointerleave', onLeave);
    ctx.clearRect(0, 0, w, h);
  };
}

/** Fetch every theme's background code in the background, so switching themes later is instant. */
export function preloadBackdrops() {
  const idle = (window as any).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 1500));
  idle(() => Object.values(LOADERS).forEach((load) => load().catch(() => {})), { timeout: 4000 });
}
