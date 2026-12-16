import { useEffect, useRef, useState } from 'preact/hooks';

export type Async<T> = { status: 'idle' } | { status: 'loading' } | { status: 'ok'; data: T } | { status: 'error'; error: string };

/** After the tab has been in the background this long, pages quietly re-ask for their data on return. */
export const STALE_AFTER_MS = 2 * 60_000;

let wakes = 0;
const listeners = new Set<() => void>();
if (typeof document !== 'undefined') {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= STALE_AFTER_MS) {
      wakes++;
      listeners.forEach((l) => l());
    }
  });
}

/** Bumps when the user comes back to the tab after a while (phone next to the PC: you played, then looked again). */
function useWakes(): number {
  const [n, set] = useState(wakes);
  useEffect(() => {
    const l = () => set(wakes);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return n;
}

/**
 * Runs `f` whenever deps change; ignores results from stale runs. Pass `null` to stay idle.
 * Also re-runs when the user returns to the tab after a while; that refresh keeps showing the old data
 * until the new data arrives (and keeps it if the refresh fails). Requests cached in memo.ts and not yet
 * expired come straight back, so only live data actually refetches.
 */
export function useAsync<T>(f: (() => Promise<T>) | null, deps: unknown[]): Async<T> {
  return useAsyncCore(f, deps, false)[0];
}

/**
 * Like useAsync, but never blanks the screen once there is data: when deps change it keeps showing the old
 * data (with `refreshing` set) until the new data lands, and a failed refresh keeps the old data too.
 * Also returns `patch`, which edits the data in place, for changes made on this page that should show at once.
 */
export function useLiveAsync<T>(f: (() => Promise<T>) | null, deps: unknown[]): [Async<T> & { refreshing?: boolean }, (edit: (d: T) => T) => void] {
  const [s, set] = useAsyncCore(f, deps, true);
  const patch = (edit: (d: T) => T) => set((prev) => (prev.status === 'ok' ? { status: 'ok', data: edit(prev.data) } : prev));
  return [s, patch];
}

type Live<T> = Async<T> & { refreshing?: boolean };

function useAsyncCore<T>(f: (() => Promise<T>) | null, deps: unknown[], keep: boolean): [Live<T>, (u: (prev: Live<T>) => Live<T>) => void] {
  const [s, set] = useState<Live<T>>(f ? { status: 'loading' } : { status: 'idle' });
  const wake = useWakes();
  const seen = useRef({ wake, deps: [] as unknown[] });
  useEffect(() => {
    const woke = seen.current.wake !== wake && sameDeps(seen.current.deps, deps);
    seen.current = { wake, deps };
    if (!f) return set({ status: 'idle' });
    let live = true;
    if (keep && !woke) set((prev) => (prev.status === 'ok' ? { ...prev, refreshing: true } : { status: 'loading' }));
    else if (!woke) set({ status: 'loading' });
    f().then(
      (data) => live && set({ status: 'ok', data }),
      (e: unknown) =>
        live &&
        set((prev) => ((woke || keep) && prev.status === 'ok' ? { status: 'ok', data: prev.data } : { status: 'error', error: e instanceof Error ? e.message : String(e) })),
    );
    return () => {
      live = false;
    };
  }, [...deps, wake]);
  return [s, set];
}

const sameDeps = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => Object.is(x, b[i]));

export const formatPlaytime = (min: number) => {
  if (min < 60) return `${min}m`;
  const h = min / 60;
  return h < 10 ? `${h.toFixed(1)}h` : `${Math.round(h).toLocaleString()}h`;
};

export const formatCount = (n: number | null | undefined): string =>
  n === null || n === undefined || !Number.isFinite(n) ? '—' : n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n.toLocaleString();

export const timeAgo = (unixSeconds: number) => {
  const d = Date.now() / 1000 - unixSeconds;
  if (d < 3600) return `${Math.max(1, Math.round(d / 60))} min ago`;
  if (d < 86400) return `${Math.round(d / 3600)} h ago`;
  if (d < 86400 * 30) { const n = Math.round(d / 86400); return n === 1 ? 'yesterday' : `${n} days ago`; }
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Sets the browser tab title while this page is shown. */
export function useTitle(title: string) {
  useEffect(() => void (document.title = title ? `${title} · samoilov.org` : 'samoilov.org · your save point for every game'), [title]);
}
