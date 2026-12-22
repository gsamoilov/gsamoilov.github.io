// The foot of the sidebar: who's signed in, and a backup of everything saved here.
import { useRef, useState } from 'preact/hooks';
import { signInWithSteam, signOut, useAuth } from '../lib/auth';
import { isoDay } from '../lib/study';
import { useProfile } from './profile';
import { backup, forgetLocal, restore, useSync } from './store';
import { Icon } from './ui';

export function Account() {
  const { ready, session, profile } = useAuth();
  const sync = useSync();
  const [me] = useProfile();
  const [note, setNote] = useState('');
  const [bad, setBad] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const say = (text: string, wrong = false) => (setNote(text), setBad(wrong));

  const out = async () => {
    await signOut();
    forgetLocal();
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([backup()], { type: 'application/json' }));
    a.download = `study-backup-${isoDay()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const load = async (f?: File) => {
    if (!f || !confirm('Load this backup? It replaces what’s saved here now.')) return;
    restore(await f.text()) ? say('Backup loaded.') : say('That file isn’t a /study. backup.', true);
  };

  return (
    <div class="me">
      {!ready ? <span class="muted">…</span> : session ? (
        <>
          <span class="me-name">{me.name || profile?.persona_name || 'Signed in'}</span>
          <span class="muted small">{sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Couldn’t save to the cloud' : 'Saved to the cloud'}</span>
          <button class="link out" onClick={out}><Icon name="out" size={14} /> Sign out</button>
        </>
      ) : (
        <>
          <span class="muted small">Saved on this device only.</span>
          <button class="link" onClick={signInWithSteam}>Sign in with Steam to save everywhere</button>
        </>
      )}
      <span class="row" style="gap:4px 12px">
        <button class="link" onClick={download}>Export my data</button>
        <button class="link" onClick={() => file.current!.click()}>Import</button>
      </span>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => {
        load(e.currentTarget.files?.[0]);
        e.currentTarget.value = '';
      }} />
      {note && <span class={`small ${bad ? 'bad' : 'muted'}`} role="status">{note}</span>}
    </div>
  );
}
