import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { applyFix, findIssues, ISSUE_INFO, suggest, type Issue, overlap, SAMPLE, searchableSentences, textStats, type IssueKind } from '../../lib/study';
import { checkInWorker, DIALECTS, guessDialect, ignoreKey, type DialectName } from '../../lib/grammar';
import { callSteam } from '../../platform/steamClient';
import { get, uid, useSaved } from '../store';
import { Icon, IconBtn } from '../ui';

const mins = (m: number) => (m < 1 ? `${Math.round(m * 60)} s` : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);

export function Essay() {
  const [text, setText] = useSaved('essay', '');
  const [wpm, setWpm] = useSaved('wpm', 238);
  const [testing, setTesting] = useState(false);
  const s = textStats(text, wpm);
  const level = s.ease >= 70 ? 'easy' : s.ease >= 50 ? 'fairly hard' : s.ease >= 30 ? 'hard' : 'very hard';
  return (
    <>
      <div class="head">
        <h1>Essay</h1>
        <p>Counts and reading time, spelling and grammar, the words to avoid, and a comparison with your sources.</p>
      </div>
      <textarea class="essay" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Paste or type your essay…" aria-label="Your essay" />
      <div class="stats even" style="margin-top:12px">
        <div class="stat"><b>{s.words}</b><span>words</span></div>
        <div class="stat">
          <b>{mins(s.readMin)}</b>
          <span>to read at <input class="wpm" type="number" min="50" max="1500" value={wpm} aria-label="Reading speed in words per minute" onChange={(e) => setWpm(Math.min(1500, Math.max(50, Math.round(+e.currentTarget.value) || 238)))} /> wpm</span>
        </div>
        <div class="stat"><b>{mins(s.speakMin)}</b><span>to say aloud</span></div>
        <div class="stat"><b>{s.chars}</b><span>characters</span></div>
        <div class="stat"><b>{s.charsNoSpaces}</b><span>without spaces</span></div>
        <div class="stat"><b>{s.sentences}</b><span>sentences</span></div>
        <div class="stat"><b>{s.paragraphs}</b><span>paragraphs</span></div>
        <div class="stat"><b>{!s.words ? '–' : s.grade > 16 ? '16+' : s.grade}</b><span>reading grade{s.words ? ` · ${level}` : ''}</span></div>
      </div>
      <div class="panel spread" style="margin-top:12px">
        <span>Don't know your reading speed? <span class="muted">Time yourself on a 100-word paragraph.</span></span>
        <button class="btn primary" onClick={() => setTesting(true)}><Icon name="play" /> Reading test</button>
      </div>
      {testing && <ReadingTest onClose={() => setTesting(false)} onResult={setWpm} />}
      <Review text={text} setText={setText} />
      <Plagiarism text={text} />
    </>
  );
}

// a full-screen page with just the paragraph and the clock; Space starts and stops
function ReadingTest({ onClose, onResult }: { onClose: () => void; onResult: (wpm: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [result, setResult] = useState<number | null>(null);
  const [, tick] = useState(0);
  const running = start !== null && result === null;
  const go = () => {
    if (result !== null) return setResult(null), setStart(null);
    if (start === null) return setStart(Date.now());
    const w = Math.round(100 / ((Date.now() - start) / 60000));
    setResult(w);
    // faster than 1000 wpm (100 words in 6 s) is a mis-tap or a skim: show it, keep the old speed
    if (w <= 1000) onResult(w);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Space') e.preventDefault(), go();
      if (e.key === 'Escape') onClose();
    };
    addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => (removeEventListener('keydown', key), (document.body.style.overflow = ''));
  }, [start, result]);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(t);
  }, [running]);
  const secs = start === null ? 0 : ((result === null ? Date.now() : start + (100 / result) * 60000) - start) / 1000;
  return (
    <div class="focus-mode" role="dialog" aria-modal="true" aria-label="Reading test">
      <div class="spread">
        <span class="clock num">{Math.floor(secs / 60)}:{(secs % 60).toFixed(1).padStart(4, '0')}</span>
        <button class="btn sm" onClick={onClose} aria-label="Close"><Icon name="close" /> <kbd>Esc</kbd></button>
      </div>
      {result !== null ? (
        <div class="stack" style="margin:auto;text-align:center;justify-items:center">
          <p class="big">{result} wpm</p>
          <p class="muted" style="max-width:32em">
            {result < 150 ? 'A careful pace.' : result < 300 ? 'About average for students.' : result < 450 ? 'Faster than most.' : result <= 1000 ? 'Very fast. Did you skim?' : 'Too fast to be real, so your speed wasn’t changed.'}
            {result <= 1000 && ' Reading times now use this speed.'}
          </p>
          <div class="row"><IconBtn icon="reset" label="Try again" onClick={go} /><IconBtn icon="ok" label="Done" primary onClick={onClose} /></div>
        </div>
      ) : (
        <p class={`sample${running ? '' : ' hidden'}`} aria-hidden={!running}>{SAMPLE}</p>
      )}
      {result === null && (
        <div class="row" style="justify-content:center">
          <button class="btn primary" onClick={go}><Icon name={running ? 'ok' : 'play'} /> {running ? 'Done' : 'Start'}</button>
          <span class="muted small">or press <kbd>Space</kbd>{running ? ' when you finish reading' : ' to start. The paragraph appears when the clock starts.'}</span>
        </div>
      )}
    </div>
  );
}


