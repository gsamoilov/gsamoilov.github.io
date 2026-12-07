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
