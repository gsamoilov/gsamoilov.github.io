import { useEffect, useState } from 'preact/hooks';
import { FloatTip } from './FloatTip';

/** "12d 4h", "4h 12m", "12m 05s": time left until `at`, ticking live (every second in the last hour). */
export function untilLabel(ms: number): string {
  if (ms <= 0) return 'Out now';
  const s = Math.floor(ms / 1000), d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${String(s % 60).padStart(2, '0')}s`;
}

export function Countdown({ at, class: cls = 'countdown' }: { at: number; class?: string }) {
  const [now, setNow] = useState(Date.now());
  const left = at - now;
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), left < 3600_000 ? 1000 : 30_000);
    return () => clearInterval(id);
  }, [left < 3600_000]);
  const date = new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  return <FloatTip tip={`Out ${date}`}><span class={cls}><span class="cd-dot" aria-hidden="true" />{untilLabel(left)}</span></FloatTip>;
}
