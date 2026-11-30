/**
 * Site badges: little achievements for using samoilov. Fun ones are earned in the browser (glitching the
 * Cyberpunk save point, getting eaten by the anglerfish…) and saved to your account; others are worked out on
 * the server. Signed out, they wait on this device and sync when you sign in.
 */
import { callSteam } from '../platform/steamClient';
import { useAuth } from './auth';
import { useEffect } from 'preact/hooks';

export interface BadgeInfo { id: string; name: string; how: string; icon: string }
export const BADGES: BadgeInfo[] = [
  { id: 'glitched', name: 'Glitched', how: 'Spun the Cyberpunk save point until it glitched', icon: '⌁' },
  { id: 'snack', name: 'Snack', how: 'Got eaten by the anglerfish in the Abyss', icon: '🐟' },
  { id: 'nat20', name: 'Natural 20', how: 'Rolled a 20 on the D20', icon: '⬢' },
  { id: 'theme-hopper', name: 'Theme hopper', how: 'Tried every theme', icon: '◐' },
  { id: 'save-made', name: 'Saved', how: 'Marked a game as Playing', icon: '◆' },
  { id: 'all-platforms', name: 'Everywhere', how: 'Linked both PlayStation and Xbox', icon: '✦' },
];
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
    if (!session) return;
    const pending = read(PENDING);
    localStorage.setItem(PENDING, '[]');
    for (const id of pending) void callSteam('award-badge', { badge: id }).catch(() => queue(id));
  }, [session?.user.id]);
}
