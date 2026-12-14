import { useEffect, useState } from 'preact/hooks';

import { BadgeIcon } from './BadgeIcon';

/** `badge`: a site badge's id, drawn as its line icon instead of `icon` */
interface Toast { id: number; title: string; body?: string; icon?: string; badge?: string }

/** Small pop-ups in the corner (badge unlocks). Anything can show one with a `samoilov:toast` event. */
export function Toasts() {
  const [list, setList] = useState<Toast[]>([]);
  useEffect(() => {
    let n = 0;
    const on = (e: Event) => {
      const t = { id: ++n, ...(e as CustomEvent).detail } as Toast;
      setList((l) => [...l, t]);
      setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), 4500);
    };
    addEventListener('samoilov:toast', on);
    return () => removeEventListener('samoilov:toast', on);
  }, []);
  if (!list.length) return null;
  return (
    <div class="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div class="toast" key={t.id}>
          {(t.badge || t.icon) && <span class="toast-ic" aria-hidden="true">{t.badge ? <BadgeIcon id={t.badge} fallback={t.icon} /> : t.icon}</span>}
          <span>
            <b>{t.title}</b>
            {t.body && <span class="muted small">{t.body}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
