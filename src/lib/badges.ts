/**
 * Site badges: little achievements for using samoilov. Fun ones are earned in the browser (glitching the
 * Cyberpunk save point, getting gulped by the big fish…) and saved to your account; others are worked out on
 * the server. Signed out, they wait on this device and sync when you sign in.
 */
import { callSteam } from '../platform/steamClient';
import { useAuth } from './auth';
import { useEffect } from 'preact/hooks';
import { syncUnlockFromBadges } from './konami';

export interface BadgeInfo { id: string; name: string; how: string; icon: string }
export const BADGES: BadgeInfo[] = [
  { id: 'owner', name: 'Owner', how: 'Runs samoilov.org', icon: '♛' },
  { id: 'mod', name: 'Moderator', how: 'Keeps samoilov.org tidy', icon: '⚑' },
  { id: 'glitched', name: 'Glitched', how: 'Spun the Cyberpunk save point until it glitched', icon: '⌁' },
  { id: 'snack', name: 'Snack', how: 'Got gulped by the big fish in the Alien Sea', icon: '🐟' },
  { id: 'nat20', name: 'Natural 20', how: 'Rolled a 20 on the D20', icon: '⬢' },
  { id: 'theme-hopper', name: 'Theme hopper', how: 'Tried every theme', icon: '◐' },
  { id: 'save-made', name: 'Saved', how: 'Marked a game as Playing', icon: '◆' },
  { id: 'all-platforms', name: 'Everywhere', how: 'Linked both PlayStation and Xbox', icon: '✦' },
  { id: 'linked', name: 'Crossplay', how: 'Linked a PlayStation or Xbox account', icon: '⇄' },
  { id: 'note-taker', name: 'Note taker', how: 'Wrote down where you left off in a game', icon: '✎' },
  { id: 'deal-hunter', name: 'Deal hunter', how: 'Watching the price of a game', icon: '%' },
  { id: 'quester', name: 'Big plans', how: 'Put 5 games on your wishlist', icon: '!' },
  { id: 'curator', name: 'Curator', how: 'Picked 3 favorite games', icon: '★' },
  { id: 'personalized', name: 'Made it yours', how: 'Set a custom link and wrote a bio', icon: '@' },
  { id: 'perfectionist', name: 'Perfectionist', how: 'Got every achievement in a Steam game', icon: '✔' },
  { id: 'veteran', name: 'Veteran', how: 'Over 1,000 hours played on Steam', icon: '⌛' },
  { id: 'wiki-reader', name: 'Bookworm', how: 'Read 10 wiki articles in the companion', icon: '❡' },
  { id: 'explorer', name: 'Explorer', how: 'Looked at 25 different games', icon: '⌖' },
  { id: 'night-owl', name: 'Night owl', how: 'Used the companion between midnight and 4 am', icon: '☾' },
  { id: 'konami', name: 'Cheat code', how: 'Entered the Konami code and found the Terminal theme', icon: '↑' },
  { id: 'sharpshooter', name: 'Sharpshooter', how: 'Hit six bottles with one cylinder in the Western', icon: '⌖' },
  { id: 'golden-berry', name: 'Golden', how: 'Found every strawberry on the Summit, then the golden one', icon: '🍓' },
];

/** Counts a thing in this browser and fires a badge once it reaches `goal` (e.g. 10 wiki articles). */
export function countTowards(badge: string, key: string, goal: number) {
  try {
    const k = `samoilov:count:${badge}`;
    const seen = new Set<string>(JSON.parse(localStorage.getItem(k) ?? '[]'));
    if (seen.size >= goal) return;
    seen.add(key);
    localStorage.setItem(k, JSON.stringify([...seen]));
    if (seen.size >= goal) dispatchEvent(new CustomEvent('samoilov:badge', { detail: badge }));
  } catch {
    /* storage blocked */
  }
}
export const badgeInfo = (id: string) => BADGES.find((b) => b.id === id);

const KEY = 'samoilov:badges';
const PENDING = 'samoilov:badges-pending';
const read = (k: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(k) ?? '[]');
  } catch {
    return [];
  }
};
let signedIn = false;

/** Earn a badge (only the first time does anything): shows a toast and saves it. */
export function earnBadge(id: string) {
  const have = read(KEY);
  if (have.includes(id)) return;
  localStorage.setItem(KEY, JSON.stringify([...have, id]));
  const b = badgeInfo(id);
  if (b) dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: `Badge unlocked: ${b.name}`, body: b.how, icon: b.icon } }));
  if (signedIn) void callSteam('award-badge', { badge: id }).catch(() => queue(id));
  else queue(id);
}
function queue(id: string) {
  const p = read(PENDING);
  if (!p.includes(id)) localStorage.setItem(PENDING, JSON.stringify([...p, id]));
}

/** Keeps the sign-in state in step and uploads badges earned while signed out. Call once (App). */
export function useBadgeSync() {
  const { session } = useAuth();
  useEffect(() => {
    signedIn = !!session;
    syncUnlockFromBadges(read(KEY));
    if (!session) return;
    void callSteam<string[]>('my-badges').then((b) => Array.isArray(b) && syncUnlockFromBadges(b), () => {});
    const pending = read(PENDING);
    localStorage.setItem(PENDING, '[]');
    for (const id of pending) void callSteam('award-badge', { badge: id }).catch(() => queue(id));
  }, [session?.user.id]);
}
