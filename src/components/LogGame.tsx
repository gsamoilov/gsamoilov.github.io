import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { supabase } from '../lib/supabase';
import { reloadProfile, useAuth } from '../lib/auth';
import { forgetProfileStats, saveProfile, type FavoriteGame, type SelfStats } from '../platform/steamClient';
import { IconPencil, IconWarn } from './Icons';

/** A game to log by hand: a Steam app or an IGDB game (Nintendo, or played somewhere we can't read). */
export type LogTarget = FavoriteGame;

export const DEVICES: [string, string][] = [['switch', 'Nintendo Switch'], ['pc', 'PC'], ['playstation', 'PlayStation'], ['xbox', 'Xbox'], ['mobile', 'Phone / tablet'], ['other', 'Something else']];
const deviceName = (d: string | null) => DEVICES.find(([k]) => k === d)?.[1] ?? null;

/** Achievement progress typed in, as "12/40" or "30%"; null when none. */
export const selfProgress = (s: SelfStats) => (s.got !== null && s.total ? `${s.got}/${s.total}` : s.pct !== null ? `${Math.round(s.pct)}%` : null);

/**
 * The small ⚠ next to numbers someone typed in themselves. Its popup (hover, or tap) says so, lists the rest of what
 * they logged (progress, beaten, where), and on your own cards has the Edit button.
 */
export function SelfMark({ s, mine, onEdit }: { s?: SelfStats; mine?: boolean; onEdit?: () => void }) {
  const bits = s ? [selfProgress(s) && `${selfProgress(s)} achievements`, s.beaten ? 'Beaten' : null, deviceName(s.device) && `on ${deviceName(s.device)}`].filter(Boolean) : [];
  return (
    <span class="has-tip self-mark" tabIndex={0} aria-label="Added by hand, unverified">
      <IconWarn class="ic" />
      <span role="tooltip" class="tip">
        {bits.length > 0 && <b class="self-bits">{bits.join(' · ')}</b>}
        {mine ? 'You' : 'The player'} typed {s ? 'this' : 'these'} in by hand. It doesn't come from Steam, PlayStation or Xbox, so nobody has checked it.
        {onEdit && <button type="button" class="btn btn-ghost btn-sm btn-icon self-edit" onClick={onEdit} aria-label="Edit these stats" title="Edit"><IconPencil class="ic" /></button>}
      </span>
    </span>
  );
}

const num = (v: string) => (v.trim() === '' ? null : Number(v));

/**
 * "I have played this": hours, achievements (a % or got/total), where, beaten, and favourite. Saved to your
 * "Games played" (game_shelf, list 'played'); the numbers count in your profile totals, marked as unverified.
 */
