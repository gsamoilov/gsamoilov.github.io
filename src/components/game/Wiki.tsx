import { countTowards } from '../../lib/badges';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { WikiEntry, WikiMatch } from '../../lib/wikiMatch';
import { matchWiki } from '../../lib/wikiMatch';
import { fetchArticle, searchWiki, wikiLicense, wikiStyles, type WikiArticle, type WikiLicense, type WikiSearchHit } from '../../lib/wiki';
import { SearchEnd } from '../GameSearch';
import { IconArrow, IconSearch } from '../Icons';
import { IconWarn } from '../Icons';
import { getFandomWiki } from '../../platform/steamClient';

/** Loads the Indie Wiki Buddy map lazily (only game pages need it). */
let wikisPromise: Promise<WikiEntry[]> | null = null;
const loadWikis = () => (wikisPromise ??= import('../../data/wikis.json').then((m) => m.default.wikis as WikiEntry[]));

export function useWikiMatch(gameName: string | null, appid: number): WikiMatch | null {
  const [m, set] = useState<WikiMatch | null>(null);
  useEffect(() => {
    set(null);
    if (!gameName) return;
    let live = true;
    loadWikis().then(async (w) => {
      const m = matchWiki(gameName, appid, w);
      // no independent wiki: read the game's Fandom wiki here instead, when Fandom has one
      const f = m.kind === 'fandom' ? (await getFandomWiki(gameName).catch(() => null))?.wiki : null;
      if (live) set(f ? { kind: 'independent', wiki: { ...f, keys: [], official: false }, exact: f.exact } : m);
    });
    return () => {
      live = false;
    };
  }, [gameName, appid]);
  return m;
}

type View =
  | { kind: 'article'; title: string }
  | { kind: 'search'; q: string };

function FandomWarning({ gameName, url }: { gameName: string; url: string }) {
  return (
    <div class="fandom-warn" role="note">
      <p class="fandom-title"><IconWarn class="ic" /> No independent wiki found for {gameName}</p>
      <p>The only wiki we know of is probably on <b>Fandom</b>. Things to expect there:</p>
      <ul>
        <li>Heavy ads, including ones placed inside articles, plus pop-ups and auto-playing videos.</li>
        <li>Slow, cluttered pages, especially on phones.</li>
        <li>Many big game communities (Minecraft, Terraria, Warcraft, RuneScape, GTA) left Fandom over this. When editors move to a new wiki, the old Fandom copy stays online and can fall out of date.</li>
      </ul>
      <a class="btn btn-ghost btn-sm" href={url} target="_blank" rel="noopener noreferrer">
        Search Fandom for {gameName} <IconArrow class="ic" />
      </a>
      <p class="muted small">
        Know a better wiki for this game? Suggest it to{' '}
        <a href="https://github.com/KevinPayravi/indie-wiki-buddy" target="_blank" rel="noopener">Indie Wiki Buddy</a>. We refresh our copy of their list regularly.
      </p>
    </div>
  );
}

