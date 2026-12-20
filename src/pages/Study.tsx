// /study: tools for students. Not linked from anywhere and not indexed; everything stays in this browser.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useTitle } from '../lib/useAsync';
import { askConfirm } from '../components/Dialog';
import { SAMPLE, cite, emptySource, gpa, GRADE_POINTS, lookup, neededOnFinal, parseCards, segHtml, segText, textStats, type Source, type SourceType, type Style } from '../lib/study';

function useStored<T>(key: string, initial: T) {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(`study:${key}`);
      return s ? JSON.parse(s) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`study:${key}`, JSON.stringify(v));
    } catch { /* storage full or blocked: the tool still works, it just won't remember */ }
  }, [key, v]);
  return [v, setV] as const;
}

const TABS = [
  { id: 'cite', label: 'Citations' },
  { id: 'words', label: 'Word count' },
  { id: 'grades', label: 'Grades' },
  { id: 'focus', label: 'Focus timer' },
  { id: 'cards', label: 'Flashcards' },
] as const;
type Tab = (typeof TABS)[number]['id'];

export function Study() {
  useTitle('Study');
  const [tab, setTab] = useStored<Tab>('tab', 'cite');
  useEffect(() => {
    const m = document.createElement('meta');
    m.name = 'robots';
    m.content = 'noindex, nofollow';
    document.head.appendChild(m);
    return () => m.remove();
  }, []);
  return (
    <div class="wrap study">
      <p class="eyebrow">For students</p>
      <h1>Study tools</h1>
      <div class="seg study-tabs" role="tablist" aria-label="Tools">
        {TABS.map((t) => <button type="button" role="tab" aria-selected={tab === t.id} aria-checked={tab === t.id} onClick={() => setTab(t.id)}>{t.label}</button>)}
      </div>
      <section class="card study-panel" role="tabpanel">
        {tab === 'cite' && <Cite />}
        {tab === 'words' && <Words />}
        {tab === 'grades' && <Grades />}
        {tab === 'focus' && <Focus />}
        {tab === 'cards' && <Cards />}
      </section>
      <p class="muted study-note">Everything here stays in your browser. Always double-check citations against your teacher's style guide.</p>
    </div>
  );
}

async function copy(text: string, html?: string) {
  try {
    if (html && 'ClipboardItem' in window) {
      await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([text], { type: 'text/plain' }), 'text/html': new Blob([html], { type: 'text/html' }) })]);
    } else await navigator.clipboard.writeText(text);
    dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: 'Copied' } }));
  } catch {
    dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: "Couldn't copy", body: 'Select the text and copy it yourself.' } }));
  }
}

const FIELDS: Record<SourceType, [keyof Source, string][]> = {
  article: [['title', 'Article title'], ['container', 'Journal'], ['year', 'Year'], ['volume', 'Volume'], ['issue', 'Issue'], ['pages', 'Pages'], ['doi', 'DOI'], ['url', 'URL (if no DOI)']],
  book: [['title', 'Title'], ['publisher', 'Publisher'], ['year', 'Year'], ['doi', 'DOI'], ['url', 'URL']],
  website: [['title', 'Page title'], ['container', 'Website name'], ['publisher', 'Publisher (if different)'], ['year', 'Year published'], ['url', 'URL'], ['accessed', 'Date accessed']],
};

