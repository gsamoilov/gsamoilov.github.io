import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { attachDirectionalSnap } from '../lib/directionalSnap';

/** Horizontal cover slider that snaps to the next cover's edge in the direction you scroll. */
export function PosterRow({ children }: { children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? attachDirectionalSnap(ref.current) : undefined), []);
  return (
    <div class="poster-row" ref={ref}>
      {children}
    </div>
  );
}
