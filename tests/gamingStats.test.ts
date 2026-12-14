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
});
