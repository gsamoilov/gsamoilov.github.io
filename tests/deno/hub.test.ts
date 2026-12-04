// Run: deno test tests/deno/ — link hub: URL checks and profile-picture sources
import { assertEquals, assertRejects } from 'jsr:@std/assert@1';
import { avatarSource, safeUrl, saveHub } from '../../supabase/functions/steam/hub.ts';
import { HttpError } from '../../supabase/functions/steam/logic.ts';

Deno.test('safeUrl: https only, adds the scheme, refuses junk', () => {
  assertEquals(safeUrl('instagram.com/yum'), 'https://instagram.com/yum');
  assertEquals(safeUrl('http://tiktok.com/@yum'), 'https://tiktok.com/@yum');
  assertEquals(safeUrl('javascript:alert(1)'), null);
  assertEquals(safeUrl('https://user:pw@evil.com'), null);
  assertEquals(safeUrl('https://localhost/x'), null);
  assertEquals(safeUrl('https://127.0.0.1/x'), null);
  assertEquals(safeUrl('not a url'), null);
});

Deno.test('avatarSource: knows the usual socials', () => {
  assertEquals(avatarSource('https://www.instagram.com/yum/'), { provider: 'instagram', user: 'yum' });
  assertEquals(avatarSource('https://www.tiktok.com/@yum'), { provider: 'tiktok', user: 'yum' });
  assertEquals(avatarSource('https://twitter.com/yum'), { provider: 'x', user: 'yum' });
  assertEquals(avatarSource('https://youtube.com/@yum'), { provider: 'youtube', user: 'yum' });
  assertEquals(avatarSource('https://www.reddit.com/user/yum'), { provider: 'reddit', user: 'yum' });
  assertEquals(avatarSource('https://bsky.app/profile/yum.bsky.social'), { provider: 'bluesky', user: 'yum.bsky.social' });
  assertEquals(avatarSource('https://discord.gg/abc'), null);
  assertEquals(avatarSource('https://youtube.com/watch?v=1'), null);
});

Deno.test('saveHub: only the owner', async () => {
  const db = { from: () => { const q: any = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { role: 'mod' } }) }; return q; } } as any;
  await assertRejects(() => saveHub(db, 'm', {}), HttpError, 'Only the owner');
});

import { declaredIcon } from '../../supabase/functions/steam/hub.ts';
Deno.test('declaredIcon: apple-touch-icon first, then the biggest raster icon, never SVG', () => {
  const html = `<head><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="icon" type="image/png" sizes="32x32" href="/i32.png">
    <link rel="icon" type="image/png" sizes="64x64" href="/i64.png"><link rel="apple-touch-icon" sizes="180x180" href="/images/apple-touch-icon.png"></head>`;
  assertEquals(declaredIcon(html, 'https://samoilov.org/'), 'https://samoilov.org/images/apple-touch-icon.png');
  assertEquals(declaredIcon('<link rel="shortcut icon" href="//cdn.x.com/f.ico">', 'https://x.com/a'), 'https://cdn.x.com/f.ico');
  assertEquals(declaredIcon('<link rel="icon" href="/only.svg">', 'https://x.com/'), null);
  assertEquals(declaredIcon('<link rel="stylesheet" href="/a.css">', 'https://x.com/'), null);
});