const KINDS = Object.keys(ISSUE_INFO) as IssueKind[];

/** "2/5" with up and down arrows, like find in the browser: steps through the marks that match `sel` inside `box`. */
function Jump({ box, sel, n }: { box: { current: HTMLElement | null }; sel: string; n: number }) {
  const [i, setI] = useState(0);
  const at = Math.min(i, Math.max(0, n - 1));
  const go = (d: number) => {
    const marks = box.current?.querySelectorAll<HTMLElement>(sel);
    if (!marks?.length) return;
    const next = (at + d + marks.length) % marks.length;
    box.current!.querySelectorAll('.cur').forEach((m) => m.classList.remove('cur'));
    marks[next].classList.add('cur');
    marks[next].scrollIntoView({ block: 'center', behavior: 'smooth' });
    setI(next);
  };
  return (
    <span class="jump">
      <span class="num">{n ? at + 1 : 0}/{n}</span>
      <IconBtn icon="up" label="Previous" disabled={!n} onClick={() => go(-1)} />
      <IconBtn icon="down" label="Next" disabled={!n} onClick={() => go(1)} />
    </span>
  );
}

// Synonyms from Datamuse (free, no key; only the single flagged word is sent)
const SYNONYM_KINDS: IssueKind[] = ['vague', 'repeat']; // informal words have hand-picked swaps; the API's guesses for slang are poor
const synCache = new Map<string, Promise<string[]>>();
function useSynonyms(word: string) {
  const [list, setList] = useState<string[]>([]);
  useEffect(() => {
    setList([]);
    if (!word) return;
    if (!synCache.has(word)) {
      const ask = (q: string) => fetch(`https://api.datamuse.com/words?${q}=${encodeURIComponent(word)}&max=10`).then((r) => (r.ok ? r.json() : [])) as Promise<{ word: string }[]>;
      // strict synonyms first; if there are none, words that mean much the same
      synCache.set(word, ask('rel_syn').then((l) => (l.length ? l : ask('ml')))
        .then((l) => l.map((x) => x.word).filter((w) => !w.includes(' ') && w !== word))
        .catch(() => (synCache.delete(word), [])));
    }
    let live = true;
    synCache.get(word)!.then((l) => live && setList(l));
    return () => void (live = false);
  }, [word]);
  return list;
}

/** Suggestions for one flagged passage: replacements to click, and advice when there's no simple swap. */
function Fix({ issue, pos, apply, ignore }: { issue: Issue; pos: string; apply: (rep: string) => void; ignore: () => void }) {
  const { options, advice } = suggest(issue);
  const syns = useSynonyms(SYNONYM_KINDS.includes(issue.kind) && /^[\p{L}-]+$/u.test(issue.text) ? issue.text.toLowerCase() : '');
  const extra = syns.filter((w) => !options.some((o) => o.toLowerCase() === w)).slice(0, 6);
  return (
    <div class={`fix k k-${issue.kind}`} style={pos} role="dialog" aria-label={`Suggestions for “${issue.text}”`}>
      <span class="kind-top"><i class="sw" /><b>{ISSUE_INFO[issue.kind].label}</b></span>
      {options.length > 0 && (
        <div class="fix-opts">
          {options.map((o) => <button class={"btn sm"} onClick={() => apply(o)}>{o || <><Icon name="erase" size={14} /> Remove</>}</button>)}
        </div>
      )}
      {extra.length > 0 && (
        <div class="fix-opts">
          <span class="small muted" style="width:100%">Synonyms</span>
          {extra.map((w) => <button class="btn sm" onClick={() => apply(/^[A-Z]/.test(issue.text) ? w[0].toUpperCase() + w.slice(1) : w)}>{w}</button>)}
        </div>
      )}
      <p>{advice}</p>
      {issue.fix && <div><button class="btn sm" onClick={ignore}><Icon name="eyeoff" size={14} /> Ignore</button></div>}
    </div>
  );
}

