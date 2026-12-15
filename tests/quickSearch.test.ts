import { describe, expect, it } from 'vitest';
import { quickMatch, type IndexRow } from '../src/lib/quickSearch';

const rows: IndexRow[] = [
  [1, 1091500, 'Cyberpunk 2077', 'abc', 2020, 'PC·PS5'],
  [2, null, 'The Witcher 3: Wild Hunt', '', 2015, ''],
  [3, 2807960, 'Battlefield 6', 'x', 2025, 'PC'],
  [4, null, 'Pokémon Legends: Z-A', 'y', 2025, 'Switch'],
];

describe('quickMatch', () => {
  it('needs every word, ignores case and accents', () => {
    expect(quickMatch(rows, 'wild WITCHER').map((h) => h.igdbId)).toEqual([2]);
    expect(quickMatch(rows, 'pokemon').map((h) => h.igdbId)).toEqual([4]);
    expect(quickMatch(rows, 'zelda')).toEqual([]);
  });
  it('puts names that start with the text first', () => {
    const r: IndexRow[] = [[9, null, 'Super Battlefield', '', null, ''], ...rows];
    expect(quickMatch(r, 'battle').map((h) => h.igdbId)).toEqual([3, 9]);
  });
  it('builds a full hit', () => {
    expect(quickMatch(rows, 'cyber')[0]).toEqual({ igdbId: 1, appid: 1091500, name: 'Cyberpunk 2077', cover: 'https://images.igdb.com/igdb/image/upload/t_cover_big/abc.jpg', year: 2020, platforms: ['PC', 'PS5'] });
  });
});
