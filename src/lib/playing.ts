import { useEffect, useState } from 'preact/hooks';
import { supabase } from './supabase';
import { useAuth } from './auth';
import { getGame } from '../platform/steamClient';

/** Games the user marked as "Playing". One shared list so the toggle, home strip and Playing tab stay in sync. */
export type GamePlatform = 'steam' | 'psn' | 'xbox' | 'igdb';
export interface PlayingGame {
  platform: GamePlatform;
  game_id: string;
  game_name: string;
  cover_url?: string;
  added_at: string;
  position?: number | null;
}
/** Identifies a game across platforms. Steam games use the appid; others the IGDB id. */
export interface GameKey {
  platform: GamePlatform;
  id: string;
  name: string;
  cover?: string;
}
/** Landing page for a game. */
export const gameHref = (platform: string, id: string) => (platform === 'steam' ? `/game/${id}` : `/g/${id}`);
/** Companion page (wiki, missed achievements, notes, patch notes): where Playing games and the save point go. */
export const companionHref = (platform: string, id: string) => `${gameHref(platform, id)}/play`;

// signed out, the list lives on this device (like notes) and moves to the account at sign-in
const LOCAL = 'samoilov:playing-local';
const readLocal = (): PlayingGame[] => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL) ?? '[]');
  } catch {
    return [];
  }
};
const writeLocal = (games: PlayingGame[]) => {
  try {
    localStorage.setItem(LOCAL, JSON.stringify(games));
  } catch {
    /* storage blocked: it lasts until the page closes */
  }
};

type State = { status: 'idle' | 'loading' | 'ok' | 'error'; games: PlayingGame[]; userId: string | null };
let state: State = { status: 'idle', games: [], userId: null };
const listeners = new Set<(s: State) => void>();
const emit = (s: Partial<State>) => {
  state = { ...state, ...s };
  listeners.forEach((l) => l(state));
};

async function load(userId: string) {
  if (!supabase) return;
  emit({ status: 'loading', userId });
  const { data, error } = await supabase
    .from('playing')
    .select('platform, game_id, game_name, cover_url, added_at, position')
    .order('position', { ascending: true, nullsFirst: true })
    .order('added_at', { ascending: false });
  if (state.userId !== userId) return; // signed out / switched meanwhile
  let games = (data ?? []) as PlayingGame[];
  // games marked while signed out join the account (and leave this device)
  const local = error ? [] : readLocal().filter((l) => !games.some((g) => g.platform === l.platform && g.game_id === l.game_id));
  if (local.length) {
    const { error: upErr } = await supabase.from('playing').insert(local.map((g) => ({ user_id: userId, platform: g.platform, game_id: g.game_id, game_name: g.game_name, cover_url: g.cover_url ?? '' })));
    if (!upErr || upErr.code === '23505') games = [...local, ...games];
  }
  if (!error && (!local.length || games.length > (data ?? []).length)) writeLocal([]);
  emit(error ? { status: 'error' } : { status: 'ok', games });
  if (!error) void repairNames(userId);
}

/** Entries saved without a name (e.g. before the game's name loaded): look it up and save it. */
async function repairNames(userId: string) {
  const missing = state.games.filter((g) => g.platform === 'steam' && !g.game_name.trim());
  if (!missing.length || !supabase) return;
  for (const g of missing) {
    try {
      const name = (await getGame(Number(g.game_id))).name;
      if (!name || state.userId !== userId) continue;
      emit({ games: state.games.map((x) => (x.platform === g.platform && x.game_id === g.game_id ? { ...x, game_name: name } : x)) });
      await supabase.from('playing').update({ game_name: name }).eq('platform', g.platform).eq('game_id', g.game_id);
    } catch {
      /* keep the id; try again next visit */
    }
  }
}

export async function setPlayingGame(userId: string | null, g: GameKey, on: boolean): Promise<boolean> {
  const same = (x: PlayingGame) => x.platform === g.platform && x.game_id === g.id;
  const before = state.games;
  // optimistic update
  emit({
    games: on
      ? [{ platform: g.platform, game_id: g.id, game_name: g.name, cover_url: g.cover ?? '', added_at: new Date().toISOString() }, ...before.filter((x) => !same(x))]
      : before.filter((x) => !same(x)),
  });
  if (!userId) return writeLocal(state.games), true;
  if (!supabase) return emit({ games: before }), false;
  const { error } = on
    ? await supabase.from('playing').insert({ user_id: userId, platform: g.platform, game_id: g.id, game_name: g.name, cover_url: g.cover ?? '' })
    : await supabase.from('playing').delete().eq('platform', g.platform).eq('game_id', g.id);
  if (error && !(on && error.code === '23505')) {
    emit({ games: before });
    return false;
  }
  return true;
}

/** Save the Playing list in this order (the user's own order from the edit sheet). */
export async function reorderPlaying(games: PlayingGame[]): Promise<boolean> {
  const before = state.games;
  const ordered = games.map((g, i) => ({ ...g, position: i }));
  emit({ games: ordered });
  if (!state.userId) return writeLocal(ordered), true;
  if (!supabase) return emit({ games: before }), false;
  const results = await Promise.all(
    ordered.map((g) => supabase!.from('playing').update({ position: g.position }).eq('platform', g.platform).eq('game_id', g.game_id)),
  );
  if (results.some((r) => r.error)) {
    emit({ games: before });
    return false;
  }
  return true;
}

/** Steam shortcut. */
export const setPlaying = (userId: string | null, appid: number, name: string, on: boolean) =>
  setPlayingGame(userId, { platform: 'steam', id: String(appid), name }, on);

/** Your Playing list (newest first): the account's, or this device's when signed out. */
export function usePlaying(): State & { isPlaying: (appid: number) => boolean; isPlayingGame: (platform: GamePlatform, id: string) => boolean } {
  const { session } = useAuth();
  const userId = session?.user.id ?? null;
  const [s, set] = useState(state);
  useEffect(() => {
    listeners.add(set);
    return () => void listeners.delete(set);
  }, []);
  useEffect(() => {
    if (!userId) emit({ status: 'ok', games: readLocal(), userId: null });
    else if (state.userId !== userId || state.status === 'idle' || state.status === 'error') void load(userId);
  }, [userId]);
  const isPlayingGame = (platform: GamePlatform, id: string) => s.games.some((g) => g.platform === platform && g.game_id === id);
  return { ...s, isPlaying: (appid: number) => isPlayingGame('steam', String(appid)), isPlayingGame };
}