function Cite() {
  const [style, setStyle] = useStored<Style>('style', 'apa');
  const [src, setSrc] = useState<Source>(emptySource());
  const [list, setList] = useStored<Source[]>('sources', []);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof Source, v: string) => setSrc({ ...src, [k]: v });
  const find = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      setSrc(await lookup(q));
    } catch (x) {
      setErr(x instanceof TypeError ? "Couldn't reach the lookup service." : (x as Error).message);
    }
    setBusy(false);
  };
  const segs = cite(src, style);
  const sorted = useMemo(() => list.map((s, i) => ({ i, c: cite(s, style) })).sort((a, b) => segText(a.c).localeCompare(segText(b.c))), [list, style]);

  return (
    <div class="study-grid">
      <div class="study-col">
        <form class="study-row" onSubmit={find}>
          <input class="text-input" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Paste a DOI, ISBN or link" aria-label="DOI, ISBN or link" />
          <button class="btn btn-primary" disabled={busy || !q.trim()}>{busy ? 'Looking…' : 'Look up'}</button>
        </form>
        {err && <p class="study-err">{err}</p>}
        <div class="seg" role="radiogroup" aria-label="Source type">
          {(['article', 'book', 'website'] as const).map((t) => <button type="button" role="radio" aria-checked={src.type === t} onClick={() => set('type', t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
        </div>
        <label class="study-field">
          <span>Authors, one per line</span>
          <textarea class="notes study-authors" value={src.authors} onInput={(e) => set('authors', e.currentTarget.value)} placeholder={'Jane Smith\nDoe, John'} />
        </label>
        {FIELDS[src.type].map(([k, label]) => (
          <label class="study-field">
            <span>{label}</span>
            {k === 'accessed'
              ? <input class="text-input" type="date" value={src[k]} onInput={(e) => set(k, e.currentTarget.value)} />
              : <input class="text-input" value={src[k]} onInput={(e) => set(k, e.currentTarget.value)} />}
          </label>
        ))}
      </div>
      <div class="study-col">
        <div class="seg" role="radiogroup" aria-label="Citation style">
          {(['apa', 'mla', 'chicago'] as const).map((s) => <button type="button" role="radio" aria-checked={style === s} onClick={() => setStyle(s)}>{{ apa: 'APA 7', mla: 'MLA 9', chicago: 'Chicago 18' }[s]}</button>)}
        </div>
        <p class="study-cite">{segs.map((s) => (s.i ? <i>{s.t}</i> : s.t))}</p>
        <div class="study-row">
          <button class="btn btn-ghost btn-sm" onClick={() => copy(segText(segs), segHtml(segs))}>Copy</button>
          <button class="btn btn-primary btn-sm" disabled={!src.title.trim()} onClick={() => (setList([...list, src]), setSrc(emptySource(src.type)), setQ(''))}>Add to bibliography</button>
          <button class="btn btn-ghost btn-sm" onClick={() => setSrc(emptySource(src.type))}>Clear</button>
        </div>
        <h2 class="study-h2">Bibliography ({list.length})</h2>
        {list.length === 0 ? <p class="muted">Sources you add show up here, sorted A–Z.</p> : (
          <>
            <ol class="study-bib">
              {sorted.map(({ i, c }) => {
                return (
                  <li>
                    <span>{c.map((s) => (s.i ? <i>{s.t}</i> : s.t))}</span>
                    <button class="btn btn-ghost btn-sm" aria-label="Edit" onClick={() => (setSrc(list[i]), setList(list.filter((_, j) => j !== i)))}>Edit</button>
                    <button class="btn btn-ghost btn-sm" aria-label="Remove" onClick={() => setList(list.filter((_, j) => j !== i))}>✕</button>
                  </li>
                );
              })}
            </ol>
            <div class="study-row">
              <button class="btn btn-ghost btn-sm" onClick={() => copy(sorted.map((x) => segText(x.c)).join('\n\n'), sorted.map((x) => `<p>${segHtml(x.c)}</p>`).join(''))}>Copy all</button>
              <button class="btn btn-ghost btn-sm" onClick={async () => (await askConfirm('Remove every source?', { ok: 'Remove', danger: true })) && setList([])}>Clear all</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

const mins = (m: number) => (m < 1 ? `${Math.round(m * 60)} sec` : `${Math.round(m)} min`);
function Words() {
  const [text, setText] = useStored('text', '');
  const [wpm, setWpm] = useStored('wpm', 238);
  const s = textStats(text, wpm);
  const ease = s.ease >= 70 ? 'easy' : s.ease >= 50 ? 'fairly hard' : s.ease >= 30 ? 'hard' : 'very hard';
  return (
    <div class="study-col">
      <textarea class="notes study-text" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Paste or type your essay…" aria-label="Your text" />
      <div class="study-stats">
        <div class="study-stat"><b>{s.words}</b><span>words</span></div>
        <div class="study-stat study-read">
          <b>{mins(s.readMin)}</b>
          <span>to read at{' '}
            <input class="study-wpm" type="number" min="50" max="1500" value={wpm} aria-label="Your reading speed, words per minute" onChange={(e) => setWpm(Math.min(1500, Math.max(50, Math.round(+e.currentTarget.value) || 238)))} />{' '}
            words/min
          </span>
        </div>
        {[[s.chars, 'characters'], [s.charsNoSpaces, 'without spaces'], [s.sentences, 'sentences'], [s.paragraphs, 'paragraphs'], [mins(s.speakMin), 'to say aloud'], [s.words ? (s.grade > 16 ? 'college+' : `grade ${s.grade}`) : '–', `reading level${s.words ? ` (${ease})` : ''}`]].map(([v, l]) => (
          <div class="study-stat"><b>{v}</b><span>{l}</span></div>
        ))}
      </div>
      <SpeedTest onResult={setWpm} />
    </div>
  );
}

// read a 100-word paragraph against the clock; the result becomes the speed used for "time to read"
function SpeedTest({ onResult }: { onResult: (wpm: number) => void }) {
  const [start, setStart] = useState<number | null>(null);
  const [result, setResult] = useState<number | null>(null);
  const [, tick] = useState(0);
  useEffect(() => {
    if (start === null) return;
    const t = setInterval(() => tick((n) => n + 1), 100);
    return () => clearInterval(t);
  }, [start]);
  const stop = () => {
    const w = Math.round(100 / ((Date.now() - start!) / 60000));
    setStart(null);
    setResult(w);
    // under ~6 seconds for 100 words is a mis-tap or a skim: show it, but keep the old speed
    if (w <= 1000) onResult(w);
  };
  const secs = start ? ((Date.now() - start) / 1000).toFixed(1) : null;
  return (
    <div class="study-speed">
      <div class="study-row">
        <b>How fast do you read?</b>
        {start === null
          ? <button class="btn btn-primary btn-sm" onClick={() => (setResult(null), setStart(Date.now()))}>{result ? 'Try again' : 'Start reading test'}</button>
          : <button class="btn btn-primary btn-sm" onClick={stop}>Done reading ({secs}s)</button>}
      </div>
      {start !== null
        ? <p class="study-sample">{SAMPLE}</p>
        : result
          ? <p>You read at <b>{result} words per minute</b>. {result < 150 ? 'A careful pace.' : result < 300 ? 'About average for students.' : result < 450 ? 'Faster than most.' : result <= 1000 ? "That's very fast. Did you skim?" : "That's too fast to be real, so your speed wasn't changed. Try again?"}{result <= 1000 && ' Reading times above now use this speed.'}</p>
          : <p class="muted">Press start, read the 100-word paragraph at your normal pace, then press done. The paragraph stays hidden until you start.</p>}
    </div>
  );
}

function Grades() {
  const [rows, setRows] = useStored<{ name: string; grade: string; credits: number }[]>('gpa', [{ name: '', grade: '', credits: 3 }]);
  const [fin, setFin] = useStored('final', { current: '', weight: '', target: '' });
  const g = gpa(rows);
  const need = fin.current && fin.weight && fin.target ? neededOnFinal(+fin.current, +fin.weight, +fin.target) : null;
  const edit = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div class="study-grid">
      <div class="study-col">
        <h2 class="study-h2">GPA</h2>
        {rows.map((r, i) => (
          <div class="study-row">
            <input class="text-input" value={r.name} onInput={(e) => edit(i, { name: e.currentTarget.value })} placeholder="Class" aria-label="Class" />
            <select class="text-input study-small" value={r.grade} onChange={(e) => edit(i, { grade: e.currentTarget.value })} aria-label="Grade">
              <option value="">Grade</option>
              {Object.keys(GRADE_POINTS).map((k) => <option>{k}</option>)}
            </select>
            <input class="text-input study-small" type="number" min="0" step="0.5" value={r.credits} onInput={(e) => edit(i, { credits: +e.currentTarget.value })} aria-label="Credits" />
            <button class="btn btn-ghost btn-sm" aria-label="Remove class" onClick={() => setRows(rows.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
        <div class="study-row">
          <button class="btn btn-ghost btn-sm" onClick={() => setRows([...rows, { name: '', grade: '', credits: 3 }])}>Add class</button>
        </div>
        <p class="study-big">{g === null ? 'Pick grades to see your GPA' : <>GPA <b>{g.toFixed(2)}</b> / 4.0</>}</p>
      </div>
      <div class="study-col">
        <h2 class="study-h2">What do I need on the final?</h2>
        {([['current', 'My grade now (%)'], ['weight', 'Final is worth (%)'], ['target', 'Grade I want (%)']] as const).map(([k, l]) => (
          <label class="study-field">
            <span>{l}</span>
            <input class="text-input" type="number" value={fin[k]} onInput={(e) => setFin({ ...fin, [k]: e.currentTarget.value })} />
          </label>
        ))}
        <p class="study-big">
          {need === null ? 'Fill in all three' : need <= 0 ? "You've already got it, even with a 0." : need > 100 ? <>You'd need <b>{need.toFixed(1)}%</b>, so not possible without extra credit.</> : <>You need <b>{need.toFixed(1)}%</b> on the final.</>}
        </p>
      </div>
    </div>
  );
}

function Focus() {
  const [len, setLen] = useStored('focusLen', { work: 25, rest: 5 });
  const [mode, setMode] = useState<'work' | 'rest'>('work');
  const [endAt, setEndAt] = useState<number | null>(null);
  const [left, setLeft] = useState(len.work * 60);
  const [done, setDone] = useStored('focusDone', 0);
  useEffect(() => {
    if (endAt === null) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((endAt - Date.now()) / 1000));
      setLeft(s);
      if (s > 0) return;
      // time's up: switch to the other phase and wait for a tap
      const next = mode === 'work' ? 'rest' : 'work';
      if (mode === 'work') setDone((n) => n + 1);
      setMode(next);
      setEndAt(null);
      setLeft(len[next] * 60);
      dispatchEvent(new CustomEvent('samoilov:toast', { detail: { title: next === 'rest' ? 'Break time' : 'Back to work' } }));
    }, 250);
    return () => clearInterval(t);
  }, [endAt, mode]);
  useEffect(() => {
    document.title = endAt ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · ${mode === 'work' ? 'Focus' : 'Break'}` : 'Study · samoilov.org';
  }, [left, endAt]);
  useEffect(() => () => void (document.title = 'Study · samoilov.org'), []);
  const reset = (m = mode) => (setEndAt(null), setMode(m), setLeft(len[m] * 60));
  return (
    <div class="study-col study-center">
      <div class="seg" role="radiogroup" aria-label="Phase">
        <button type="button" role="radio" aria-checked={mode === 'work'} onClick={() => reset('work')}>Focus</button>
        <button type="button" role="radio" aria-checked={mode === 'rest'} onClick={() => reset('rest')}>Break</button>
      </div>
      <p class="study-clock" aria-live="off">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
      <div class="study-row">
        <button class="btn btn-primary" onClick={() => setEndAt(endAt ? null : Date.now() + left * 1000)}>{endAt ? 'Pause' : 'Start'}</button>
        <button class="btn btn-ghost" onClick={() => reset()}>Reset</button>
      </div>
      <div class="study-row">
        {(['work', 'rest'] as const).map((k) => (
          <label class="study-field study-small">
            <span>{k === 'work' ? 'Focus' : 'Break'} (min)</span>
            <input class="text-input" type="number" min="1" max="180" value={len[k]} onInput={(e) => {
              const v = Math.min(180, Math.max(1, +e.currentTarget.value || 1));
              setLen({ ...len, [k]: v });
              if (k === mode && !endAt) setLeft(v * 60);
            }} />
          </label>
        ))}
      </div>
      <p class="muted">{done} focus session{done === 1 ? '' : 's'} done{done ? <> · <button class="btn btn-ghost btn-sm" onClick={() => setDone(0)}>reset</button></> : null}</p>
    </div>
  );
}

function Cards() {
  const [raw, setRaw] = useStored('cards', '');
  const cards = useMemo(() => parseCards(raw), [raw]);
  const [order, setOrder] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const deck = order.length === cards.length ? order : cards.map((_, i) => i);
  const card = cards[deck[at % Math.max(1, deck.length)]];
  const go = (d: number) => (setAt((at + d + deck.length) % deck.length), setFlipped(false));
  return (
    <div class="study-grid">
      <label class="study-field study-col">
        <span>One card per line: <code>term - definition</code></span>
        <textarea class="notes study-text" value={raw} onInput={(e) => (setRaw(e.currentTarget.value), setOrder([]), setAt(0))} placeholder={'mitosis - cell division into two identical cells\nphotosynthesis - light → chemical energy'} />
      </label>
      <div class="study-col study-center">
        {card ? (
          <>
            <button class="card study-flash" onClick={() => setFlipped(!flipped)} aria-label={flipped ? 'Show term' : 'Show definition'}>
              <span class="muted">{flipped ? 'Definition' : 'Term'}</span>
              <b>{flipped ? card.back : card.front}</b>
            </button>
            <p class="muted">{(at % deck.length) + 1} / {deck.length} · tap the card to flip</p>
            <div class="study-row">
              <button class="btn btn-ghost" onClick={() => go(-1)}>Back</button>
              <button class="btn btn-primary" onClick={() => go(1)}>Next</button>
              <button class="btn btn-ghost" onClick={() => (setOrder(cards.map((_, i) => i).sort(() => Math.random() - 0.5)), setAt(0), setFlipped(false))}>Shuffle</button>
            </div>
          </>
        ) : <p class="muted">Write some cards on the left to start.</p>}
      </div>
    </div>
  );
}
