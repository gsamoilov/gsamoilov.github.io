import { useEffect, useRef } from 'preact/hooks';
import { useLocation } from 'preact-iso';

/**
 * Page changes flow instead of snapping: the old page fades away while the new one rises in (View Transitions,
 * where the browser has them). The top bar and tab bar stay still. Back/forward get the same treatment.
 * Browsers without View Transitions just change pages as before (main still eases in, see mobile.css).
 */
export function SmoothNav() {
  const { route, url } = useLocation();
  const viaTransition = useRef(false);
  // a page change made in code (route() without a transition) still gets the CSS rise-in
  useEffect(() => {
    if (!viaTransition.current) document.documentElement.classList.remove('navigated');
    viaTransition.current = false;
  }, [url]);
  useEffect(() => {
    const vt = (document as any).startViewTransition?.bind(document) as ((cb: () => Promise<void>) => unknown) | undefined;
    if (!vt || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // let Preact render the new route before the browser takes the "after" picture
    const settle = () => new Promise<void>((r) => setTimeout(r, 0));
    const go = (url: string, replace = false) => {
      document.documentElement.classList.add('navigated'); // see motion.css: the transition is the only animation
      viaTransition.current = true;
      const root = document.documentElement;
      root.classList.add('vt');
      const t = vt(async () => {
        route(url, replace);
        await settle();
      }) as { finished?: Promise<void> } | undefined;
      const done = () => root.classList.remove('vt');
      if (t?.finished) t.finished.then(done, done);
      else done();
      return t;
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
