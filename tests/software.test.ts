import { describe, expect, it } from 'vitest';
import { chartWithout } from '../src/lib/software';

describe('chartWithout', () => {
  const chart = [
    { rank: 4, lastWeekRank: 4, change: 0 },
    { rank: 5, lastWeekRank: 3, change: -2, software: true },
    { rank: 6, lastWeekRank: 9, change: 3 },
  ];
  it('drops software and counts ranks again among games', () => {
    expect(chartWithout(chart, false)).toEqual([
      { rank: 4, lastWeekRank: 3, change: -1 }, // software was #3 last week: this game was really #3 among games
      { rank: 5, lastWeekRank: 8, change: 3 },
    ]);
  });
  it('leaves the chart alone when software is shown', () => {
    expect(chartWithout(chart, true)).toBe(chart);
  });
});
