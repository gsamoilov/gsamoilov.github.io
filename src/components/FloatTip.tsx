import { useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import type { ComponentChildren } from 'preact';

/**
 * The site's popup (like .has-tip) for things inside clipped boxes (a poster's corner badge in a scrolling row):
 * drawn on <body> under the trigger while it's hovered or focused, so the poster's edges can't cut it off.
 */
export function FloatTip({ tip, children, class: cls = '' }: { tip: ComponentChildren; children: ComponentChildren; class?: string }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const show = (e: Event) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    setAt({ x: Math.min(Math.max(r.left + r.width / 2, 140), innerWidth - 140), y: r.bottom + 8 });
  };
  const hide = () => setAt(null);
  return (
    <span class={`float-tip-host ${cls}`} tabIndex={0} onPointerEnter={show} onPointerLeave={hide} onFocus={show} onBlur={hide}>
      {children}
      {at && createPortal(<span role="tooltip" class="tip float-tip" style={{ left: `${at.x}px`, top: `${at.y}px` }}>{tip}</span>, document.body)}
    </span>
  );
}
