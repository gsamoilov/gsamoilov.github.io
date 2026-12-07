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
  // the scene is strongest at the top of a page and fades as you scroll into content (less so for the
  // Overworld, whose view sinks into the caves as you scroll: that's the point of scrolling it)
  const floor = theme.backdrop.kind === 'sandbox' ? 0.6 : 0.3;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    // phones: a calmer, dimmer scene
    const phone = matchMedia('(hover: none)').matches;
    const onScroll = () => {
      const max = phone && !document.body.classList.contains('hub-mode') ? 0.6 : 1; // /go keeps its scene bright
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => (el.style.opacity = String(max * Math.max(floor, 1 - scrollY / (innerHeight * 0.9)))));
    };
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });
    return () => removeEventListener('scroll', onScroll);
  }, [floor]);
  return (
    <>
      <div class="ambient" />
      <canvas class="backdrop" ref={ref} aria-hidden="true" />
    </>
  );
}
