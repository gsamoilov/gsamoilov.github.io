import { describe, expect, it } from 'vitest';
import { releaseTime } from '../supabase/functions/_shared/dates';

describe('releaseTime', () => {
  it('reads a store date that names a day', () => {
    expect(new Date(releaseTime('Nov 19, 2026')!).getDate()).toBe(19);
    expect(new Date(releaseTime('19 Nov, 2026')!).getMonth()).toBe(10);
  });
  it('skips vague dates', () => {
    for (const d of ['Q3 2026', 'Coming soon', '2026', 'To be announced', 'Nov 2026', '']) expect(releaseTime(d)).toBeNull();
  });
});
