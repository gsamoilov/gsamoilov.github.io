/**
 * The Konami code (↑ ↑ ↓ ↓ ← → ← → B A) unlocks the secret Terminal theme, switches to it, and earns the
 * Cheat code badge. On phones: swipe up, up, down, down, left, right, left, right, then tap twice.
 */
import { isUnlocked, setTheme, unlockTheme } from './theme';

const CODE = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];
const KEYS: Record<string, string> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', b: 'b', B: 'b', a: 'a', A: 'a' };

/** Feeds one input; returns the new progress (exported for tests). */
export function step(progress: number, input: string): number {
  if (CODE[progress] === input) return progress + 1;
  // a wrong key: keep the longest run of the code that still ends here (so ↑↑↑↓↓… works)
  const seen = [...CODE.slice(0, progress), input];
  for (let n = Math.min(progress, CODE.length - 1); n > 0; n--) {
    if (seen.slice(-n).every((k, i) => k === CODE[i])) return n;
  }
  return 0;
}

function unlocked() {
  const first = unlockTheme('terminal');
  setTheme('terminal');
  dispatchEvent(new CustomEvent('samoilov:toast', {
    detail: first
      ? { title: 'Secret theme unlocked: Terminal', body: 'Find it in the Vault, at the top of the theme menu.', icon: '▮' }
      : { title: 'Terminal', body: 'You already know the code.', icon: '▮' },
  }));
  dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'konami' }));
}

export function listenForKonami() {
  let p = 0;
  const feed = (input: string) => {
    p = step(p, input);
    if (p === CODE.length) {
      p = 0;
      unlocked();
    }
  };
  addEventListener('keydown', (e) => {
    const el = e.target as HTMLElement | null;
    if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
    const k = KEYS[e.key];
    if (k) feed(k);
    else p = 0;
  });
  // phones: swipes for the arrows, then two taps for B and A
  let sx = 0, sy = 0, st = 0;
  addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
    st = performance.now();
  }, { passive: true });
  addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx, dy = t.clientY - sy;
    const far = Math.max(Math.abs(dx), Math.abs(dy));
    if (far < 12 && performance.now() - st < 300) {
      // a tap counts only once all eight swipes are in
      if (p >= 8) feed(p === 8 ? 'b' : 'a');
      return;
    }
    if (far < 40) return;
    feed(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up');
  }, { passive: true });
}

/** A Cheat code badge on your account (or earned here) means Terminal is unlocked on this device too. */
export function syncUnlockFromBadges(badges: string[]) {
  if (badges.includes('konami') && !isUnlocked('terminal')) unlockTheme('terminal');
  // and the secret-theme badges bring their themes along
  for (const id of ['astral', 'realm']) if (badges.includes(id) && !isUnlocked(id)) unlockTheme(id);
}
