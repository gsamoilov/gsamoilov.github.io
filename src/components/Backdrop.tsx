import { useEffect, useRef } from 'preact/hooks';
import { useTheme } from '../lib/theme';
import { startBackdrop } from '../lib/backdrop';

/** Full-screen animated background for the current theme (behind all content). */
export function Backdrop() {
  const ref = useRef<HTMLCanvasElement>(null);
  const theme = useTheme();
  useEffect(() => {
    if (!ref.current) return;
    return startBackdrop(ref.current, theme.backdrop.kind, theme.backdrop.colors);
  }, [theme.id]);
  return (
    <>
      <div class="ambient" />
      <canvas class="backdrop" ref={ref} aria-hidden="true" />
    </>
  );
}
