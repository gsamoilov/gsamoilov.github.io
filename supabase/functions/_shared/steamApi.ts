import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

/** Steam Web API calls with a Postgres-backed cache. The key comes from Supabase secrets only. */
export function steamKey(): string {
  const k = Deno.env.get('STEAM_API_KEY');
  if (!k) throw new Error('STEAM_API_KEY secret is not set');
  return k;
}

// a warm function instance keeps recent answers in memory too, so repeat lookups skip the database read
const mem = new Map<string, { payload: unknown; exp: number }>();
const MEM_MAX = 300;
const MEM_TTL = 60_000; // at most a minute: other instances may delete a key (a profile refresh) meanwhile
const remember = (key: string, payload: unknown, exp: number) => {
  mem.delete(key);
  mem.set(key, { payload, exp: Math.min(exp, Date.now() + MEM_TTL) });
  if (mem.size > MEM_MAX) mem.delete(mem.keys().next().value!); // oldest first
};
/** Drop a key from this instance's memory (call next to deleting it from steam_cache). */
export const forget = (key: string) => void mem.delete(key);

const runtime = () => (globalThis as { EdgeRuntime?: { waitUntil(p: PromiseLike<unknown>): void } }).EdgeRuntime;
/** In the deployed function: finish `p` after the response is sent. Elsewhere (tests): returns it to await. */
export const inBackground = (p: PromiseLike<unknown>): PromiseLike<unknown> | undefined => {
  const rt = runtime();
  if (!rt) return p;
  rt.waitUntil(p);
};

export async function cached<T>(
  db: SupabaseClient,
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>,
): Promise<T> {
  const hot = runtime() ? mem.get(key) : undefined; // memory only in the deployed function (tests reuse keys)
  if (hot && hot.exp > Date.now()) return hot.payload as T;
  const { data } = await db.from('steam_cache').select('payload, expires_at').eq('key', key).maybeSingle();
  if (data && new Date(data.expires_at).getTime() > Date.now()) {
    remember(key, data.payload, new Date(data.expires_at).getTime());
    return data.payload as T;
  }

  try {
    const fresh = await fetcher();
    const exp = Date.now() + ttlSeconds * 1000;
    remember(key, fresh, exp);
    // answer now; the cache write finishes in the background
    await inBackground(
      db.from('steam_cache').upsert({ key, payload: fresh, fetched_at: new Date().toISOString(), expires_at: new Date(exp).toISOString() }).then(() => {}, () => {}),
    );
    return fresh;
  } catch (err) {
    if (data) return data.payload as T; // Steam down or rate-limited: serve the stale copy
    throw err;
  }
}

export interface PlayerSummary {
  steamid: string;
  personaname: string;
  avatarfull: string;
  profileurl: string;
  communityvisibilitystate: number;
  /** 0 offline, 1+ online/busy/away… */
  personastate?: number;
  /** set while the player is in a game (only visible for public profiles) */
  gameid?: string;
  gameextrainfo?: string;
}

export async function getPlayerSummaries(steamids: string[]): Promise<PlayerSummary[]> {
  const url = new URL('https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/');
  url.searchParams.set('key', steamKey());
  url.searchParams.set('steamids', steamids.join(','));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`GetPlayerSummaries ${res.status}`);
  const body = await res.json();
  return body?.response?.players ?? [];
}
