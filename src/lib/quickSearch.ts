import type { SearchHit } from '../platform/steamClient';

/** One popular game, compact: [igdbId, appid, name, IGDB cover image id, year, platforms joined by ·]. */
export type IndexRow = [number, number | null, string, string, number | null, string];

const norm = (x: string) => x.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const normed = new WeakMap<IndexRow[], string[]>();

/**
 * Instant matches from the popular-games list, before the real search answers: every word typed must appear in
 * the name; names that start with the text come first, then the list's own order (most popular first).
 */
export function quickMatch(rows: IndexRow[], q: string, n = 8): SearchHit[] {
  const t = norm(q);
  const words = t.split(' ').filter(Boolean);
  if (!words.length) return [];
  let names = normed.get(rows);
  if (!names) normed.set(rows, (names = rows.map((r) => norm(r[2]))));
  const starts: IndexRow[] = [], rest: IndexRow[] = [];
  names.forEach((name, i) => {
    if (words.every((w) => name.includes(w))) (name.startsWith(t) ? starts : rest).push(rows[i]);
  });
  return [...starts, ...rest].slice(0, n).map((r) => ({
    igdbId: r[0],
    appid: r[1],
    name: r[2],
    cover: r[3] ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${r[3]}.jpg` : '',
    year: r[4],
    platforms: r[5] ? r[5].split('·') : [],
  }));
}