export function LogGameSheet({ game, initial, onClose, onSaved }: { game: LogTarget; initial?: SelfStats | null; onClose: () => void; onSaved?: () => void }) {
  const { session, profile } = useAuth();
  const userId = session?.user.id;
  const favs = profile?.favorite_games ?? [];
  const wasFav = favs.some((f) => f.platform === game.platform && f.id === game.id);
  const [hours, setHours] = useState(initial?.minutes ? String(Math.round((initial.minutes / 60) * 10) / 10) : '');
  const [mode, setMode] = useState<'pct' | 'frac'>(initial?.got !== null && initial?.got !== undefined ? 'frac' : 'pct');
  const [pct, setPct] = useState(initial?.pct !== null && initial?.pct !== undefined ? String(initial.pct) : '');
  const [got, setGot] = useState(initial?.got != null ? String(initial.got) : '');
  const [total, setTotal] = useState(initial?.total != null ? String(initial.total) : '');
  const [device, setDevice] = useState(initial?.device ?? '');
  const [beaten, setBeaten] = useState(!!initial?.beaten);
  const [fav, setFav] = useState(wasFav);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, []);

  const h = num(hours), p = num(pct), g = num(got), t = num(total);
  const problem =
    h !== null && !(h >= 0 && h <= 10000) ? 'Hours should be between 0 and 10,000.'
    : mode === 'pct' && p !== null && !(p >= 0 && p <= 100) ? 'The percentage should be between 0 and 100.'
    : mode === 'frac' && (g === null) !== (t === null) ? 'Fill in both numbers, like 12 of 40.'
    : mode === 'frac' && g !== null && t !== null && !(Number.isInteger(g) && Number.isInteger(t) && t >= 1 && g >= 0 && g <= t && t <= 10000) ? 'Achievements should be whole numbers, the first no bigger than the second.'
    : null;

  const save = async () => {
    if (!supabase || !userId || problem) return;
    setBusy(true);
    setErr(null);
    const { error } = await supabase.from('game_shelf').upsert({
      user_id: userId, list: 'played', platform: game.platform, game_id: game.id, name: game.name.slice(0, 200), cover: game.platform === 'steam' ? '' : game.cover,
      minutes: h === null ? null : Math.round(h * 60),
      ach_pct: mode === 'pct' ? p : null,
      ach_got: mode === 'frac' ? g : null,
      ach_total: mode === 'frac' ? t : null,
      device: device || null,
      beaten,
    }, { onConflict: 'user_id,list,platform,game_id' });
    if (!error && fav !== wasFav) {
      const next = fav ? [...favs, game].slice(0, 6) : favs.filter((f) => !(f.platform === game.platform && f.id === game.id));
      await saveProfile({ favorites: next }).then(() => reloadProfile(), () => setErr('Saved, but couldn’t update your favorites.'));
    }
    setBusy(false);
    if (error) return setErr('Couldn’t save that. Try again.');
    forgetProfileStats(userId);
    onSaved?.();
    onClose();
  };

  return createPortal(
    <div class="picker-backdrop dialog-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker dialog log-game" role="dialog" aria-modal="true" aria-label={`I have played ${game.name}`}>
      <form class="log-form" onSubmit={(e) => (e.preventDefault(), save())}>
        <div class="picker-head">
          <h2>{game.name}</h2>
          <button type="button" class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        <p class="muted small">For games we can't see: Nintendo, or anywhere that isn't a linked Steam, PlayStation or Xbox account. Everything is optional.</p>

        <label class="log-row">
          <span>Hours played</span>
          <input class="text-input" type="number" inputMode="decimal" min={0} max={10000} step="any" placeholder="e.g. 42" value={hours} onInput={(e) => setHours((e.target as HTMLInputElement).value)} />
        </label>

        <div class="log-row">
          <span>Achievements</span>
          <div class="log-ach">
            <div class="seg" role="radiogroup" aria-label="Enter achievements as">
              <button type="button" role="radio" aria-checked={mode === 'pct'} onClick={() => setMode('pct')}>%</button>
              <button type="button" role="radio" aria-checked={mode === 'frac'} onClick={() => setMode('frac')}>x / y</button>
            </div>
            {mode === 'pct' ? (
              <input class="text-input" type="number" inputMode="decimal" min={0} max={100} step="any" placeholder="e.g. 65" aria-label="Percent complete" value={pct} onInput={(e) => setPct((e.target as HTMLInputElement).value)} />
            ) : (
              <span class="log-frac">
                <input class="text-input" type="number" inputMode="numeric" min={0} placeholder="12" aria-label="Achievements earned" value={got} onInput={(e) => setGot((e.target as HTMLInputElement).value)} />
                <span aria-hidden="true">/</span>
                <input class="text-input" type="number" inputMode="numeric" min={1} placeholder="40" aria-label="Achievements in the game" value={total} onInput={(e) => setTotal((e.target as HTMLInputElement).value)} />
              </span>
            )}
          </div>
        </div>

        <label class="log-row">
          <span>Played on</span>
          <select class="text-input" value={device} onChange={(e) => setDevice((e.target as HTMLSelectElement).value)}>
            <option value="">Not saying</option>
            {DEVICES.map(([k, n]) => <option value={k}>{n}</option>)}
          </select>
        </label>

        <label class="log-check"><input type="checkbox" checked={beaten} onChange={(e) => setBeaten((e.target as HTMLInputElement).checked)} /> I've beaten it (finished the main story)</label>
        <label class="log-check">
          <input type="checkbox" checked={fav} disabled={!fav && favs.length >= 6} onChange={(e) => setFav((e.target as HTMLInputElement).checked)} /> Show it in my favorite games
          {!fav && favs.length >= 6 && <span class="muted small"> (you have 6 already)</span>}
        </label>

        <p class="log-note"><IconWarn class="ic" /> These count towards your total hours, completion and perfect games, with a mark saying you typed them in.</p>
        {(problem || err) && <p class="form-err">{problem || err}</p>}
        <div class="dialog-actions">
          <button type="button" class="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button class="btn btn-primary" disabled={busy || !!problem}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
      </div>
    </div>,
    document.body,
  );
}
