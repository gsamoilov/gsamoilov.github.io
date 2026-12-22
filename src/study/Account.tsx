// The foot of the sidebar: who's signed in, ways to sign in, and a backup of everything saved here.
import { useEffect, useRef, useState } from 'preact/hooks';
import { finishSignIn, sendSignInLink, signInOptions, signInWithGoogle, signInWithSteam, signOut, useAuth, type Providers } from '../lib/auth';
import { isSteamEmail } from '../../supabase/functions/_shared/steamUser';
import { callSteam } from '../platform/steamClient';
import { isoDay } from '../lib/study';
import { useProfile } from './profile';
import { backup, forgetLocal, restore, useSync } from './store';
import { Icon, IconBtn } from './ui';

export function Account() {
  const { ready, session, profile } = useAuth();
  const sync = useSync();
  const [me] = useProfile();
  const [ways, setWays] = useState<Providers>({ google: false, email: false });
  const [email, setEmail] = useState<string | null>(null); // null: the email form is closed
  const [note, setNote] = useState('');
  const [bad, setBad] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const say = (text: string, wrong = false) => (setNote(text), setBad(wrong));
  useEffect(() => void finishSignIn().then((err) => err && say(err, true)), []);
  useEffect(() => {
    if (ready && !session) signInOptions().then(setWays);
  }, [ready, session?.user.id]);

  const attempt = (f: () => Promise<void>, wrong: string) => () => f().catch(() => say(wrong, true));
  const out = async () => {
    await signOut();
    forgetLocal();
  };
  const remove = async () => {
    if (!confirm('Delete your account and everything saved in it? Download a backup first if you want to keep your work.')) return;
    await callSteam('delete-account');
    await out();
    say('Your account is deleted.');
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
          <span class="me-name">{me.name || profile?.persona_name || session.user.user_metadata?.full_name || session.user.email}</span>
          <span class="muted small">{sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Couldn’t save to the cloud' : 'Saved to the cloud'}</span>
          <button class="link out" onClick={out}><Icon name="out" size={14} /> Sign out</button>
          {/* a Steam account also holds the games side of the site, and is deleted in its settings */}
          {!isSteamEmail(session.user.email) && <button class="link" onClick={attempt(remove, 'Couldn’t delete your account. Try again.')}>Delete account</button>}
        </>
      ) : (
        <>
          <span class="muted small">Saved on this device only.{(ways.google || ways.email) && ' Sign in to save everywhere:'}</span>
          {ways.google || ways.email ? (
            <>
              <span class="row" style="gap:4px 12px">
                {ways.google && <button class="link" onClick={attempt(signInWithGoogle, 'Couldn’t reach Google. Try again.')}>Google</button>}
                {ways.email && <button class="link" aria-expanded={email !== null} onClick={() => setEmail(email === null ? '' : null)}>Email</button>}
                <button class="link" onClick={signInWithSteam}>Steam</button>
              </span>
              {email !== null && (
                <form class="row nowrap" style="gap:6px" onSubmit={(e) => {
                  e.preventDefault();
                  attempt(async () => (await sendSignInLink(email.trim()), setEmail(null), say('Check your email, and open the link in this browser.')), 'Couldn’t send the link. Wait a minute, then try again.')();
                }}>
                  <input type="email" required value={email} placeholder="you@school.org" aria-label="Your email" autocomplete="email" onInput={(e) => setEmail(e.currentTarget.value)} />
                  <IconBtn icon="next" label="Send me a sign-in link" primary />
                </form>
              )}
              <span class="muted small">Only your name, email and what you save here are kept.</span>
            </>
          ) : <button class="link" onClick={signInWithSteam}>Sign in with Steam to save everywhere</button>}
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
