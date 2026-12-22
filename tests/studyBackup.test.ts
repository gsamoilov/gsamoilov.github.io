import { expect, it } from 'vitest';
import { backup, get, restore, set } from '../src/study/store';

it('a backup brings everything back, and other files change nothing', () => {
  set('decks', [{ id: 'd' }]);
  set('essay', 'first');
  const file = backup();
  set('decks', []);
  set('later', 1);
  expect(restore(file)).toBe(true);
  expect([get('decks', null), get('essay', ''), get('later', 0)]).toEqual([[{ id: 'd' }], 'first', 1]);
  for (const bad of ['', 'null', '{}', '[]', '{"app":"/study.","kv":[]}', '{"app":"/study.","kv":{"decks":"oops"}}']) expect(restore(bad)).toBe(false);
  expect(get('decks', null)).toEqual([{ id: 'd' }]);
});
