// Run: deno test tests/deno/ — profile shelves and stat badges
import { assertEquals } from 'jsr:@std/assert@1';
import { mergeShelf, type ShelfGame } from '../../supabase/functions/steam/shelf.ts';
import { statBadges } from '../../supabase/functions/steam/people.ts';

const g = (platform: ShelfGame['platform'], id: string, minutes: number | null, source: ShelfGame['source'] = 'auto'): ShelfGame => ({ platform, id, name: id, cover: '', minutes, source });

Deno.test('games played: auto + added, minus hidden, no duplicates, most played first', () => {
  const auto = [g('steam', 'a', 50), g('steam', 'b', 500), g('psn', 'c', 100), g('steam', 'hide-me', 999)];
  const manual = [g('igdb', 'old-favourite', null, 'manual'), g('steam', 'a', null, 'manual')];
  const out = mergeShelf(auto, manual, new Set(['steam:hide-me']));
  // by playtime, then hand-added games without hours at the end; 'a' appears once
  assertEquals(out.map((x) => x.id), ['b', 'c', 'a', 'old-favourite']);
});

Deno.test('stat badges', () => {
  assertEquals(statBadges(null), []);
  assertEquals(statBadges({ state: 'private' } as any), []);
  assertEquals(statBadges({ state: 'ok', perfectGames: 2, totalMinutes: 70000 } as any), ['perfectionist', 'veteran']);
});
