// Run: deno test tests/deno/ — picking a game's Fandom wiki from Fandom's search
import { assertEquals } from 'jsr:@std/assert@1';
import { pickFandom, type FandomHit } from '../../supabase/functions/steam/fandom.ts';

const h = (name: string, sub: string, pageViews: number, hub = 'games'): FandomHit => ({ name, url: `https://${sub}.fandom.com/`, hub, language: 'en', pageViews });

Deno.test('fandom: initials, most viewed, related only', () => {
  const gta = pickFandom('Grand Theft Auto V', [h('Grand Theft Auto V Wiki', 'grandtheftauto-v', 100), h('GTA Wiki', 'gta', 1_000_000), h('(fake) Grand Theft Auto 5 Wiki', 'fakegta5', 10)]);
  assertEquals(gta?.hit.url, 'https://gta.fandom.com/');
  assertEquals(gta?.exact, false);
  const bf = pickFandom('Battlefield 6', [h('Battlefield Wiki', 'battlefield', 100_000), h('Super Mario Main Series Wiki', 'super-mario-main-series', 10)]);
  assertEquals(bf?.hit.url, 'https://battlefield.fandom.com/');
  assertEquals(pickFandom('Hades', [h('Hades Wiki', 'hades', 50_000)])?.exact, true);
  // nothing related, or only a books wiki / a tiny one: no wiki
  assertEquals(pickFandom('Obscure Indie', [h('Fortnite Wiki', 'fortnite', 500_000)]), null);
  assertEquals(pickFandom('The Call of the Wild', [h('The Call of the Wild Wiki', 'the-call-of-the-wild', 50_000, 'books')]), null);
  assertEquals(pickFandom('Tiny', [h('Tiny Wiki', 'tiny', 10)]), null);
  assertEquals(pickFandom('Hades', [{ name: 'Hades Wiki', url: 'https://evil.example.com/', hub: 'games', pageViews: 1e6 }]), null);
});
