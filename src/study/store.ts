// Everything /study remembers, as named values. Saved in this browser, and in the cloud when signed in.
// Each value keeps the time it last changed, so two devices merge value by value (the newer one wins).
import { useEffect, useState } from 'preact/hooks';
import { supabase } from '../lib/supabase';

type Data = { kv: Record<string, unknown>; at: Record<string, number> };
const KEY = 'study:data';

function load(): Data {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? '');
    if (d && typeof d.kv === 'object' && typeof d.at === 'object') return d;
  } catch { /* nothing saved yet, or unreadable */ }
  return { kv: {}, at: {} };
}
let data = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function persist() {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { /* storage full or blocked: still works for this visit */ }
}

export function get<T>(key: string, initial: T): T {
  return key in data.kv ? (data.kv[key] as T) : initial;
}
export function set(key: string, value: unknown) {
  data = { kv: { ...data.kv, [key]: value }, at: { ...data.at, [key]: Date.now() } };
  persist();
  emit();
  queueUpload();
}

/** A saved value and its setter, like useState. */
export function useSaved<T>(key: string, initial: T): [T, (v: T | ((prev: T) => T)) => void] {
  const [, tick] = useState(0);
  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return [get(key, initial), (v) => set(key, typeof v === 'function' ? (v as (p: T) => T)(get(key, initial)) : v)];
}

// ---------- cloud ----------
export type SyncState = 'local' | 'saving' | 'saved' | 'error';
let sync: SyncState = 'local';
let userId: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const syncListeners = new Set<(s: SyncState) => void>();
const setSync = (s: SyncState) => ((sync = s), syncListeners.forEach((l) => l(s)));
export function useSync() {
  const [s, setS] = useState(sync);
  useEffect(() => {
    syncListeners.add(setS);
    return () => void syncListeners.delete(setS);
  }, []);
  return s;
}

function queueUpload() {
  if (!userId) return;
  setSync('saving');
  clearTimeout(timer);
  timer = setTimeout(upload, 1200);
}
async function upload() {
  if (!supabase || !userId) return;
  const { error } = await supabase.from('study_state').upsert({ user_id: userId, data, updated_at: new Date().toISOString() });
  setSync(error ? 'error' : 'saved');
}

export function merge(a: Data, b: Data): Data {
  const out: Data = { kv: { ...a.kv }, at: { ...a.at } };
  for (const k of Object.keys(b.kv)) {
    if ((b.at[k] ?? 0) > (out.at[k] ?? 0)) {
      out.kv[k] = b.kv[k];
      out.at[k] = b.at[k];
    }
  }
  return out;
}

/** Signed in: bring in what the cloud has, then keep it up to date. Signed out: stop. */
export async function startSync(uid: string | null) {
  if (uid === userId) return;
  userId = uid;
  if (!uid || !supabase) return setSync('local');
  setSync('saving');
  const { data: row, error } = await supabase.from('study_state').select('data').eq('user_id', uid).maybeSingle();
  if (error) return setSync('error');
  const cloud = row?.data as Data | undefined;
  if (cloud?.kv) {
    data = merge(data, cloud);
    persist();
    emit();
  }
  await upload();
}

/** Everything as a file to keep, and back again. */
export const backup = () => JSON.stringify({ app: '/study.', saved: new Date().toISOString(), kv: data.kv }, null, 1);
const kind = (v: unknown) => (Array.isArray(v) ? 'list' : typeof v);
/** Put a backup's values in place of the ones here; what it doesn't have stays. False if it isn't a backup. */
export function restore(text: string): boolean {
  let kv: Record<string, unknown>;
  try {
    const f = JSON.parse(text);
    if (f.app !== '/study.' || kind(f.kv) !== 'object' || !f.kv) return false;
    kv = f.kv;
  } catch {
    return false;
  }
  const keys = Object.keys(kv);
  if (keys.some((k) => kv[k] === null || (k in data.kv && kind(kv[k]) !== kind(data.kv[k])))) return false; // damaged
  data = { kv: { ...data.kv, ...kv }, at: { ...data.at, ...Object.fromEntries(keys.map((k) => [k, Date.now()])) } };
  persist();
  emit();
  queueUpload();
  return true;
}

/** Signing out on a shared computer: don't leave the work behind (the cloud copy stays). */
export function forgetLocal() {
  userId = null;
  clearTimeout(timer);
  data = { kv: { theme: data.kv.theme }, at: {} };
  persist();
  emit();
  setSync('local');
}

export const uid = () => Math.random().toString(36).slice(2, 10);
