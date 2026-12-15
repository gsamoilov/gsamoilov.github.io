/**
 * Gaming stats across Steam, PlayStation and Xbox (pure, no runtime APIs; shared with the website's tests).
 * Hours add up across platforms (they're different sessions). Achievements don't: a game played on two platforms
 * has the same achievement list on both, so each game counts once, at its best platform.
 */
import { normName } from './names.ts';

export type Plat = 'steam' | 'psn' | 'xbox';
export type Split = Record<Plat, number>;
/** One game on one platform: playtime and achievements earned / defined (total 0: none, or unknown). */
export interface PlatGame { name: string; minutes: number; earned: number; total: number }

export interface GamingStats {
  minutes: number;
  minutesBy: Split;
  games: number; // played, each game once
  gamesBy: Split;
  achievements: number; // each game once, at its best platform
  achievementsBy: Split; // as earned on each platform (can overlap)
  perfect: number;
  perfectBy: Split;
  /** the 100% games by name, each once (optional: older cached stats lack it) */
  perfectNames?: string[];
  avgCompletion: number | null; // % across games with at least one achievement
}

const zero = (): Split => ({ steam: 0, psn: 0, xbox: 0 });

/** `minutesBy` can be given when a platform's total is known better than the sum of its games (Steam's owned list). */
export function combineStats(by: Record<Plat, PlatGame[]>, minutesBy?: Partial<Split>): GamingStats {
  const out: GamingStats = { minutes: 0, minutesBy: zero(), games: 0, gamesBy: zero(), achievements: 0, achievementsBy: zero(), perfect: 0, perfectBy: zero(), avgCompletion: null };
  const games = new Map<string, { name: string; earned: number; ratio: number; perfect: boolean }>();
  for (const plat of ['steam', 'psn', 'xbox'] as Plat[]) {
    for (const g of by[plat]) {
      if (g.minutes <= 0 && g.earned <= 0) continue; // owned, never played
      out.minutesBy[plat] += g.minutes;
      out.gamesBy[plat]++;
      out.achievementsBy[plat] += g.earned;
      const perfect = g.total > 0 && g.earned >= g.total;
      if (perfect) out.perfectBy[plat]++;
      const k = normName(g.name);
      const was = games.get(k) ?? { name: g.name, earned: 0, ratio: 0, perfect: false };
      games.set(k, { name: was.name, earned: Math.max(was.earned, g.earned), ratio: Math.max(was.ratio, g.total > 0 ? g.earned / g.total : 0), perfect: was.perfect || perfect });
    }
    if (minutesBy?.[plat] !== undefined) out.minutesBy[plat] = minutesBy[plat]!;
  }
  out.minutes = out.minutesBy.steam + out.minutesBy.psn + out.minutesBy.xbox;
  out.games = games.size;
  const withAch = [...games.values()].filter((g) => g.earned > 0);
  out.achievements = withAch.reduce((n, g) => n + g.earned, 0);
  out.perfectNames = [...games.values()].filter((g) => g.perfect).map((g) => g.name);
  out.perfect = out.perfectNames.length;
  out.avgCompletion = withAch.length ? Math.round((withAch.reduce((n, g) => n + g.ratio, 0) / withAch.length) * 1000) / 10 : null;
  return out;
}
