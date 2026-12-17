import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { sendFeedback, type FeedbackKind } from '../platform/steamClient';
import { useAuth } from '../lib/auth';
import { IconBug, IconBulb, IconChat } from './Icons';

const OPEN = 'samoilov:feedback';
/** Opens the feedback sheet from anywhere (footer, profile, …). */
export const openFeedback = (kind: FeedbackKind = 'other') => dispatchEvent(new CustomEvent(OPEN, { detail: kind }));

const KINDS: { id: FeedbackKind; label: string; Icon: typeof IconBug; hint: string }[] = [
  { id: 'bug', label: 'Bug', Icon: IconBug, hint: 'What happened, and what did you expect?' },
  { id: 'idea', label: 'Idea', Icon: IconBulb, hint: 'What would make samoilov.org better for you?' },
  { id: 'other', label: 'Other', Icon: IconChat, hint: 'Anything on your mind.' },
];

/** Short device description for bug reports: screen size + browser, nothing identifying. */
function device() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return `${browser}${os ? ' on ' + os : ''} · ${innerWidth}×${innerHeight}`;
}

/** Mounted once in the app; listens for openFeedback(). */
export function FeedbackHost() {
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  useEffect(() => {
    const on = (e: Event) => setKind(((e as CustomEvent).detail as FeedbackKind) || 'other');
    addEventListener(OPEN, on);
    return () => removeEventListener(OPEN, on);
  }, []);
  if (!kind) return null;
  return createPortal(<FeedbackSheet initial={kind} onClose={() => setKind(null)} />, document.body);
}

function FeedbackSheet({ initial, onClose }: { initial: FeedbackKind; onClose: () => void }) {
  const { session } = useAuth();
  const [kind, setKind] = useState(initial);
  const [msg, setMsg] = useState('');
  const [contact, setContact] = useState('');
  const [state, setState] = useState<'edit' | 'sending' | 'sent'>('edit');
  const [err, setErr] = useState('');
  const box = useRef<HTMLTextAreaElement>(null);
  const openedAt = useRef(Date.now());
  const trap = useRef<HTMLInputElement>(null);
  const page = location.pathname + location.search;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    setTimeout(() => box.current?.focus(), 60);
    return () => {
      removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, []);

  const submit = async (e: Event) => {
    e.preventDefault();
    if (msg.trim().length < 3) return setErr('Write a few words first.');
    setState('sending');
    setErr('');
    try {
      await sendFeedback({ kind, message: msg, page, contact: session ? '' : contact, device: device(), website: trap.current?.value ?? '', elapsed: Date.now() - openedAt.current });
      setState('sent');
    } catch (x) {
      setErr((x as Error).message);
      setState('edit');
    }
  };

  return (
    <div class="picker-backdrop" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="picker feedback-sheet" role="dialog" aria-modal="true" aria-labelledby="fb-title">
      <form class="feedback-form" onSubmit={submit}>
        <div class="picker-head">
          <h2 id="fb-title" class="page-ic-line">
            <IconChat class="ic" /> {state === 'sent' ? 'Thank you!' : 'Send feedback'}
            {state !== 'sent' && (
              <span class="has-tip info-tip fb-info" tabIndex={0} aria-label="What gets sent">
                <i class="tip-i" aria-hidden="true">i</i>
                <span role="tooltip" class="tip">Also sends the page you're on ({page.length > 40 ? page.slice(0, 40) + '…' : page}), your browser and screen size, and your IP address{session ? ', and who you are' : ''}.</span>
              </span>
            )}
          </h2>
          <button type="button" class="picker-x" aria-label="Close" onClick={onClose}>✕</button>
        </div>
        {state === 'sent' ? (
          <>
            <p class="feedback-done">Got it. Every message is read by a real person.</p>
            <button type="button" class="btn btn-primary" onClick={onClose}>Close</button>
          </>
        ) : (
          <>
            <div class="seg" role="radiogroup" aria-label="Kind of feedback">
              {KINDS.map((k) => <button type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)}><k.Icon class="ic" /> {k.label}</button>)}
            </div>
            <textarea
              ref={box}
              class="notes feedback-input"
              maxLength={2000}
              placeholder={KINDS.find((k) => k.id === kind)!.hint}
              value={msg}
              onInput={(e) => setMsg((e.target as HTMLTextAreaElement).value)}
            />
            {!session && (
              <input
                class="text-input"
                maxLength={200}
                placeholder="How can we reply? (optional: email, Discord…)"
                value={contact}
                onInput={(e) => setContact((e.target as HTMLInputElement).value)}
              />
            )}
            {/* bot trap: people never see or fill this; form-filling scripts do */}
            <div class="fb-trap" aria-hidden="true">
              <label>Website <input ref={trap} name="website" tabIndex={-1} autoComplete="off" /></label>
            </div>
            {err && <p class="form-err">{err}</p>}
            <button class="btn btn-primary" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
          </>
        )}
      </form>
      </div>
    </div>
  );
}
