/**
 * Site badges: little achievements for using samoilov. Fun ones are earned in the browser (glitching the
 * Cyberpunk save point, getting gulped by the big fish…) and saved to your account; others are worked out on
 * the server. Signed out, they wait on this device and sync when you sign in.
 */
import { callSteam } from '../platform/steamClient';
import { useAuth } from './auth';
import { useEffect } from 'preact/hooks';
import { syncUnlockFromBadges } from './konami';
import { isUnlocked } from './theme';

export interface BadgeInfo { id: string; name: string; how: string; icon: string }
/** Badges anyone can read about. Secret ones are below: only their ids are in the site's code. */
export const BADGES: BadgeInfo[] = [
  { id: 'owner', name: 'Owner', how: 'Runs samoilov.org', icon: '♛' },
  { id: 'mod', name: 'Moderator', how: 'Keeps samoilov.org tidy', icon: '⚑' },
  { id: 'theme-hopper', name: 'Theme hopper', how: 'Tried every theme', icon: '◐' },
  { id: 'save-made', name: 'Saved', how: 'Marked a game as Playing', icon: '◆' },
  { id: 'all-platforms', name: 'Everywhere', how: 'Linked both PlayStation and Xbox', icon: '✦' },
  { id: 'note-taker', name: 'Note taker', how: 'Wrote down where you left off in a game', icon: '✎' },
  { id: 'deal-hunter', name: 'Deal hunter', how: 'Watching the price of a game', icon: '%' },
  { id: 'quester', name: 'Big plans', how: 'Put 5 games on your wishlist', icon: '!' },
  { id: 'curator', name: 'Curator', how: 'Picked 3 favorite games', icon: '★' },
  { id: 'personalized', name: 'Made it yours', how: 'Set a custom link and wrote a bio', icon: '@' },
  { id: 'perfectionist', name: 'Perfectionist', how: 'Got every achievement in a Steam game', icon: '✔' },
  { id: 'veteran', name: 'Veteran', how: 'Over 1,000 hours played on Steam', icon: '⌛' },
  { id: 'wiki-reader', name: 'Bookworm', how: 'Read 10 wiki articles in the companion', icon: '❡' },
  { id: 'explorer', name: 'Explorer', how: 'Looked at 25 different games', icon: '⌖' },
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
/**
 * Secret badges: anyone may see a name and a short hint; how you actually get one stays on the server
 * (supabase/functions/steam/secretBadges.ts) and is only sent to people who have earned it.
 */
export const SECRET_HINTS: Record<string, { name: string; hint: string }> = {
  glitched: { name: 'Glitched', hint: 'Push it past its limit.' },
  snack: { name: 'Snack', hint: 'Something big lives down there.' },
  'night-owl': { name: 'Night owl', hint: 'Keep late hours.' },
  konami: { name: 'Cheat code', hint: 'An old code still works.' },
  sharpshooter: { name: 'Sharpshooter', hint: 'Don’t waste a bullet.' },
  'golden-berry': { name: 'Golden', hint: 'Leave nothing on the mountain.' },
  astral: { name: 'Infected', hint: 'Speak the old word for star.' },
  realm: { name: 'Sunlit', hint: 'Some doors are just an address.' },
  nat20: { name: 'Natural 20', hint: 'Luck of the roll.' },
  'over-overkill': { name: 'Over-overkill', hint: 'One target, every mark.' },
  'unrelenting-force': { name: 'Unrelenting force', hint: 'Use your whole voice.' },
  'close-encounter': { name: 'Close encounter', hint: 'Not everything up there is a star.' },
  liftoff: { name: 'Liftoff', hint: 'Something leaves for the moon.' },
  wish: { name: 'Make a wish', hint: 'Catch it before it fades.' },
  scatter: { name: 'Scatter', hint: 'Clear the wires.' },
  determined: { name: 'Determined', hint: 'Hear them out.' },
  'draugr-slayer': { name: 'Draugr slayer', hint: 'Put the dead back to rest.' },
  rested: { name: 'Rested', hint: 'Take a seat.' },
  'most-wanted': { name: 'Most wanted', hint: 'Two getaways at once.' },
  moth: { name: 'Like a moth', hint: 'Stay in the light.' },
  birdwatcher: { name: 'Birdwatcher', hint: 'Disturb the flock. A lot.' },
  'shadow-boxing': { name: 'Shadow boxing', hint: 'You’re not alone up there.' },
  'eye-beaten': { name: 'Not so suspicious', hint: 'Something is watching you.' },
  devourer: { name: 'Devoured', hint: 'The infection has a source.' },
  firestorm: { name: 'Firestorm', hint: 'Light up the whole sky.' },
  salvager: { name: 'Salvager', hint: 'Look closer at what sank.' },
  root: { name: 'Root access', hint: 'You knew the magic word.' },
};
export const SECRET_BADGE_IDS = Object.keys(SECRET_HINTS);
export const isSecretBadge = (id: string) => SECRET_BADGE_IDS.includes(id);

const SECRET_KEY = 'samoilov:secret-badges';
/** Secret badges this device has learned about (earned here or on your account). */
let secretKnown: Record<string, BadgeInfo> = (() => {
  try {
    return JSON.parse(localStorage.getItem(SECRET_KEY) ?? '{}');
  } catch {
    return {};
  }
})();
function learnSecrets(list: unknown) {
  if (!Array.isArray(list)) return;
  for (const b of list as BadgeInfo[]) if (b && isSecretBadge(b.id) && b.name) secretKnown[b.id] = { id: b.id, name: b.name, how: b.how, icon: b.icon };
  try {
    localStorage.setItem(SECRET_KEY, JSON.stringify(secretKnown));
  } catch {
    /* storage blocked */
  }
}

export const badgeInfo = (id: string): BadgeInfo | undefined => BADGES.find((b) => b.id === id) ?? secretKnown[id];

const toastBadge = (b: Pick<BadgeInfo, 'id' | 'name' | 'how' | 'icon'>) =>
  dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: `Badge unlocked: ${b.name}`, body: b.how, icon: b.icon, badge: b.id } }));
