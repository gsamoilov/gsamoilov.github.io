import type { ComponentChildren } from 'preact';
import { IconSteam, IconWarn } from './Icons';
import { PlatformIcon } from './PlatformBadges';
import type { Plat } from '../../supabase/functions/_shared/gamingStats';

const NAME: Record<Plat, string> = { steam: 'Steam', psn: 'PlayStation', xbox: 'Xbox' };
const MARK: Record<Plat, () => preact.JSX.Element> = {
  steam: () => <IconSteam />,
  psn: () => <PlatformIcon family="playstation" />,
  xbox: () => <PlatformIcon family="xbox" />,
};

/**
 * A number made of several platforms' numbers: shows the total, and when more than one platform adds to it, a
 * small ⓘ that opens the split ("Steam 120h · PlayStation 80h"), plus an optional note under it.
 */
export function SplitValue({ children, by, fmt, note, more, class: cls = '', warn }: { children: ComponentChildren; by: Partial<Record<Plat, number | string | null | undefined>>; fmt?: (v: number) => string; note?: string; /** extra lines in the popup, e.g. which games */ more?: string[]; class?: string; /** a ⚠ line at the end (self-logged stats in this number) */ warn?: ComponentChildren }) {
  const rows = (Object.keys(NAME) as Plat[]).filter((p) => by[p] !== undefined && by[p] !== null && by[p] !== 0);
  if (rows.length < 2 && !note && !more?.length && !warn) return <span class={cls}>{children}</span>;
  return (
    <span class={`has-tip split ${cls}`}>
      <button type="button" class="split-trigger" aria-label={`${rows.map((p) => `${NAME[p]} ${fmtv(by[p], fmt)}`).join(', ')}`}>
        {children}
        <i class="tip-i" aria-hidden="true">i</i>
      </button>
      <span role="tooltip" class="tip">
        {/* one platform: its row just repeats the number */}
        {rows.length > 1 && rows.map((p) => (
          <span class="split-row"><span class="split-plat">{MARK[p]()}<span class="sr-only">{NAME[p]}</span></span><b>{fmtv(by[p], fmt)}</b></span>
        ))}
        {more?.length ? <span class={`split-more ${rows.length > 1 ? 'split-sep' : ''}`}>{more.slice(0, 8).map((m) => <span>{m}</span>)}{more.length > 8 && <span class="muted">+{more.length - 8} more</span>}</span> : null}
        {note && <span class="split-note">{note}</span>}
        {warn && <span class="split-warn"><IconWarn class="ic" /><span>{warn}</span></span>}
      </span>
    </span>
  );
}

const fmtv = (v: number | string | null | undefined, fmt?: (v: number) => string) => (typeof v === 'number' ? (fmt ? fmt(v) : v.toLocaleString()) : String(v ?? ''));
