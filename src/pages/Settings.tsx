import { useState } from 'preact/hooks';
import { useTitle } from '../lib/useAsync';
import { CurrencyPicker } from '../components/CurrencyPicker';
import { askConfirm } from '../components/Dialog';
import { signOut, useAuth } from '../lib/auth';
import { callSteam } from '../platform/steamClient';
import { IconGear } from '../components/Icons';

/** Every device setting the site keeps (themes live in the theme picker). Keys are the ones the features read. */
function Toggle({ k, title, help }: { k: string; title: string; help: string }) {
  const [on, setOn] = useState(() => localStorage.getItem(k) === '1');
  return (
    <label class="switch-row">
      <input type="checkbox" checked={on} onChange={(e) => { const v = (e.target as HTMLInputElement).checked; setOn(v); localStorage.setItem(k, v ? '1' : '0'); }} />
      <span class="switch" aria-hidden="true" />
      <span><b>{title}</b><span class="set-help">{help}</span></span>
    </label>
  );
}

export function Settings() {
  useTitle('Settings');
  const [annDone, setAnnDone] = useState(() => !localStorage.getItem('samoilov:announcement-closed'));
  return (
    <div class="wrap settings-page">
      <h1 class="page-title page-ic-line"><IconGear class="ic" /> Settings</h1>
      <section class="card set-card">
        <div class="set-row">
          <span><b>Currency</b><span class="set-help">Prices and deals show in this. Saved to your account when signed in.</span></span>
          <CurrencyPicker />
        </div>
        <Toggle k="samoilov:notes-pinned" title="Pin notes open" help="Keep the notes dock open on game companion pages." />
        <Toggle k="samoilov:wiki-wide" title="Wide wiki" help="Show wiki articles full width on companion pages." />
        <div class="set-row">
          <span><b>Site announcement</b><span class="set-help">{annDone ? 'Showing the current announcement.' : 'You closed the current announcement.'}</span></span>
          <button class="btn btn-ghost btn-sm" disabled={annDone} onClick={() => { localStorage.removeItem('samoilov:announcement-closed'); setAnnDone(true); }}>Show again</button>
        </div>
      </section>
      <DeleteAccount />
    </div>
  );
}

/** Deletes the account and all its data on the server, then signs out. */
function DeleteAccount() {
  const { session } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!session) return null;
  const go = async () => {
    if (!(await askConfirm('Delete your account and everything saved with it: notes, Playing list, shelves, badges, price watch and linked consoles? This can’t be undone.', { ok: 'Delete everything', danger: true }))) return;
    setBusy(true);
    setErr('');
    try {
      await callSteam('delete-account');
      await signOut();
      for (const k of ['samoilov:badges', 'samoilov:badges-pending', 'samoilov:secret-badges']) localStorage.removeItem(k);
      location.href = '/';
    } catch (x) {
      setErr((x as Error).message || 'Could not delete your account. Try again.');
      setBusy(false);
    }
  };
  return (
    <section class="card set-card">
      <div class="set-row">
        <span><b>Delete my account and data</b><span class="set-help">Removes everything we keep about you. Your Steam account isn’t touched. <a href="/privacy">What we keep</a></span></span>
        <button class="btn btn-ghost btn-sm btn-danger" disabled={busy} onClick={go}>{busy ? 'Deleting…' : 'Delete'}</button>
      </div>
      {err && <p class="form-err">{err}</p>}
    </section>
  );
}
