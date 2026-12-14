/**
 * Profile showcases, Steam-style: a public page is a list of showcases its owner adds, removes and orders
 * (Edit profile → Showcases). Stored as `profiles.layout` (ids in page order); null means DEFAULT_LAYOUT.
 * The server keeps its own copy of the ids (supabase/functions/steam/profileEdit.ts SHOWCASE_IDS).
 */
export type ShowcaseId = 'bio' | 'badges' | 'favorites' | 'recent' | 'played' | 'wishlist' | 'stats' | 'achievements' | 'top';

export const SHOWCASES: { id: ShowcaseId; name: string; about: string; icon: string }[] = [
  { id: 'bio', name: 'About me', about: 'Your bio', icon: '✎' },
  { id: 'badges', name: 'Site achievements', about: 'Badges you’ve earned on samoilov', icon: '★' },
  { id: 'favorites', name: 'Favorite games', about: 'Up to six games you pick', icon: '♥' },
  { id: 'recent', name: 'Playing lately', about: 'Games from the last two weeks', icon: '▶' },
  { id: 'played', name: 'Games played', about: 'Your library, most played first', icon: '▦' },
  { id: 'wishlist', name: 'Wishlist', about: 'Games you want to play', icon: '☆' },
  { id: 'stats', name: 'Gaming stats', about: 'Playtime, completion, achievements across platforms', icon: '◷' },
  { id: 'achievements', name: 'Achievement showcase', about: 'Your rarest, or ones you pick', icon: '🏆' },
  { id: 'top', name: 'Most played', about: 'Your top games by hours', icon: '⏱' },
];

/** What a page shows until its owner arranges it. */
export const DEFAULT_LAYOUT: ShowcaseId[] = ['bio', 'badges', 'favorites', 'recent', 'played', 'wishlist', 'stats', 'achievements'];

const KNOWN = new Set<string>(SHOWCASES.map((s) => s.id));
export const showcaseInfo = (id: ShowcaseId) => SHOWCASES.find((s) => s.id === id)!;

/** A stored layout made safe to render: known ids, each once; null/absent gives the default. */
export function readLayout(raw: unknown): ShowcaseId[] {
  if (!Array.isArray(raw)) return DEFAULT_LAYOUT;
  const out: ShowcaseId[] = [];
  for (const id of raw) if (typeof id === 'string' && KNOWN.has(id) && !out.includes(id as ShowcaseId)) out.push(id as ShowcaseId);
  return out;
}

/** Move the showcase at index i by d places (−1 up, +1 down). */
export function moveShowcase(list: ShowcaseId[], i: number, d: number): ShowcaseId[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const out = list.slice();
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
