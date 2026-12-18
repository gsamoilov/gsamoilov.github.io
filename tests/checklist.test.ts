import { describe, expect, it } from 'vitest';
import { checkItems, toggleItem, toggleLines } from '../src/lib/checklist';

describe('checklist in notes', () => {
  const t = 'Mask shards\n[ ] Forgotten Crossroads\n[x] Greenpath\nplain';
  it('finds items', () => {
    expect(checkItems(t)).toEqual([{ line: 1, done: false, text: 'Forgotten Crossroads' }, { line: 2, done: true, text: 'Greenpath' }]);
  });
  it('ticks and unticks', () => {
    expect(toggleItem(t, 1)).toContain('[x] Forgotten Crossroads');
    expect(toggleItem(t, 2)).toContain('[ ] Greenpath');
    expect(toggleItem(t, 3)).toBe(t);
  });
  it('turns lines into items and back', () => {
    expect(toggleLines('a\nb\nc', 0, 3)).toBe('[ ] a\n[ ] b\nc');
    expect(toggleLines('[ ] a\n[x] b', 0, 8)).toBe('a\nb');
    expect(toggleLines('', 0, 0)).toBe('[ ] ');
  });
});
