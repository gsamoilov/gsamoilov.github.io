import { assertEquals } from 'jsr:@std/assert@1';
import { artFromAssets } from '../../supabase/functions/steam/art.ts';

Deno.test('artFromAssets builds hashed Steam URLs', () => {
  const a = artFromAssets({ asset_url_format: 'steam/apps/3556750/${FILENAME}?t=1', library_capsule: 'abc/library_600x900.jpg', header: 'def/header.jpg' });
  assertEquals(a.cover, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3556750/abc/library_600x900.jpg?t=1');
  assertEquals(a.header, 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/3556750/def/header.jpg?t=1');
  assertEquals(a.hero, null);
  assertEquals(artFromAssets(undefined).cover, null);
});
