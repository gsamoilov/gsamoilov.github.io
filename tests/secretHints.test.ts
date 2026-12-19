// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { SECRET_HINTS } from '../src/lib/badges';
import { D as ICONS } from '../src/components/BadgeIcon';

test('every secret badge has a hint here, a "how" on the server and a drawn icon', () => {
  const server = readFileSync('supabase/functions/steam/secretBadges.ts', 'utf8');
  const block = server.slice(server.indexOf('const SECRET'), server.indexOf('export const SECRET_IDS'));
  const ids = [...block.matchAll(/^\s+'?([\w-]+)'?: \{ name/gm)].map((m) => m[1]);
  expect(Object.keys(SECRET_HINTS).sort()).toEqual(ids.sort());
  for (const id of ids) expect(ICONS[id], id).toBeTruthy();
});