/** Spelling and grammar for `text`, checked a moment after typing stops. state: whether the checker is loading, failed to load, or can't read the language. */
function useGrammar(text: string, dialect: DialectName) {
  const [state, setState] = useState<'loading' | 'ok' | 'failed' | 'language'>('loading');
  const [found, setFound] = useState<Issue[]>([]);
  const [tries, setTries] = useState(0);
  const empty = !text.trim();
  useEffect(() => {
    if (empty) return setFound([]);
    let live = true;
    const t = setTimeout(() => {
      checkInWorker(text, dialect)
        .then((list) => live && (setFound(list ?? []), setState(list ? 'ok' : 'language')))
        .catch(() => live && setState('failed'));
    }, 350);
    return () => ((live = false), clearTimeout(t));
  }, [text, dialect, tries]);
  // until the next check lands, only the ones an edit hasn't moved still fit
  return { state, found: found.filter((i) => text.slice(i.start, i.end) === i.text), retry: () => (setState('loading'), setTries((n) => n + 1)) };
}

function Review({ text, setText }: { text: string; setText: (t: string) => void }) {
  const [hover, setHover] = useState<IssueKind | null>(null);
  const [fix, setFix] = useState<{ issue: Issue; top: number; left: number } | null>(null); // top: distance from the wrapper's bottom, so it sits above the word
  useEffect(() => {
    if (!fix) return;
    const close = (e: Event) => (e instanceof KeyboardEvent ? e.key === 'Escape' : !(e.target as Element).closest?.('.fix, mark.k')) && setFix(null);
    addEventListener('pointerdown', close);
    addEventListener('keydown', close);
    return () => (removeEventListener('pointerdown', close), removeEventListener('keydown', close));
  }, [fix]);
  const open = (issue: Issue, el: HTMLElement) => {
    // placed in the wrapper around the scrolling box, so it isn't clipped by it
    const r = el.getBoundingClientRect(), b = box.current!.parentElement!.getBoundingClientRect();
    setFix({ issue, top: b.height - (r.top - b.top) + 6, left: Math.min(r.left - b.left, b.width - 290) });
  };
  const box = useRef<HTMLDivElement>(null);
  const style = useMemo(() => findIssues(text), [text]);
  const [dialect, setDialect] = useSaved<DialectName>('dialect', guessDialect(navigator.language));
  const [ignored, setIgnored] = useSaved<string[]>('grammar-ignored', []);
  const { state, found, retry } = useGrammar(text, dialect);
  const grammar = found.filter((i) => !ignored.includes(ignoreKey(text, i)));
  // mistakes come before matters of style
  const issues = [...grammar, ...style.filter((i) => i.kind === 'long' || !grammar.some((g) => g.start < i.end && i.start < g.end))].sort((a, b) => a.start - b.start || b.end - a.end);
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<IssueKind, number>;
  // highlights never overlap, except that a long sentence holds the ones inside it; an issue that's skipped isn't counted
  const paint = (from: number, to: number, list: Issue[]) => {
    const parts: preact.ComponentChildren[] = [];
    let at = from;
    for (const i of list) {
      if (i.start < at || i.end > to) continue;
      counts[i.kind]++;
      parts.push(text.slice(at, i.start));
      parts.push(
        <mark class={`k k-${i.kind}${hover && hover !== i.kind ? ' dim' : ''}${fix && fix.issue.start === i.start && fix.issue.kind === i.kind ? ' cur' : ''}`} title={`${ISSUE_INFO[i.kind].label}: tap for suggestions`} role="button" tabIndex={0}
          onMouseEnter={() => setHover(i.kind)} onMouseLeave={() => setHover(null)}
          onClick={(e) => (e.stopPropagation(), open(i, e.currentTarget))} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), e.stopPropagation(), open(i, e.currentTarget))}>
          {i.kind === 'long' ? paint(i.start, i.end, list.filter((x) => x !== i && x.start >= i.start)) : text.slice(i.start, i.end)}
        </mark>,
      );
      at = i.end;
    }
    parts.push(text.slice(at, to));
    return parts;
  };
  const parts = paint(0, text.length, issues);
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <div class="spread">
          <h2>Grammar and words to avoid</h2>
          <select style="width:auto" value={dialect} aria-label="Kind of English" title="Kind of English" onChange={(e) => setDialect(e.currentTarget.value as DialectName)}>{DIALECTS.map((d) => <option>{d}</option>)}</select>
        </div>
        <p class="small">Tap a category for an explanation and to step through each instance. Tap a highlighted word for suggestions. These are guidelines; your teacher's instructions come first.</p>
      </div>
      <div class="kinds">
        {KINDS.map((k) => (
          <div class={`kind k-${k}${hover === k ? ' lit' : ''}${counts[k] ? '' : ' none'}`} tabIndex={0} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} onClick={() => setHover(k)} onFocusIn={() => setHover(k)} onFocusOut={() => setHover(null)}>
            <span class="kind-top"><i class="sw" /><b>{ISSUE_INFO[k].label}</b><span class="num">{(k === 'spelling' || k === 'grammar') && text.trim() && state !== 'ok' ? (state === 'loading' ? '…' : '–') : counts[k]}</span></span>
            <div class="pop">
              <p>{ISSUE_INFO[k].tip}</p>
              <Jump box={box} sel={`mark.k-${k}`} n={counts[k]} />
            </div>
          </div>
        ))}
      </div>
      {text.trim() ? (
        <div class="review-wrap">
          <div ref={box} class="box review" onScroll={() => setFix(null)}>{parts}</div>
          {fix && <Fix issue={fix.issue} pos={`bottom:${fix.top}px;left:${Math.max(8, fix.left)}px`} apply={(rep) => (setText(applyFix(text, fix.issue, rep)), setFix(null))} ignore={() => (setIgnored([...ignored, ignoreKey(text, fix.issue)]), setFix(null))} />}
        </div>
      ) : <p class="empty">Write or paste your essay above.</p>}
      <div class="row small muted" style="margin-top:8px">
        {state === 'failed' && <><span class="bad">The spelling and grammar checker didn't load.</span><button class="btn sm" onClick={retry}><Icon name="reset" size={14} /> Try again</button></>}
        {state === 'language' && text.trim() && <span>Spelling and grammar only work in English.</span>}
        {ignored.length > 0 && <button class="btn sm" onClick={() => setIgnored([])}><Icon name="eye" size={14} /> Stop ignoring {ignored.length}</button>}
        <span>Grammar by <a href="https://writewithharper.com" target="_blank" rel="noopener noreferrer">Harper</a>. It has no AI and runs on this device, so your essay isn't sent anywhere.</span>
      </div>
    </section>
  );
}

