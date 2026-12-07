/**
 * Steam artwork for games whose pictures only exist at Steam's newer hashed paths
 * (…/steam/apps/{appid}/{hash}/library_600x900.jpg). The plain …/steam/apps/{appid}/library_600x900.jpg 404s
 * for many recent games (e.g. Warhammer 40,000: Dawn of War – Definitive Edition), so the browser asks here when
 * the plain one fails. Uses the store's public IStoreBrowseService (no key). Cached for a week.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { cached } from '../_shared/steamApi.ts';

export interface SteamArtUrls { cover: string | null; hero: string | null; header: string | null; capsule: string | null }

const CDN = 'https://shared.akamai.steamstatic.com/store_item_assets/';

/** Full URLs from a GetItems `assets` block. Exported for tests. */
export function artFromAssets(a: Record<string, string> | undefined): SteamArtUrls {
  const fmt = a?.asset_url_format;
  const url = (file?: string) => (fmt && file ? CDN + fmt.replace('${FILENAME}', file) : null);
  return { cover: url(a?.library_capsule), hero: url(a?.library_hero), header: url(a?.header), capsule: url(a?.small_capsule) };
}

export function steamArt(db: SupabaseClient, appid: number): Promise<SteamArtUrls> {
  return cached(db, `art:${appid}`, 7 * 86400, async () => {
    const input = { ids: [{ appid }], context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } };
    const r = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`);
    if (!r.ok) throw new Error(`steam ${r.status}`);
    const j = await r.json();
    return artFromAssets(j?.response?.store_items?.[0]?.assets);
  });
}
