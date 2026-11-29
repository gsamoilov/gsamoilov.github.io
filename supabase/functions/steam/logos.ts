/**
 * Game logos (transparent title art) from SteamGridDB, for games where Steam has none (or no Steam page at all).
 * Needs the STEAMGRIDDB_API_KEY secret. Results (including "no logo") are cached for a week.
 */
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { cached } from '../_shared/steamApi.ts';

const API = 'https://www.steamgriddb.com/api/v2';

export interface SgdbLogo { url: string; style: string; mime: string; language: string; score: number; nsfw?: boolean; humor?: boolean }
export interface SgdbGame { id: number; name: string; verified?: boolean }

/** Best logo: official artwork first, then white/black/custom; English or language-neutral; PNG; highest score. */
export function pickLogo(list: SgdbLogo[]): string | null {
  const style = (s: string) => ({ official: 0, white: 1, custom: 2, black: 3 } as Record<string, number>)[s] ?? 4;
  const ok = list.filter((l) => !l.nsfw && !l.humor && l.url && (l.mime === 'image/png' || l.mime === 'image/webp'));
  ok.sort((a, b) =>
    style(a.style) - style(b.style)
    || Number(b.language === 'en') - Number(a.language === 'en')
    || (b.score ?? 0) - (a.score ?? 0));
  return ok[0]?.url ?? null;
}

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();

/** The search hit that is this game: exact (normalised) name match, else the first verified/first result. */
export function pickGame(hits: SgdbGame[], name: string): SgdbGame | null {
  if (!hits.length) return null;
  const n = norm(name);
  return hits.find((h) => norm(h.name) === n) ?? hits.find((h) => norm(h.name).startsWith(n) && h.verified) ?? (norm(hits[0].name).includes(n) ? hits[0] : null);
}

async function sgdb<T>(path: string): Promise<T | null> {
  const key = Deno.env.get('STEAMGRIDDB_API_KEY');
  if (!key) return null;
  const r = await fetch(API + path, { headers: { Authorization: `Bearer ${key}` } });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`SteamGridDB ${r.status}`);
  const j = await r.json();
  return j?.success ? (j.data as T) : null;
}

const LOGO_QS = '?types=static&nsfw=false&humor=false';

export async function logo(db: SupabaseClient, q: { appid?: number; name?: string }): Promise<{ url: string | null }> {
  if (!Deno.env.get('STEAMGRIDDB_API_KEY')) return { url: null };
  if (q.appid) {
    return cached(db, `sgdb:logo:steam:${q.appid}`, 7 * 86400, async () => {
      const list = await sgdb<SgdbLogo[]>(`/logos/steam/${q.appid}${LOGO_QS}`);
      return { url: list ? pickLogo(list) : null };
    });
  }
  const name = String(q.name ?? '').trim().slice(0, 120);
  if (!name) return { url: null };
  return cached(db, `sgdb:logo:name:${norm(name)}`, 7 * 86400, async () => {
    const hits = await sgdb<SgdbGame[]>(`/search/autocomplete/${encodeURIComponent(name)}`);
    const game = hits ? pickGame(hits, name) : null;
    if (!game) return { url: null };
    const list = await sgdb<SgdbLogo[]>(`/logos/game/${game.id}${LOGO_QS}`);
    return { url: list ? pickLogo(list) : null };
  });
}
