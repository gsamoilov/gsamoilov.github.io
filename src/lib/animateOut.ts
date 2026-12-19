import { reducedMotion } from './a11y';
/**
 * Slides an element out and collapses the space it took, then resolves (so the list can drop it).
 * Instant with reduced motion, or if the element is already gone.
 */
export function animateOut(el: Element | null | undefined, ms = 380): Promise<void> {
  if (!el || !(el instanceof HTMLElement) || !el.isConnected || reducedMotion() || !el.animate) return Promise.resolve();
  const cs = getComputedStyle(el);
  const a = el.animate(
    [
      { opacity: 1, transform: 'none', height: `${el.offsetHeight}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, marginBottom: cs.marginBottom, borderTopWidth: cs.borderTopWidth, borderBottomWidth: cs.borderBottomWidth, overflow: 'hidden' },
      { opacity: 0, transform: 'translateX(28px) scale(.98)', offset: 0.45 },
      { opacity: 0, transform: 'translateX(28px) scale(.98)', height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px', borderTopWidth: '0px', borderBottomWidth: '0px', overflow: 'hidden' },
    ],
    { duration: ms, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' },
  );
  return a.finished.then(() => undefined, () => undefined);
}
