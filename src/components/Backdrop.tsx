import { useEffect, useRef } from 'preact/hooks';
import { useTheme } from '../lib/theme';
import { preloadBackdrops, startBackdrop } from '../lib/backdrop';

/** Full-screen animated background for the current theme (behind all content). */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  useEffect(() => {
    if (!ref.current) return;
    return startBackdrop(ref.current, theme.backdrop.kind, theme.backdrop.colors);
  }, [theme.id, theme.backdrop.colors.join()]);
  useEffect(preloadBackdrops, []);
  // the scene is strongest at the top of a page and fades as you scroll into content
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    // phones: a calmer, dimmer scene
    const phone = matchMedia('(hover: none)').matches;
    const onScroll = () => {
      const max = phone && !document.body.classList.contains('hub-mode') ? 0.6 : 1; // /go keeps its scene bright
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => (el.style.opacity = String(max * Math.max(0.3, 1 - scrollY / (innerHeight * 0.9)))));
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, []);
  return (
    <>
      <div class="ambient" />
      <canvas class="backdrop" ref={ref} aria-hidden="true" />
    </>
  );
}
