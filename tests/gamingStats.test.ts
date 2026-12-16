import { describe, expect, it } from 'vitest';
import { combineStats } from '../supabase/functions/_shared/gamingStats';

describe('combineStats', () => {
  it('adds hours across platforms but counts a game played on two platforms once', () => {
    const s = combineStats({
      steam: [{ name: 'Hollow Knight', minutes: 600, earned: 40, total: 63 }, { name: 'Celeste', minutes: 300, earned: 32, total: 32 }],
      psn: [{ name: 'Hollow Knight™', minutes: 120, earned: 50, total: 63 }],
      xbox: [{ name: 'Halo', minutes: 0, earned: 0, total: 50 }], // owned, never played: ignored
    });
    expect(s.minutes).toBe(1020);
    expect(s.minutesBy).toEqual({ steam: 900, psn: 120, xbox: 0 });
    expect(s.games).toBe(2);
    expect(s.achievements).toBe(82); // Hollow Knight at its best (50) + Celeste 32, not 40 + 50 + 32
    expect(s.achievementsBy).toEqual({ steam: 72, psn: 50, xbox: 0 });
    expect(s.perfect).toBe(1);
    expect(s.avgCompletion).toBeCloseTo(((50 / 63 + 1) / 2) * 100, 0);
  });
  it('takes a known platform total over the sum of its games', () => {
    expect(combineStats({ steam: [], psn: [], xbox: [] }, { steam: 5000 }).minutes).toBe(5000);
  });
  it('adds self-logged games and reports the verified numbers they changed', () => {
    const by = { steam: [{ name: 'Celeste', minutes: 300, earned: 16, total: 32 }], psn: [], xbox: [] };
    const s = combineStats(by, undefined, [
      { name: 'Zelda', minutes: 6000, ratio: 1 },
      { name: 'Celeste', minutes: 999, ratio: 1 }, // already on Steam: Steam's record wins
      { name: 'Metroid', minutes: 0, ratio: null }, // nothing typed in: not counted
    ]);
    expect(s.minutes).toBe(6300);
    expect(s.games).toBe(2);
    expect(s.perfect).toBe(1);
    expect(s.achievements).toBe(16);
    expect(s.avgCompletion).toBe(75);
    expect(s.verified).toEqual({ minutes: 300, games: 1, perfect: 0, avgCompletion: 50 });
    expect(combineStats(by, undefined, [{ name: 'Celeste', minutes: 5, ratio: 1 }]).verified).toBeUndefined();
  });
});
