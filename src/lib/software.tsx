import { useEffect, useState } from 'preact/hooks';

/**
 * Whether lists show software, mods and tools (Wallpaper Engine, Soundpad) next to games. Off by default; one
 * switch for the whole site, remembered on this device.
 */
const KEY = 'samoilov:show-software';
const EVT = 'samoilov:show-software';

export function useShowSoftware(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => localStorage.getItem(KEY) === '1');
  useEffect(() => {
    const sync = () => setOn(localStorage.getItem(KEY) === '1');
    addEventListener(EVT, sync);
    return () => removeEventListener(EVT, sync);
  }, []);
  return [on, (v: boolean) => {
    localStorage.setItem(KEY, v ? '1' : '0');
    dispatchEvent(new Event(EVT));
  }];
}

/**
 * A Steam chart without its software, ranks counted again among games only (so #4 is followed by #5, not #6),
 * with last week's rank and the climb worked out the same way. Unchanged when software is shown.
 */
export function chartWithout<T extends { rank: number; lastWeekRank: number | null; change: number | null; software?: boolean }>(chart: T[], showSoftware: boolean): T[] {
  if (showSoftware) return chart;
  const sw = chart.filter((e) => e.software);
  const above = (rank: number, key: 'rank' | 'lastWeekRank') => sw.filter((s) => s[key] !== null && s[key]! < rank).length;
  return chart.filter((e) => !e.software).map((e) => {
    const rank = e.rank - above(e.rank, 'rank');
    const lastWeekRank = e.lastWeekRank === null ? null : e.lastWeekRank - above(e.lastWeekRank, 'lastWeekRank');
    return { ...e, rank, lastWeekRank, change: lastWeekRank === null ? null : lastWeekRank - rank };
  });
}

/** "Include software" (Wallpaper Engine and co. are on Steam's chart too); only offered when there is some. */
export function SoftwareToggle({ count }: { count: number }) {
  const [on, setOn] = useShowSoftware();
  if (!count) return null;
  return (
    <button type="button" class="btn btn-ghost btn-sm sw-toggle" aria-pressed={on} onClick={() => setOn(!on)}>
      {on ? 'Hide software' : `Include software (${count})`}
    </button>
  );
}
