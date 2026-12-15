import type { ComponentChildren } from 'preact';
import type { Plat } from '../../supabase/functions/_shared/gamingStats';

const NAME: Record<Plat, string> = { steam: 'Steam', psn: 'PlayStation', xbox: 'Xbox' };

/**
 * A number made of several platforms' numbers: shows the total, and when more than one platform adds to it, a
 * small ⓘ that opens the split ("Steam 120h · PlayStation 80h"), plus an optional note under it.
 */
export function SplitValue({ children, by, fmt, note, more, class: cls = '' }: { children: ComponentChildren; by: Partial<Record<Plat, number | string | null | undefined>>; fmt?: (v: number) => string; note?: string; /** extra lines in the popup, e.g. which games */ more?: string[]; class?: string }) {
  const rows = (Object.keys(NAME) as Plat[]).filter((p) => by[p] !== undefined && by[p] !== null && by[p] !== 0);
  if (rows.length < 2 && !note && !more?.length) return <span class={cls}>{children}</span>;
  return (
    <span class={`has-tip split ${cls}`}>
      <button type="button" class="split-trigger" aria-label={`${rows.map((p) => `${NAME[p]} ${fmtv(by[p], fmt)}`).join(', ')}`}>
        {children}
        <i class="tip-i" aria-hidden="true">i</i>
      </button>
      <span role="tooltip" class="tip">
        {rows.map((p) => (
          <span class="split-row"><span>{NAME[p]}</span><b>{fmtv(by[p], fmt)}</b></span>
        ))}
        {more?.length ? <span class="split-more">{more.slice(0, 8).map((m) => <span>{m}</span>)}{more.length > 8 && <span class="muted">+{more.length - 8} more</span>}</span> : null}
        {note && <span class="split-note">{note}</span>}
      </span>
    </span>
  );
}

const fmtv = (v: number | string | null | undefined, fmt?: (v: number) => string) => (typeof v === 'number' ? (fmt ? fmt(v) : v.toLocaleString()) : String(v ?? ''));
