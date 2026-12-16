/**
 * Sunlit Realm, the second secret theme: unlocked by visiting samoilov.org/go while signed in with Steam.
 * /go is its own little site (no pop-ups there), so the "unlocked" message waits until you're back on the
 * main site, in this tab or the next time you open it.
 */
import { unlockTheme } from './theme';

const PENDING = 'samoilov:realm-toast';

/** Call on /go once signed in. */
export function unlockRealm() {
  dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'realm' }));
  if (!unlockTheme('realm')) return;
  try { localStorage.setItem(PENDING, '1'); } catch { /* blocked: no message, still unlocked */ }
}

/** Show the message if one is waiting (not while on /go). */
export function flushRealmToast(delay = 600) {
  try {
    if (localStorage.getItem(PENDING) !== '1' || location.pathname.startsWith('/go')) return;
    localStorage.removeItem(PENDING);
  } catch {
    return;
  }
  setTimeout(() => dispatchEvent(new CustomEvent('samoilov:toast', {
    detail: { title: 'Secret theme unlocked: Sunlit Realm', body: 'Found by visiting /go. It stays in your theme menu from now on.', icon: '☀' },
  })), delay);
}
