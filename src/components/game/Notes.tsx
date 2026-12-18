import { useEffect, useRef, useState } from 'preact/hooks';
import { supabase } from '../../lib/supabase';
import { checkItems, toggleItem, toggleLines } from '../../lib/checklist';
import { clock, sessionTime } from '../companion/SessionTimer';
import { IconChecklist, IconClock } from '../Icons';

/** Latest note text per game, so the preview strip updates while you type in the notes card. */
const latest = new Map<string, string>();
const watchers = new Set<() => void>();
export const noteKey = (platform: string, id: number | string, userId: string | null) => `${userId ?? 'local'}:${platform}:${id}`;
export function publishNote(key: string, text: string) {
  latest.set(key, text);
  watchers.forEach((f) => f());
}
export function useNoteText(key: string, load: () => Promise<string>): string | null {
  const [, bump] = useState(0);
  useEffect(() => {
    const f = () => bump((n) => n + 1);
    watchers.add(f);
    if (!latest.has(key)) load().then((t) => !latest.has(key) && publishNote(key, t)).catch(() => {});
    return () => void watchers.delete(f);
  }, [key]);
  return latest.has(key) ? latest.get(key)! : null;
}

/** Reads a note without opening the editor (signed in → Supabase, else this device). */
export async function loadNote(platform: string, id: number | string, userId: string | null): Promise<string> {
  if (!userId || !supabase) return localStorage.getItem(`notes:${platform}:${id}`) ?? '';
  const { data } = await supabase.from('notes').select('body').eq('platform', platform).eq('game_id', String(id)).maybeSingle();
  return data?.body ?? '';
}

type Status = 'loading' | 'idle' | 'saving' | 'saved' | 'error' | 'local';

/**
 * "Where I left off": private per-game notes. Signed in -> saved to Supabase (RLS: only you can read them),
 * signed out -> kept on this device only.
 */
export function Notes({ appid, userId, platform = 'steam' }: { appid: number | string; userId: string | null; platform?: 'steam' | 'igdb' }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const localKey = `notes:${platform}:${appid}`;
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let live = true;
    setStatus('loading');
    if (!userId || !supabase) {
      const t = localStorage.getItem(localKey) ?? '';
      setText(t);
      publishNote(noteKey(platform, appid, userId), t);
      setStatus('local');
      return;
    }
    supabase
      .from('notes')
      .select('body, updated_at')
      .eq('platform', platform)
      .eq('game_id', String(appid))
      .maybeSingle()
      .then(({ data, error }) => {
        if (!live) return;
        if (error) return setStatus('error');
        setText(data?.body ?? '');
        publishNote(noteKey(platform, appid, userId), data?.body ?? '');
        setSavedAt(data ? new Date(data.updated_at) : null);
        setStatus('idle');
      });
    return () => {
      live = false;
    };
  }, [appid, userId, platform]);

  const save = async () => {
    const body = pending.current;
    if (body === null) return;
    pending.current = null;
    if (!userId || !supabase) {
      localStorage.setItem(localKey, body);
      return;
    }
    setStatus('saving');
    const { error } = await supabase
      .from('notes')
      .upsert({ user_id: userId, platform, game_id: String(appid), body, updated_at: new Date().toISOString() });
    if (error) {
      pending.current = pending.current ?? body; // keep it for the next attempt
      setStatus('error');
    } else {
      setSavedAt(new Date());
      setStatus(pending.current === null ? 'saved' : 'saving');
    }
  };

  const onInput = (v: string) => {
    setText(v);
    publishNote(noteKey(platform, appid, userId), v);
    pending.current = v;
    if (userId) setStatus('saving');
    clearTimeout(timer.current);
    timer.current = window.setTimeout(save, 700);
  };

  // flush when leaving the page or switching apps (phone)
  useEffect(() => {
    const flush = () => {
      if (pending.current !== null) {
        clearTimeout(timer.current);
        void save();
      }
    };
    const onVis = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      flush();
    };
  }, [appid, userId, platform]);

  const label =
    status === 'loading' ? 'Loading…'
    : status === 'saving' ? 'Saving…'
    : status === 'error' ? "Couldn't save. Will retry when you type"
    : status === 'local' ? 'Saved on this device. Sign in to sync'
    : savedAt ? `Saved ${savedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Private. Only you can see these';

  // tool edits go through onInput like typing, so they save the same way
  const edit = (next: string, caret?: number) => {
    onInput(next);
    if (caret === undefined) return;
    requestAnimationFrame(() => area.current && (area.current.focus(), area.current.setSelectionRange(caret, caret)));
  };
  const checklist = () => {
    const el = area.current;
    const from = el?.selectionStart ?? text.length, to = el?.selectionEnd ?? text.length;
    const next = toggleLines(text, from, to);
    // the caret stays at the end of the line it was on
    const line = text.slice(0, to).split('\n').length - 1;
    edit(next, next.split('\n').slice(0, line + 1).join('\n').length);
  };
  const logSession = () => {
    const ms = sessionTime(appid);
    const day = new Date().toLocaleDateString([], { day: 'numeric', month: 'short' });
    const line = `${day} · played ${clock(ms ?? 0)}`;
    const next = text.trimEnd() ? `${text.trimEnd()}\n${line}\n` : `${line}\n`;
    edit(next, next.length);
  };
  const items = checkItems(text);
  const done = items.filter((i) => i.done).length;
  const busy = status === 'loading';

  return (
    <div class="notes-wrap">
      <div class="notes-tools" role="toolbar" aria-label="Note tools">
        <button type="button" class="btn btn-ghost btn-sm" disabled={busy} onClick={checklist}><IconChecklist class="ic" /> Checklist</button>
        {sessionTime(appid) !== null && (
          <button type="button" class="btn btn-ghost btn-sm" disabled={busy} onClick={logSession}><IconClock class="ic" /> Log session</button>
        )}
      </div>
      <textarea
        ref={area}
        class="notes"
        value={text}
        disabled={busy}
        placeholder="Where did you leave off? Next quest, where you stashed stuff, what to try next…"
        onInput={(e) => onInput((e.target as HTMLTextAreaElement).value)}
        onBlur={() => {
          clearTimeout(timer.current);
          void save();
        }}
        maxLength={20000}
        aria-label="Where I left off notes"
      />
      {items.length > 0 && (
        <div class="notes-checks">
          <p class="notes-checks-head">
            <b>{done}/{items.length}</b> done
            <span class="notes-checks-bar" aria-hidden="true"><span style={{ width: `${(done / items.length) * 100}%` }} /></span>
          </p>
          <ul>
            {items.map((it) => (
              <li>
                <label class={it.done ? 'is-done' : ''}>
                  <input type="checkbox" checked={it.done} onChange={() => edit(toggleItem(text, it.line))} />
                  <span>{it.text || '…'}</span>
                </label>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p class={`notes-status ${status}`} aria-live="polite">{label}</p>
    </div>
  );
}