type Src = { id: string; kind: 'web' | 'text'; value: string; text?: string; title?: string; err?: string; busy?: boolean };
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

function Plagiarism({ text }: { text: string }) {
  // older versions kept plain passages under 'check-sources'
  const [sources, setSources] = useSaved<Src[]>('plag-sources', get<string[]>('check-sources', []).filter((s) => s.trim()).map((value) => ({ id: uid(), kind: 'text', value })));
  const [adding, setAdding] = useState(false);
  // a page closed mid-read would stay "Reading…" forever
  useEffect(() => setSources((l) => (l.some((x) => x.busy) ? l.map((x) => ({ ...x, busy: false })) : l)), []);
  const edit = (id: string, patch: Partial<Src>) => setSources((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const read = (s: Src) => {
    let url = s.value.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    edit(s.id, { value: url, busy: true, err: '' });
    callSteam<{ title: string; text: string }>('cite-text', { url })
      .then((r) => edit(s.id, { busy: false, text: r.text.slice(0, 100_000), title: r.title }))
      .catch((e) => edit(s.id, { busy: false, text: '', err: e?.message || 'Couldn’t read that page.' }));
  };
  const body = (s: Src) => (s.kind === 'web' ? s.text ?? '' : s.value);
  const results = useMemo(() => sources.map((s) => (body(s).trim() ? overlap(text, body(s)) : null)), [text, sources]);
  // every copied stretch, from any source, merged for highlighting
  const spans = results.flatMap((r) => r?.spans ?? []).sort((a, b) => a.start - b.start);
  const parts: preact.ComponentChildren[] = [];
  let at = 0, marks = 0;
  for (const s of spans) {
    if (s.end <= at) continue;
    const from = Math.max(at, s.start);
    parts.push(text.slice(at, from), <mark class="copied">{text.slice(from, s.end)}</mark>);
    marks++;
    at = s.end;
  }
  parts.push(text.slice(at));
  const sentences = useMemo(() => searchableSentences(text), [text]);
  const box = useRef<HTMLDivElement>(null);
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <h2>Compare with my sources</h2>
        <p class="small">Add the websites and passages you used. Any run of six or more words copied word for word is highlighted, so you can quote or reword it.</p>
      </div>
      <div class="stack">
        {sources.length === 0 && <p class="empty">No sources yet.</p>}
        {sources.map((s, i) => (
          <div class="src">
            <div class="spread">
              <span class="small"><b>{s.kind === 'web' ? 'Website' : 'Passage'} {i + 1}</b>{results[i] && <span class="muted"> · {Math.round(results[i]!.share * 100)}% of your words match</span>}</span>
              <IconBtn icon="trash" label={`Remove source ${i + 1}`} onClick={() => setSources(sources.filter((x) => x.id !== s.id))} />
            </div>
            {s.kind === 'web' ? (
              <>
                <form class="row nowrap" onSubmit={(e) => (e.preventDefault(), read(s))}>
                  <input class="grow" value={s.value} placeholder="https://…" aria-label={`Website ${i + 1} address`} onInput={(e) => edit(s.id, { value: e.currentTarget.value, text: '', err: '' })} />
                  <button class="btn" disabled={s.busy || !s.value.trim()}><Icon name="search" size={15} /> {s.busy ? 'Reading…' : 'Read'}</button>
                </form>
                {s.err ? <p class="small bad">{s.err}</p> : s.text ? <p class="small muted">Read {s.text.split(/\s+/).length.toLocaleString()} words{s.title ? ` from “${s.title}”` : ''} ({host(s.value)})</p> : null}
              </>
            ) : (
              <textarea rows={3} value={s.value} aria-label={`Passage ${i + 1}`} placeholder="Paste the text of an article or book you used…" onInput={(e) => edit(s.id, { value: e.currentTarget.value })} />
            )}
          </div>
        ))}
        {adding ? (
          <div class="row pick">
            <button class="btn" onClick={() => (setSources([...sources, { id: uid(), kind: 'web', value: '' }]), setAdding(false))}><Icon name="link" size={15} /> Website</button>
            <button class="btn" onClick={() => (setSources([...sources, { id: uid(), kind: 'text', value: '' }]), setAdding(false))}><Icon name="essay" size={15} /> Passage</button>
            <IconBtn icon="close" label="Cancel" onClick={() => setAdding(false)} />
          </div>
        ) : (
          <div><button class="btn sm" onClick={() => setAdding(true)}><Icon name="plus" size={15} /> Source</button></div>
        )}
      </div>
      {text.trim() && results.some(Boolean) && (
        <div class="stack tight" style="margin-top:16px">
          <div class="spread">
            <span class={marks ? 'bad' : 'good'}>{marks ? `${marks} passage${marks === 1 ? '' : 's'} copied word for word` : 'Nothing copied word for word'}</span>
            {marks > 0 && <Jump box={box} sel="mark.copied" n={marks} />}
          </div>
          <div ref={box} class="box review">{parts}</div>
        </div>
      )}
      <h3 style="margin-top:24px">Check online</h3>
      <p class="small muted" style="margin:4px 0 10px;max-width:62ch">This page can't search the whole internet itself. Search your longest sentences word for word instead: if one turns up somewhere else, make sure you've cited it.</p>
      {sentences.length === 0 ? <p class="empty">Sentences of eight words or more show up here.</p> : (
        <ul class="list">
          {sentences.map((s) => (
            <li>
              <span class="grow small">{s}</span>
              <a class="icon-btn" aria-label="Search this sentence" title="Search this sentence" href={`https://www.google.com/search?q=${encodeURIComponent(`"${s.replace(/[.!?]$/, '')}"`)}`} target="_blank" rel="noopener noreferrer"><Icon name="search" /></a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
