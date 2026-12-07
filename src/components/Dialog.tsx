import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';

/**
 * In-site confirm/alert boxes, instead of the browser's confirm()/alert(). Those can be switched off for good
 * ("Don't allow this site to show dialogs"), after which confirm() always answers "no" and buttons silently
 * stop working.
 */
interface Ask {
  text: string;
  ok: string;
  cancel: string | null;
  danger: boolean;
  done: (yes: boolean) => void;
}
let show: ((a: Ask | null) => void) | null = null;
const queue: Ask[] = [];

function open(a: Omit<Ask, 'done'>): Promise<boolean> {
  return new Promise((done) => {
    const ask = { ...a, done };
    if (!show) return done(a.cancel === null); // no host mounted: alerts pass, confirms say no
    queue.push(ask);
    if (queue.length === 1) show(ask);
  });
}

/** "Are you sure?" with OK/Cancel. Resolves true when confirmed. */
export const askConfirm = (text: string, o: { ok?: string; danger?: boolean } = {}) =>
  open({ text, ok: o.ok ?? 'OK', cancel: 'Cancel', danger: !!o.danger });

/** A message with just an OK button. */
export const showAlert = (text: string) => open({ text, ok: 'OK', cancel: null, danger: false }).then(() => undefined);

/** Mounted once in the app. */
export function DialogHost() {
  const [ask, setAsk] = useState<Ask | null>(null);
  const okBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    show = setAsk;
    return () => void (show = null);
  }, []);
  const answer = (yes: boolean) => {
    const a = queue.shift();
    a?.done(yes);
    setAsk(queue[0] ?? null);
  };
  useEffect(() => {
    if (!ask) return;
    okBtn.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') answer(ask.cancel === null);
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [ask]);
  if (!ask) return null;
  return createPortal(
    <div class="picker-backdrop dialog-backdrop" onClick={(e) => e.target === e.currentTarget && answer(ask.cancel === null)}>
      <div class="picker dialog" role={ask.cancel === null ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label={ask.text}>
        <p class="dialog-text">{ask.text}</p>
        <div class="dialog-actions">
          {ask.cancel !== null && <button class="btn btn-ghost" onClick={() => answer(false)}>{ask.cancel}</button>}
          <button ref={okBtn} class={`btn ${ask.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => answer(true)}>{ask.ok}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
