// /study: the shell. A sidebar (a top bar on phones) with the tools, the theme picker and your account.
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { signInWithSteam, signOut, useAuth } from '../lib/auth';
import { forgetLocal, startSync, useSaved, useSync } from './store';
import { migrateOldGrades } from './profile';
import { Icon, Logo, paintFavicon, Toasts, Wordmark } from './ui';
import { Home } from './tools/Home';
import { Cite } from './tools/Cite';
import { Words } from './tools/Words';
import { Checker } from './tools/Checker';
import { Cards } from './tools/Cards';
import { Planner } from './tools/Planner';
import { Grades } from './tools/Grades';
import { Calc } from './tools/Calc';
import { Focus } from './tools/Focus';

const TOOLS: { group: string; items: { id: string; label: string; C: ComponentType<any> }[] }[] = [
  { group: '', items: [{ id: 'home', label: 'Home', C: Home }] },
  { group: 'Write', items: [{ id: 'cite', label: 'Citations', C: Cite }, { id: 'words', label: 'Word count', C: Words }, { id: 'check', label: 'Checker', C: Checker }] },
  { group: 'Learn', items: [{ id: 'cards', label: 'Flashcards', C: Cards }, { id: 'plan', label: 'Planner', C: Planner }] },
  { group: 'Tools', items: [{ id: 'grades', label: 'Grades', C: Grades }, { id: 'calc', label: 'Calculator', C: Calc }, { id: 'focus', label: 'Focus', C: Focus }] },
];
const ALL = TOOLS.flatMap((g) => g.items);

export const THEMES = [
  ['paper', 'Paper'], ['sky', 'Sky'], ['blush', 'Blush'], ['sand', 'Sand'],
  ['ink', 'Ink'], ['night', 'Night'], ['plum', 'Plum'], ['moss', 'Moss'],
] as const;

const toolFromHash = () => (ALL.some((t) => t.id === location.hash.slice(1)) ? location.hash.slice(1) : 'home');

export function App() {
  const [tool, setTool] = useState(toolFromHash);
  const [menu, setMenu] = useState(false);
  const [theme, setTheme] = useSaved('theme', 'paper');
  const { ready, session, profile } = useAuth();
  const sync = useSync();

  useEffect(() => {
    const on = () => (setTool(toolFromHash()), setMenu(false), scrollTo(0, 0));
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    paintFavicon();
  }, [theme]);
  useEffect(() => {
    // the grade tools' old subject lists move to the shared subjects once the cloud copy (if any) is in
    if (ready) startSync(session?.user.id ?? null).then(migrateOldGrades);
  }, [ready, session?.user.id]);
  const current = ALL.find((t) => t.id === tool)!;
  useEffect(() => void (tool !== 'focus' && (document.title = `${current.label} · /study.`)), [tool]);

  const out = async () => {
    await signOut();
    forgetLocal();
  };

  return (
    <div class="app">
      <aside class={menu ? 'open' : ''}>
        <div class="brand">
          <a href="#home" class="brand-link" aria-label="/study. home"><Logo /><Wordmark /></a>
          <button class="icon-btn menu-btn" aria-label={menu ? 'Close menu' : 'Menu'} aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name={menu ? 'close' : 'menu'} size={20} /></button>
        </div>
        <div class="side-body">
          <nav aria-label="Tools">
            {TOOLS.map((g) => (
              <>
                {g.group && <small>{g.group}</small>}
                {g.items.map((t) => <a href={`#${t.id}`} class={t.id === tool ? 'on' : ''} aria-current={t.id === tool ? 'page' : undefined}><Icon name={t.id} />{t.label}</a>)}
              </>
            ))}
          </nav>
          <div class="side-foot">
            <div class="swatches" role="radiogroup" aria-label="Theme">
              {THEMES.map(([id, name]) => <button role="radio" aria-checked={theme === id} title={name} aria-label={name} data-theme={id} class="swatch" onClick={() => setTheme(id)} />)}
            </div>
            <div class="me">
              {!ready ? <span class="muted">…</span> : session ? (
                <>
                  <span class="me-name">{profile?.persona_name ?? 'Signed in'}</span>
                  <span class="muted small">{sync === 'saving' ? 'Saving…' : sync === 'error' ? 'Couldn’t save to the cloud' : 'Saved to the cloud'}</span>
                  <button class="link" onClick={out}>Sign out</button>
                </>
              ) : (
                <>
                  <span class="muted small">Saved on this device only.</span>
                  <button class="link" onClick={signInWithSteam}>Sign in with Steam to save everywhere</button>
                </>
              )}
            </div>
          </div>
        </div>
      </aside>
      <main id="main">
        {tool !== 'focus' && <current.C />}
        <div hidden={tool !== 'focus'}><Focus visible={tool === 'focus'} /></div>
      </main>
      <Toasts />
    </div>
  );
}