const secretFound = (id: string) => ({ title: `Secret badge found: ${SECRET_HINTS[id]?.name ?? '?'}`, body: 'Sign in to keep it.', icon: '?', badge: id });

/** Saves a badge to the account; for a secret one, the answer says what it was, so show that. */
async function upload(id: string, announce: boolean) {
  const r = await callSteam<{ ok: boolean; secret?: BadgeInfo }>('award-badge', { badge: id });
  if (r?.secret) {
    learnSecrets([r.secret]);
    if (announce) toastBadge(r.secret);
  }
}

const KEY = 'samoilov:badges';
/** Badges the browser hands out (the server works the others out itself). Same list as CLIENT_BADGES on the server. */
const CLIENT_SIDE = ['glitched', 'snack', 'theme-hopper', 'wiki-reader', 'explorer', 'night-owl', 'konami', 'sharpshooter', 'golden-berry', 'astral', 'realm', ...SECRET_BADGE_IDS];
/** Badges for finding a secret theme. Signed-in only: signed out nothing shows (and nothing is kept); once you
 *  sign in, any of these themes already unlocked on this device earns its badge. Badge id = theme id. */
const THEME_BADGES = ['astral', 'realm'];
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
  if (THEME_BADGES.includes(id) && !signedIn) return;
  const have = read(KEY);
  if (have.includes(id)) return;
  localStorage.setItem(KEY, JSON.stringify([...have, id]));
  if (isSecretBadge(id)) {
    // the name comes back from the server; signed out, it stays a mystery until you sign in
    if (signedIn) void upload(id, true).catch(() => (queue(id), dispatchEvent(new CustomEvent('samoilov:toast', { detail: secretFound(id) }))));
    else {
      queue(id);
      dispatchEvent(new CustomEvent('samoilov:toast', { detail: secretFound(id) }));
    }
    return;
  }
  const b = badgeInfo(id);
  if (b) toastBadge(b);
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
    for (const id of THEME_BADGES) if (isUnlocked(id)) earnBadge(id);
    const pending = read(PENDING);
    localStorage.setItem(PENDING, '[]');
    // secret badges found while signed out get their real name now
    for (const id of pending) void upload(id, isSecretBadge(id)).catch(() => queue(id));
    void callSteam<string[]>('my-badges').then((b) => {
      if (!Array.isArray(b)) return;
      syncUnlockFromBadges(b);
      // badges this device earned whose upload never landed (offline, an older server…): send them again
      for (const id of read(KEY)) if (!b.includes(id) && !pending.includes(id) && CLIENT_SIDE.includes(id)) void upload(id, false).catch(() => queue(id));
      // and the other way round: badges earned on another device count here too
      const local = read(KEY);
      const merged = [...new Set([...local, ...b.filter((id) => CLIENT_SIDE.includes(id))])];
      if (merged.length !== local.length) localStorage.setItem(KEY, JSON.stringify(merged));
    }, () => {});
    void callSteam<BadgeInfo[]>('my-secret-badges').then(learnSecrets, () => {});
  }, [session?.user.id]);
}
