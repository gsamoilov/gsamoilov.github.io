// /study: the shell. A sidebar (a top bar on phones) with the tools, the theme picker and your account.
import type { ComponentType } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signInWithSteam, signOut, useAuth } from '../lib/auth';
import { forgetLocal, startSync, useSaved, useSync } from './store';
import { migrateOldGrades } from './profile';
import { Icon, paintFavicon, Toasts, Wordmark } from './ui';
import { useProfile } from './profile';
import { Home } from './tools/Home';
import { Cite } from './tools/Cite';
import { Essay } from './tools/Essay';
import { Books } from './tools/Books';
import { Cards } from './tools/Cards';
import { Planner } from './tools/Planner';
import { Grades } from './tools/Grades';
import { Calc } from './tools/Calc';
import { Focus } from './tools/Focus';

const TOOLS: { group: string; items: { id: string; label: string; C: ComponentType<any> }[] }[] = [
  { group: '', items: [{ id: 'home', label: 'Home', C: Home }] },
  { group: 'Write', items: [{ id: 'cite', label: 'Citations', C: Cite }, { id: 'essay', label: 'Essay', C: Essay }] },
  { group: 'Learn', items: [{ id: 'cards', label: 'Flashcards', C: Cards }, { id: 'plan', label: 'Planner', C: Planner }, { id: 'books', label: 'Books', C: Books }] },
  { group: 'Tools', items: [{ id: 'grades', label: 'Grades', C: Grades }, { id: 'calc', label: 'Calculator', C: Calc }, { id: 'focus', label: 'Focus', C: Focus }] },
];
const ALL = TOOLS.flatMap((g) => g.items);

export const THEMES = [
  ['paper', 'Paper'], ['sky', 'Sky'], ['blush', 'Blush'], ['sand', 'Sand'],
  ['maroon', 'Maroon'], ['dusk', 'Dusk'], ['iris', 'Iris'], ['moss', 'Moss'],
] as const;
// themes that were renamed; study.css keeps the old ids as aliases so the first paint is right too
const RENAMED: Record<string, string> = { plum: 'maroon', night: 'dusk', ink: 'iris', lagoon: 'iris' };
// Word count and Checker became Essay
const MOVED: Record<string, string> = { words: 'essay', check: 'essay' };

const toolFromHash = () => {
  const h = MOVED[location.hash.slice(1)] ?? location.hash.slice(1);
  return ALL.some((t) => t.id === h) ? h : 'home';
};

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
  const [me] = useProfile();
  useEffect(() => {
    if (RENAMED[theme]) return setTheme(RENAMED[theme]);
    document.documentElement.dataset.theme = theme;
    paintFavicon();
  }, [theme]);
  useEffect(() => {
    // the grade tools' old subject lists move to the shared subjects once the cloud copy (if any) is in
    if (ready) startSync(session?.user.id ?? null).then(migrateOldGrades);
  }, [ready, session?.user.id]);
  const current = ALL.find((t) => t.id === tool)!;
  // replay the slash wipe on every switch; the stage spans the whole area right of the sidebar, so the "/" crosses the full screen
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = stage.current!;
    el.classList.remove('wipe');
    void el.offsetWidth;
    el.classList.add('wipe');
  }, [tool]);
  useEffect(() => void (tool !== 'focus' && (document.title = `${current.label} · /study.`)), [tool]);

  // cross-fade the whole page into the new colours where the browser can
  const pickTheme = (id: string) => {
    const go = () => ((document.documentElement.dataset.theme = id), setTheme(id));
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(go);
    else go();
  };
  const out = async () => {
    await signOut();
    forgetLocal();
  };

  return (
    <div class="app">
      <aside class={menu ? 'open' : ''}>
        <div class="brand">
          <a href="#home" class="brand-link" aria-label="/study. home"><Wordmark /></a>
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
            <div class="themes" role="radiogroup" aria-label="Theme">
              {[['Light', THEMES.slice(0, 4)], ['Dark', THEMES.slice(4)]].map(([label, list]) => (
                <div class="swatch-row">
                  <small>{label as string}</small>
                  <div class="swatches">
                    {(list as typeof THEMES[number][]).map(([id, name]) => (
                      // a tiny window in the theme's own colours: sidebar, two lines of text, a button
                      <button role="radio" aria-checked={theme === id} title={name} aria-label={name} data-theme={id} class="swatch" onClick={() => pickTheme(id)}>
                        <i class="sw-side" /><i class="sw-l1" /><i class="sw-l2" /><i class="sw-btn" />
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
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
            </div>
          </div>
        </div>
      </aside>
      <div class="stage" ref={stage}>
        <main id="main">
          {tool !== 'focus' && <div key={tool}><current.C /></div>}
          <div hidden={tool !== 'focus'}><Focus visible={tool === 'focus'} /></div>
        </main>
      </div>
      <Toasts />
    </div>
  );
}
