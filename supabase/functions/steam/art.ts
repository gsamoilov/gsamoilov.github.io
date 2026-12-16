/**
 * Steam artwork for games whose pictures only exist at Steam's newer hashed paths
 * (…/steam/apps/{appid}/{hash}/library_600x900.jpg). The plain …/steam/apps/{appid}/library_600x900.jpg 404s
 * for many recent games (e.g. Warhammer 40,000: Dawn of War – Definitive Edition), so the browser asks here when
 * the plain one fails. Uses the store's public IStoreBrowseService (no key). Cached for a week.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { cached, inBackground } from '../_shared/steamApi.ts';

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

const WEEK = 7 * 86400e3;
const getItems = async (appids: number[]) => {
  const input = { ids: appids.map((appid) => ({ appid })), context: { language: 'english', country_code: 'US' }, data_request: { include_assets: true } };
  const r = await fetch(`https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=${encodeURIComponent(JSON.stringify(input))}`);
  if (!r.ok) throw new Error(`steam ${r.status}`);
  return ((await r.json())?.response?.store_items ?? []) as any[];
};

/**
 * Art for many games in one go (a page full of posters): one cache read, one Steam call per 50 games not cached.
 * Same cache rows as steamArt. A failed Steam call leaves those games out (or serves their stale rows).
 */
export async function steamArts(db: SupabaseClient, appids: number[]): Promise<Record<number, SteamArtUrls>> {
  const ids = [...new Set(appids)].filter((a) => Number.isInteger(a) && a > 0).slice(0, 120);
  const out: Record<number, SteamArtUrls> = {};
  if (!ids.length) return out;
  const { data } = await db.from('steam_cache').select('key, payload, expires_at').in('key', ids.map((a) => `art:${a}`));
  const stale: Record<number, SteamArtUrls> = {};
  for (const r of (data ?? []) as any[]) {
    const a = Number(String(r.key).slice(4));
    if (new Date(r.expires_at).getTime() > Date.now()) out[a] = r.payload;
    else stale[a] = r.payload;
  }
  const miss = ids.filter((a) => !(a in out));
  const rows: { key: string; payload: SteamArtUrls; fetched_at: string; expires_at: string }[] = [];
  for (let i = 0; i < miss.length; i += 50) {
    const chunk = miss.slice(i, i + 50);
    const items = await getItems(chunk).catch(() => null);
    if (!items) {
      for (const a of chunk) if (stale[a]) out[a] = stale[a];
      continue;
    }
    const byId = new Map(items.map((it) => [Number(it?.appid ?? it?.id), it]));
    for (const a of chunk) {
      out[a] = artFromAssets(byId.get(a)?.assets);
      rows.push({ key: `art:${a}`, payload: out[a], fetched_at: new Date().toISOString(), expires_at: new Date(Date.now() + WEEK).toISOString() });
    }
  }
  if (rows.length) await inBackground(db.from('steam_cache').upsert(rows).then(() => {}, () => {}));
  return out;
}
