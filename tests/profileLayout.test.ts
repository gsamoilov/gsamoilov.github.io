import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, moveShowcase, readLayout } from '../src/lib/profileLayout';

describe('profile layout', () => {
  it('falls back to the default when nothing is saved', () => {
    expect(readLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(readLayout(undefined)).toEqual(DEFAULT_LAYOUT);
  });
  it('keeps known showcases once, in order (an empty list is a page with nothing on it)', () => {
    expect(readLayout(['top', 'bio', 'top', 'zzz', 4])).toEqual(['top', 'bio']);
    expect(readLayout([])).toEqual([]);
  });
  it('moves a showcase up and down, not past the ends', () => {
    expect(moveShowcase(['bio', 'stats', 'top'], 1, -1)).toEqual(['stats', 'bio', 'top']);
    expect(moveShowcase(['bio', 'stats', 'top'], 1, 1)).toEqual(['bio', 'top', 'stats']);
    expect(moveShowcase(['bio', 'stats'], 0, -1)).toEqual(['bio', 'stats']);
  });
});
