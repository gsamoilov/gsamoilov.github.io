import { useState } from 'preact/hooks';
import { useTitle } from '../lib/useAsync';
import { CurrencyPicker } from '../components/CurrencyPicker';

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
      <h1 class="page-title">Settings</h1>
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
    </div>
  );
}
