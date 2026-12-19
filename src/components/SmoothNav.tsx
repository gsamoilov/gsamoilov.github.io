import { useEffect } from 'preact/hooks';
import { useLocation } from 'preact-iso';
import { reducedMotion } from '../lib/a11y';

/**
 * Page changes flow instead of snapping: the old page fades away while the new one rises in (View Transitions,
 * where the browser has them). The top bar and tab bar stay still. Back/forward get the same treatment.
 * Browsers without View Transitions just change pages as before (main still eases in, see mobile.css).
 */
export function SmoothNav() {
  const { route } = useLocation();
  useEffect(() => {
    const vt = (document as any).startViewTransition?.bind(document) as ((cb: () => Promise<void>) => unknown) | undefined;
    if (!vt || reducedMotion()) return;
    // let Preact render the new route before the browser takes the "after" picture
    const settle = () => new Promise<void>((r) => setTimeout(r, 0));
    const go = (url: string, replace = false) => {
      // motion.css: the old page's picture fades over the live new page, which rises in
      return vt(async () => {
        route(url, replace);
        await settle();
      });
    };

    // runs after element handlers (so their onClick still works) and before preact-iso's own window listener
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      const a = e.composedPath().find((el) => (el as HTMLElement).nodeName === 'A') as HTMLAnchorElement | undefined;
      const href = a?.getAttribute('href');
      if (!a || !href || a.origin !== location.origin || href.startsWith('#') || a.download || !/^(_?self)?$/i.test(a.target)) return;
      const url = a.href.replace(location.origin, '');
      if (url === location.pathname + location.search) return;
      e.preventDefault();
      e.stopPropagation();
      go(url);
    };
    // back / forward: the URL has already changed; re-render the new one inside a transition
    const onPop = (e: PopStateEvent) => {
      e.stopImmediatePropagation();
      go(location.pathname + location.search, true);
    };
    document.addEventListener('click', onClick);
    addEventListener('popstate', onPop, { capture: true });
    return () => {
      document.removeEventListener('click', onClick);
      removeEventListener('popstate', onPop, { capture: true });
    };
  }, []);
  return null;
}