function Article({ wiki, title, onNavigate }: { wiki: WikiEntry; title: string; onNavigate: (t: string) => void }) {
  const [state, set] = useState<{ s: 'loading' } | { s: 'ok'; a: WikiArticle } | { s: 'error'; e: string }>({ s: 'loading' });
  const ref = useRef<HTMLDivElement>(null);
  // the wiki's own look (its MediaWiki CSS, scoped to this box)
  const [css, setCss] = useState('');
  useEffect(() => {
    let live = true;
    wikiStyles(wiki).then((c) => live && setCss(c));
    return () => {
      live = false;
    };
  }, [wiki.id]);

  useEffect(() => {
    let live = true;
    set({ s: 'loading' });
    fetchArticle(wiki, title).then(
      (a) => {
        if (!live) return;
        set({ s: 'ok', a });
        countTowards('wiki-reader', `${wiki.host ?? ''}:${title}`, 10);
      },
      (e: Error) => live && set({ s: 'error', e: e.message }),
    );
    return () => {
      live = false;
    };
  }, [wiki.id, title]);

  // intercept clicks on internal links so articles open inside the panel
  const onClick = (e: MouseEvent) => {
    // infobox image tabs ("Journal" / "Idle"): show the picked one (the wiki's own script isn't here)
    const tab = (e.target as HTMLElement).closest<HTMLElement>('.pi-tab-link[data-pi-tab]');
    if (tab) {
      const box = tab.closest('.pi-media-collection');
      box?.querySelectorAll('.pi-tab-link, .pi-media-collection-tab-content').forEach((el) => el.classList.remove('current'));
      tab.classList.add('current');
      box?.querySelector(`[id="${CSS.escape(tab.dataset.piTab!)}"]`)?.classList.add('current');
      return;
    }
    // "[Show]" / "[Hide]" custom toggles: flip every box they name (the wiki's own script isn't here)
    const toggle = (e.target as HTMLElement).closest<HTMLElement>('[class*="mw-customtoggle-"]');
    const name = toggle && [...toggle.classList].find((c) => c.startsWith('mw-customtoggle-'))?.slice('mw-customtoggle-'.length);
    if (name) {
      ref.current?.querySelectorAll(`[id="mw-customcollapsible-${CSS.escape(name)}"]`).forEach((el) => el.classList.toggle('mw-collapsed'));
      return;
    }
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    const t = a.getAttribute('data-wiki-title');
    if (t && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      onNavigate(t);
    } else if (a.getAttribute('href')?.startsWith('#')) {
      e.preventDefault();
      const id = decodeURIComponent(a.getAttribute('href')!.slice(1));
      ref.current?.querySelector(`[id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (state.s === 'loading') {
    return (
      <div class="pending" aria-busy="true">
        <div class="skel" style={{ height: '28px', width: '60%' }} />
        {[92, 85, 97, 70, 88, 60].map((w) => <div class="skel" style={{ height: '12px', width: `${w}%` }} />)}
      </div>
    );
  }
  if (state.s === 'error') {
    return (
      <div class="panel-empty">
        <p>{state.e}</p>
        <a class="btn btn-ghost btn-sm" href={wiki.article + encodeURIComponent(title)} target="_blank" rel="noopener">Open on {wiki.name}</a>
      </div>
    );
  }
  return (
    <article class="wiki-article">
      <h3 class="wiki-title">{state.a.title}</h3>
      {/* a linked sheet, not <style>: its no-referrer policy covers the pictures it loads (Fandom's CDN 404s other sites) */}
      {css && <link rel="stylesheet" href={css} referrerpolicy="no-referrer" />}
      <div class="rich wiki-content wk-site" ref={ref} onClick={onClick} dangerouslySetInnerHTML={{ __html: state.a.html }} />
      <Attribution wiki={wiki} url={state.a.url} />
    </article>
  );
}

function Attribution({ wiki, url }: { wiki: WikiEntry; url: string }) {
  const [lic, setLic] = useState<WikiLicense | null>(null);
  useEffect(() => void wikiLicense(wiki).then(setLic), [wiki.id]);
  return (
    <p class="wiki-attr">
      From <a href={url} target="_blank" rel="noopener">{wiki.name}</a>
      {lic && (
        <>
          {' '}· {lic.url ? <a href={lic.url} target="_blank" rel="noopener">{lic.text}</a> : lic.text}
        </>
      )}
      {' '}· Wiki found via <a href="https://github.com/KevinPayravi/indie-wiki-buddy" target="_blank" rel="noopener">Indie Wiki Buddy</a>
    </p>
  );
}

function SearchResults({ wiki, q, onOpen }: { wiki: WikiEntry; q: string; onOpen: (t: string) => void }) {
  const [hits, setHits] = useState<WikiSearchHit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setHits(null);
    setErr(null);
    searchWiki(wiki, q).then(
      (h) => live && setHits(h),
      (e: Error) => live && setErr(e.message),
    );
    return () => {
      live = false;
    };
  }, [wiki.id, q]);
  if (err) return <p class="panel-empty muted">{err}</p>;
  if (!hits) return <div class="pending">{[0, 1, 2, 3].map(() => <div class="skel" style={{ height: '44px' }} />)}</div>;
  if (!hits.length) return <p class="panel-empty muted">Nothing on {wiki.name} matches “{q}”.</p>;
  return (
    <ul class="wiki-hits">
      {hits.map((h) => (
        <li>
          <button onClick={() => onOpen(h.title)}>
            <span class="hit-title">{h.title}</span>
            <span class="hit-snippet" dangerouslySetInnerHTML={{ __html: h.snippet }} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** "/" anywhere on the companion (not while typing) jumps to the wiki search: handy from a second screen. */
function useSlashToSearch() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      const box = document.getElementById('wiki-q') as HTMLInputElement | null;
      if (!box) return;
      e.preventDefault();
      // phones show one section at a time: open the wiki's first
      if (!box.offsetParent) (document.querySelector('.game-tabs [role=tab]') as HTMLElement | null)?.click();
      requestAnimationFrame(() => {
        box.scrollIntoView({ block: 'center', behavior: 'smooth' });
        box.focus({ preventScroll: true });
        box.select();
      });
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}

export function Wiki({ gameName, match }: { gameName: string; match: WikiMatch | null }) {
  const [stack, setStack] = useState<View[]>([]);
  const [q, setQ] = useState('');
  const top = useRef<HTMLDivElement>(null);
  const wiki = match?.kind === 'independent' ? match.wiki : null;
  useSlashToSearch();

  useEffect(() => {
    setStack(wiki ? [{ kind: 'article', title: wiki.main.replace(/_/g, ' ') }] : []);
    setQ('');
  }, [wiki?.id]);

  if (!match) {
    return <div class="pending">{[0, 1, 2].map(() => <div class="skel" style={{ height: '14px' }} />)}</div>;
  }
  if (match.kind === 'fandom') return <FandomWarning gameName={gameName} url={match.searchUrl} />;

  const w = match.wiki;
  const view = stack[stack.length - 1];
  const push = (v: View) => {
    setStack((s) => [...s, v]);
    top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div class="wiki-panel" ref={top}>
      <div class="wiki-bar">
        <span class="wiki-name">
          {w.name}
          {/* every wiki says what it is: official, independent, or Fandom (the fallback) */}
          {w.official ? (
            <span class="pill pill-good has-tip" tabIndex={0}>
              Official
              <span class="tip" role="tooltip">The game’s official wiki, endorsed by its developers, run by the community without a big ad network.</span>
            </span>
          ) : !w.id.startsWith('fandom:') && (
            <span class="pill pill-indie has-tip" tabIndex={0}>
              Independent
              <span class="tip" role="tooltip">A community-run wiki, independent of Fandom: fewer ads, and usually where the game’s editors work today.</span>
            </span>
          )}
          {w.id.startsWith('fandom:') && (
            <span class="pill pill-bad has-tip" tabIndex={0}>
              <IconWarn class="ic" /> Fandom
              <span class="tip" role="tooltip">
                We couldn’t find an independent wiki for this game, so this is its Fandom wiki, shown here without Fandom’s ads.
                On fandom.com itself expect heavy ads, trackers and autoplay videos. Many communities have moved to their own
                wikis since, so Fandom copies can be out of date. That’s why we always pick an independent wiki when there is one.
              </span>
            </span>
          )}
        </span>
        <a class="wiki-open" href={w.base} target="_blank" rel="noopener">Open site ↗</a>
      </div>
      {!match.exact && <p class="panel-note">Closest match for {gameName}. It may cover a related game.</p>}
      <form
        class="search"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          const t = q.trim();
          if (t) push({ kind: 'search', q: t });
        }}
      >
        <IconSearch class="ic" />
        <label class="sr-only" for="wiki-q">Search {w.name}</label>
        <input id="wiki-q" type="search" enterkeyhint="search" placeholder={`Search the ${w.name.replace(/^the /i, '')}`} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} />
        {/* keyboards only (CSS hides it on touch): the shortcut, until you start typing */}
        {q.trim() ? <SearchEnd show /> : <kbd class="slash-key">/<span class="sr-only"> jumps here from anywhere on the page</span></kbd>}
      </form>
      {stack.length > 1 && (
        <button class="wiki-back" onClick={() => setStack((s) => s.slice(0, -1))}>
          ← Back
        </button>
      )}
      {view?.kind === 'article' && <Article key={view.title} wiki={w} title={view.title} onNavigate={(t) => push({ kind: 'article', title: t })} />}
      {view?.kind === 'search' && <SearchResults wiki={w} q={view.q} onOpen={(t) => push({ kind: 'article', title: t })} />}
    </div>
  );
}
