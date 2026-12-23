/**
 * Animated site background: one effect per theme (src/backdrops/*), loaded on demand.
 * Handles the canvas, pointer tracking (position, velocity, button), clicks, pausing when the tab is hidden,
 * and a single still frame for prefers-reduced-motion.
 */
import type { BackdropKind } from './theme';
import type { Effect, Frame, Mouse } from '../backdrops/kit';
import { reducedMotion } from './a11y';
import { reloadOnce } from './stale';

const LOADERS: Record<BackdropKind, () => Promise<{ default: (colors: string[]) => Effect }>> = {
  embers: () => import('../backdrops/embers'),
  space: () => import('../backdrops/space'),
  rain: () => import('../backdrops/code'),
  western: () => import('../backdrops/western'),
  summit: () => import('../backdrops/summit'),
  sandbox: () => import('../backdrops/sandbox'),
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
  tundra: () => import('../backdrops/tundra'),
};

/** The live scene's debug actions (summon its rare events), for the debug panel; DEV_EVENT fires when they change. */
let liveDev: Record<string, () => void> = {};
export const sceneDev = () => liveDev;
export const DEV_EVENT = 'samoilov:scene-dev';
const setDev = (d: Record<string, () => void> | undefined) => {
  liveDev = d ?? {};
  dispatchEvent(new Event(DEV_EVENT));
};

export function startBackdrop(canvas: HTMLCanvasElement, kind: BackdropKind, colors: string[]): () => void {
  const ctx = canvas.getContext('2d')!;
  const reduced = reducedMotion();
  let alive = true;
  let effect: Effect | null = null;
  let w = 0, h = 0;
  const mouse: Mouse = { x: -9999, y: -9999, vx: 0, vy: 0, down: false, active: false, nx: 0, ny: 0 };
  // Every screen gets the same speed: the scene always advances in steps of 1/60 s, whatever the refresh rate.
  // (Most effects move things "per frame", so at 144 Hz or 240 Hz they used to run 2–4× too fast, and at 30 Hz,
  // e.g. an iPhone in Low Power Mode, half as fast.) Faster screens skip the frames in between; slower ones
  // take two steps per frame and only draw the last one.
  const STEP = 1 / 60;
  let simT = 0, acc = 0;
  let last = performance.now();
  // where the pointer was at the last step (its speed is measured per step, so it's the same at any Hz)
  let stepX = 0, stepY = 0;

  // the scenes are playable on the home page only; everywhere else they're just a backdrop (no clicks or keys)
  const onHome = () => location.pathname === '/';
  const frameInfo = (c: CanvasRenderingContext2D = ctx): Frame => ({ ctx: c, w, h, t: simT, dt: STEP, mouse, home: onHome(), paint: c === ctx });

  // the steps that are only catching up: everything runs, nothing is painted (painting is the costly part)
  const PAINT = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'drawImage', 'fillText', 'strokeText', 'putImageData']);
  const noop = () => {};
  const ghost = new Proxy(ctx, {
    get(t, p) {
      const v = (t as any)[p];
      return typeof v === 'function' ? (PAINT.has(p as string) ? noop : v.bind(t)) : v;
    },
    set(t, p, v) {
      (t as any)[p] = v;
      return true;
    },
  });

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
    // an effect can ask for fewer pixels (pixel art is scaled up anyway; soft scenes don't need retina sharpness)
    const dpr = Math.min(devicePixelRatio || 1, touch ? 1.25 : 1.5, effect?.maxDpr ?? 9);
    if (touch && effect && innerWidth === w && canvas.width === Math.round(w * dpr)) {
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
      stepX = e.clientX;
      stepY = e.clientY;
    }
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = e.pointerType === 'mouse' || mouse.down;
    mouse.nx = e.clientX / w - 0.5;
    mouse.ny = e.clientY / h - 0.5;
  };
  const onDown = (e: PointerEvent) => {
    if (e.button > 0 || (e.pointerType !== 'mouse' && !effect?.touch)) return; // no tap effects on touch screens (unless the effect wants them)
    mouse.down = true;
    mouse.active = true;
    mouse.x = stepX = e.clientX;
    mouse.y = stepY = e.clientY;
    if (!onHome()) return;
    // background effects are for clicks on empty space, not on controls or fields
    const t = e.target as HTMLElement;
    if (t.closest('input, textarea, select, a, button, label, summary, [role=button], [role=menuitemradio], [role=dialog], .lucky')) return;
    // the save point's box is square but the gem is round: its empty corners belong to the scene
    const gem = t.closest('.crystal');
    if (gem) {
      const r = gem.getBoundingClientRect();
      if (Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < Math.min(r.width, r.height) * 0.36) return;
    }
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

  // dev builds only: lets the refresh-rate test read the scene clock and count painted frames
  let painted = 0;
  if (import.meta.env.DEV) (window as any).__backdrop = { get t() { return simT; }, get painted() { return painted; } };

  let onStillScroll: (() => void) | null = null;
  let raf = 0;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    const now = performance.now();
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (document.hidden || !effect) return;
    if (touch && now < scrollingUntil && !effect.scrolls) return; // paused while scrolling; the pause isn't counted
    // how many 1/60 s steps are due (a little slack, so a 60 Hz screen's jitter never drops or doubles a step)
    acc += elapsed;
    let n = Math.floor(acc / STEP + 0.3);
    acc -= n * STEP;
    if (n > 4) (n = 4), (acc = 0); // a long hitch: don't race to catch up
    for (let i = 0; i < n; i++) {
      simT += STEP;
      // the pointer's speed in px per step, smoothed
      if (mouse.active) {
        mouse.vx = mouse.vx * 0.55 + (mouse.x - stepX) * 0.36;
        mouse.vy = mouse.vy * 0.55 + (mouse.y - stepY) * 0.36;
        stepX = mouse.x;
        stepY = mouse.y;
      } else mouse.vx = mouse.vy = 0;
      const lastStep = i === n - 1;
      if (lastStep) ctx.clearRect(0, 0, w, h), painted++;
      effect.frame(frameInfo(lastStep ? ctx : ghost));
    }
  };

  // (a tab left open across a deploy can't fetch the old scene file: that used to leave the background blank)
  LOADERS[kind]().catch(reloadOnce<Awaited<ReturnType<(typeof LOADERS)[BackdropKind]>>>).then((m) => {
    if (!alive) return;
    effect = m.default(colors);
    setDev(effect.dev);
    // with the page hidden (the eye button), a scene that follows the scroll still needs the page to scroll
    document.body.classList.toggle('scene-scrolls', !!effect.scrolls);
    resize();
    if (reduced) {
      // a single, still frame
      for (let i = 0; i < 60; i++) effect.frame({ ...frameInfo(), t: i / 60 });
      // still, but a scene that follows the scroll is redrawn when the page moves
      if (effect.scrolls) {
        let queued = 0;
        onStillScroll = () => {
          if (queued) return;
          queued = requestAnimationFrame(() => {
            queued = 0;
            ctx.clearRect(0, 0, w, h);
            effect?.frame({ ...frameInfo(), t: 1 });
          });
        };
        addEventListener('scroll', onStillScroll, { passive: true });
      }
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
  addEventListener('pointercancel', onUp, { passive: true }); // the system took the touch over: let go
  const onKey = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement)?.closest?.('input, textarea, select, [contenteditable]')) return;
    if (!onHome()) return;
    effect?.key?.(e.key.toLowerCase());
  };
  addEventListener('keydown', onKey);
  // phones have no keyboard to type a scene's code on: typing it into a search box on the home page counts too
  const onInput = (e: Event) => {
    const el = e.target as HTMLInputElement;
    const word = el.value.trim().toLowerCase();
    // the scenes' secret words also work typed into the search box (astrum: Overworld, sudo: Terminal)
    if (el.type !== 'search' || !effect?.key || !onHome() || (word !== 'astrum' && word !== 'sudo')) return;
    for (const k of word) effect.key(k);
    el.value = '';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.blur();
  };
  document.addEventListener('input', onInput);
  document.addEventListener('pointerleave', onLeave);
  // the Terraria scene's secret recolours the site's accents while it lasts
  const onAstral = (e: Event) => document.documentElement.classList.toggle('astral', !!(e as CustomEvent<boolean>).detail);
  addEventListener('samoilov:astral', onAstral);

  return () => {
    alive = false;
    if (effect) setDev(undefined);
    document.body.classList.remove('scene-scrolls');
    document.documentElement.classList.remove('astral');
    removeEventListener('samoilov:astral', onAstral);
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    removeEventListener('scroll', onScroll);
    if (onStillScroll) removeEventListener('scroll', onStillScroll);
    removeEventListener('pointermove', onMove);
    removeEventListener('pointerdown', onDown);
    removeEventListener('touchmove', onTouchMove);
    removeEventListener('pointerup', onUp);
    removeEventListener('pointercancel', onUp);
    removeEventListener('keydown', onKey);
    document.removeEventListener('input', onInput);
    document.removeEventListener('pointerleave', onLeave);
    ctx.clearRect(0, 0, w, h);
  };
}

