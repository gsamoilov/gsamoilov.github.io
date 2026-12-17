/**
 * In-memory request cache with an expiry per entry, so switching pages doesn't refetch,
 * but data does come back fresh within a long session (e.g. new achievements, friends going online).
 * Failed requests are dropped at once so the next call retries.
 */
export const MIN = 60_000;

export function createMemo(now: () => number = Date.now) {
  const store = new Map<string, { p: Promise<unknown>; at: number; ttl: number }>();
  return {
    once<T>(key: string, ttl: number, f: () => Promise<T>): Promise<T> {
      const hit = store.get(key);
      if (hit && now() - hit.at < hit.ttl) return hit.p as Promise<T>;
      const p = f();
      const entry = { p, at: now(), ttl };
      store.set(key, entry);
      p.catch(() => store.get(key) === entry && store.delete(key));
      return p;
    },
    drop(key: string) {
      store.delete(key);
    },
  };
}

/**
 * The last copy of slow data this device saw (your games, friends here, stats), in localStorage: it shows at once on
 * the next visit while a fresh copy loads in the background. Cleared on sign-out.
 */
const LAST = 'samoilov:last:';
export const lastSeen = {
  get<T>(key: string): T | null {
    try { return JSON.parse(localStorage.getItem(LAST + key) ?? 'null'); } catch { return null; }
  },
  set(key: string, v: unknown) {
    try { localStorage.setItem(LAST + key, JSON.stringify(v)); } catch { /* full or blocked: just no head start */ }
  },
  clear() {
    try { Object.keys(localStorage).filter((k) => k.startsWith(LAST) || k.startsWith('samoilov:stats:')).forEach((k) => localStorage.removeItem(k)); } catch { /* blocked */ }
  },
};
/** setState helper: keep the old object when the fresh copy is the same, so nothing re-renders or jumps */
export const ifChanged = <T,>(next: T) => (prev: T | null) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next);
