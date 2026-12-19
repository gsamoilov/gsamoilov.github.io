/**
 * Accessibility settings (Settings → Accessibility). Each is a class on <html>, set before first paint by
 * index.html (keys samoilov:a11y-<id>), so there's no flash of the default look.
 */
export const A11Y = [
  { id: 'motion', title: 'Reduce motion', help: 'Still backgrounds and no animations, whatever your device is set to.' },
  { id: 'text', title: 'Larger text', help: 'Everything a size bigger.' },
  { id: 'contrast', title: 'More contrast', help: 'Brighter secondary text and clearer edges.' },
  { id: 'links', title: 'Underline links', help: 'So links don’t rely on colour alone.' },
] as const;
export type A11yId = (typeof A11Y)[number]['id'];
export const A11Y_EVENT = 'samoilov:a11y';

export const a11yOn = (id: A11yId) => document.documentElement.classList.contains(`a11y-${id}`);
export function setA11y(id: A11yId, on: boolean) {
  document.documentElement.classList.toggle(`a11y-${id}`, on);
  try { localStorage.setItem(`samoilov:a11y-${id}`, on ? '1' : '0'); } catch { /* blocked: this visit only */ }
  dispatchEvent(new Event(A11Y_EVENT));
}

/** The device asks for less motion, or the site setting does. */
export const reducedMotion = () => a11yOn('motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
