import { lastSeen } from './memo';
import { useEffect, useState } from 'preact/hooks';
import { debugGuest } from './debug';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { EMAIL_SIGNIN, SUPABASE_ANON_KEY, SUPABASE_URL } from '../config';
import { isSteamEmail } from '../../supabase/functions/_shared/steamUser';
import { markSeen } from '../platform/steamClient';
import { buildSteamLoginUrl } from '../../supabase/functions/_shared/openid';

export interface Profile {
  id: string;
  steamid: string;
  persona_name: string;
  avatar_url: string;
  profile_url: string;
  public_profile: boolean;
  /** samoilov.org/u/<steamid> is visible to others (default on) */
  public_page?: boolean;
  /** theme that page shows in */
  page_theme?: string;
  /** ISO code for showing prices, e.g. EUR */
  currency?: string;
  /** 'mod' / 'owner' can moderate public pages (set by the server only) */
  role?: 'user' | 'mod' | 'owner';
  /** custom link: samoilov.org/u/<handle> */
  handle?: string | null;
  bio?: string;
  bio_title?: string | null;
  emojis?: { n: string; d: string }[] | null;
  favorite_games?: { platform: 'steam' | 'igdb'; id: string; name: string; cover: string }[];
  showcase_mode?: 'rarest' | 'showcase';
  showcase?: { appid: number; game: string; apiname: string; name: string; icon: string; percent: number | null }[];
  /** public page showcases in order (null: the default; see lib/profileLayout.ts) */
  layout?: string[] | null;
}

/** Re-read my profile row (after saving through the Edge Function). */
export async function reloadProfile() {
  const uid = state.session?.user.id;
  if (!supabase || !uid) return;
  const { data } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
  if (data) emit({ profile: data as Profile });
}

/** Change your own page/currency settings (RLS + column grants allow only these three columns). */
export async function updateMySettings(patch: Partial<Pick<Profile, 'public_page' | 'page_theme' | 'currency'>>): Promise<boolean> {
  const uid = state.session?.user.id;
  if (!supabase || !uid || !state.profile) return false;
  const prev = state.profile;
  emit({ profile: { ...prev, ...patch } }); // optimistic
  const { error } = await supabase.from('profiles').update(patch).eq('id', uid);
  if (error) {
    emit({ profile: prev });
    return false;
  }
  return true;
}

export interface AuthState {
  ready: boolean;
  session: Session | null;
  profile: Profile | null;
}

const RETURN_KEY = 'samoilov:return-to';
export const STEAM_RETURN_PATH = '/auth/steam';

/** Send the browser to Steam. Steam sends it back to /auth/steam with a signed response. */
export function signInWithSteam() {
  sessionStorage.setItem(RETURN_KEY, location.pathname + location.search);
  const origin = location.origin;
  location.assign(buildSteamLoginUrl(origin + STEAM_RETURN_PATH, origin));
}

export function takeReturnPath(): string {
  const p = sessionStorage.getItem(RETURN_KEY);
  sessionStorage.removeItem(RETURN_KEY);
  return p && p.startsWith('/') && !p.startsWith('//') && !p.startsWith(STEAM_RETURN_PATH) ? p : '/';
}

/** Send Steam's response to our Edge Function, which verifies it and returns a session. */
// A Steam response can be verified exactly once, so never send the same one twice
// (e.g. if the page re-renders or the effect runs again).
const inflight = new Map<string, Promise<void>>();
export function completeSteamSignIn(query: string): Promise<void> {
  let p = inflight.get(query);
  if (!p) {
    p = doCompleteSteamSignIn(query);
    inflight.set(query, p);
  }
  return p;
}

async function doCompleteSteamSignIn(query: string): Promise<void> {
  if (!supabase) throw new Error('Sign-in is not configured yet.');
  const { data, error } = await supabase.functions.invoke('steam-auth', { body: { query } });
  if (error) {
    let msg = 'Steam sign-in failed.';
    try {
      msg = (await error.context.json()).error ?? msg;
    } catch {
      /* keep generic message */
    }
    throw new Error(msg);
  }
  const { error: setErr } = await supabase.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  });
  if (setErr) throw setErr;
  invalidateProfile();
}

// ---- /study: Google and email ----
const onStudy = () => location.pathname.startsWith('/study');
export type Providers = { google: boolean; email: boolean };
/** What Supabase has switched on, so a button only shows once it works. */
export async function signInOptions(): Promise<Providers> {
  const none = { google: false, email: false };
  if (!supabase) return none;
  try {
    const s = await (await fetch(`${SUPABASE_URL}/auth/v1/settings`, { headers: { apikey: SUPABASE_ANON_KEY } })).json();
    return s.disable_signup ? none : { google: s.external?.google === true, email: EMAIL_SIGNIN && s.external?.email === true };
  } catch {
    return none;
  }
}
const studyUrl = () => `${location.origin}/study`;
export async function signInWithGoogle() {
  const { error } = (await supabase?.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: studyUrl() } })) ?? {};
  if (error) throw error;
}
export async function sendSignInLink(email: string) {
  const { error } = (await supabase?.auth.signInWithOtp({ email, options: { emailRedirectTo: studyUrl() } })) ?? {};
  if (error) throw error;
}
/** Back from Google or an emailed link: swap the code in the address for a session. Returns what went wrong, if anything. */
export async function finishSignIn(): Promise<string | null> {
  const query = new URLSearchParams(location.search), hash = new URLSearchParams(location.hash.slice(1));
  const code = query.get('code'), failed = query.has('error') || hash.has('error');
  if (!supabase || (!code && !failed)) return null;
  history.replaceState(null, '', location.pathname + (hash.has('error') ? '' : location.hash));
  const error = failed || (await supabase.auth.exchangeCodeForSession(code!)).error;
  return error ? 'That didn’t sign you in. Try again, and open an emailed link in the same browser.' : null;
}

export async function signOut() {
  lastSeen.clear(); // a shared computer shouldn't keep showing your games
  await supabase?.auth.signOut();
}

// ---- shared auth state (one subscription for the whole app) ----
let state: AuthState = { ready: !supabase, session: null, profile: null };
const listeners = new Set<(s: AuthState) => void>();
const emit = (next: Partial<AuthState>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l(state));
};

let profileFor: string | null = null;
async function loadProfile(session: Session | null) {
  // the rest of the site is about your Steam games: someone signed in to /study with Google or email is a guest there
  if (session && !isSteamEmail(session.user.email) && !onStudy()) session = null;
  if (!session || !supabase) {
    profileFor = null;
    return emit({ ready: true, session: null, profile: null });
  }
  if (profileFor === session.user.id && state.profile) return emit({ ready: true, session });
  profileFor = session.user.id;
  const { data } = await supabase.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  emit({ ready: true, session, profile: (data as Profile) ?? null });
  // activity stats for the staff panel (the server writes at most every 10 minutes)
  if (data) markSeen().catch(() => {});
}
function invalidateProfile() {
  profileFor = null;
}

if (supabase) {
  supabase.auth.onAuthStateChange((_event, session) => {
    // run outside the auth callback (supabase-js recommends not awaiting inside it)
    setTimeout(() => loadProfile(session), 0);
  });
}

const GUEST_VIEW: AuthState = { ready: true, session: null, profile: null };

export function useAuth(): AuthState {
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set);
    set(state);
    return () => void listeners.delete(set);
  }, []);
  // ?debug: the page as a visitor sees it; the real session stays (switch it back in the debug panel)
  return debugGuest() ? GUEST_VIEW : s;
}