// ---------- still previews (theme menu) ----------

const stills = new Map<string, HTMLCanvasElement>();
let stillToken = 0;

/** One still frame of a theme's background (no animation), cached per kind and screen size. */
async function stillFrame(kind: BackdropKind, colors: string[]): Promise<HTMLCanvasElement> {
  const w = innerWidth, h = innerHeight;
  const key = `${kind}:${colors.join()}:${w}x${h}`;
  const hit = stills.get(key);
  if (hit) return hit;
  const effect = (await LOADERS[kind]()).default(colors);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  effect.resize(w, h);
  const mouse: Mouse = { x: -9999, y: -9999, vx: 0, vy: 0, down: false, active: false, nx: 0, ny: 0 };
  // run it for a moment so it settles into a typical look (same as the reduced-motion still)
  for (let i = 0; i < 60; i++) {
    ctx.clearRect(0, 0, w, h);
    effect.frame({ ctx, w, h, t: i / 60, dt: 1 / 60, mouse, home: false, paint: true });
  }
  stills.set(key, c);
  return c;
}

/**
 * While the theme menu previews a theme: shows a still of that theme's background over the live one
 * (pass null to take it away). Only colours and the picture change; nothing moves.
 */
export function showStillBackdrop(theme: { backdrop: { kind: BackdropKind; colors: string[] } } | null) {
  const token = ++stillToken;
  let el = document.querySelector<HTMLCanvasElement>('canvas.backdrop-still');
  if (!theme) {
    el?.remove();
    return;
  }
  void stillFrame(theme.backdrop.kind, theme.backdrop.colors).then((src) => {
    if (token !== stillToken) return; // already moved on to another tile
    if (!el) {
      el = document.createElement('canvas');
      el.className = 'backdrop-still';
      el.setAttribute('aria-hidden', 'true');
      document.body.prepend(el);
    }
    el.width = src.width;
    el.height = src.height;
    el.getContext('2d')!.drawImage(src, 0, 0);
  }, () => {});
}
