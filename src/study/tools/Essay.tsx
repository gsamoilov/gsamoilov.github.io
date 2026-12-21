import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { findIssues, ISSUE_INFO, overlap, SAMPLE, searchableSentences, textStats, type IssueKind } from '../../lib/study';
import { useSaved } from '../store';
import { Field, Icon, IconBtn } from '../ui';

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
        <p>Counts and reading time, the words to avoid, and a check for anything copied from your sources.</p>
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
      <Review text={text} />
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

function Review({ text }: { text: string }) {
  const [hover, setHover] = useState<IssueKind | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const issues = useMemo(() => findIssues(text), [text]);
  // highlight without overlaps: an issue inside an earlier one is skipped, and isn't counted
  const parts: preact.ComponentChildren[] = [];
  const counts = Object.fromEntries(KINDS.map((k) => [k, 0])) as Record<IssueKind, number>;
  let at = 0;
  for (const i of issues) {
    if (i.start < at) continue;
    counts[i.kind]++;
    parts.push(text.slice(at, i.start));
    parts.push(
      <mark class={`k k-${i.kind}${hover && hover !== i.kind ? ' dim' : ''}`} title={ISSUE_INFO[i.kind].label} onMouseEnter={() => setHover(i.kind)} onMouseLeave={() => setHover(null)}>{text.slice(i.start, i.end)}</mark>,
    );
    at = i.end;
  }
  parts.push(text.slice(at));
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <h2>Words to avoid</h2>
        <p class="small">Hover over a category for an explanation and to step through each instance. These are guidelines; your teacher's instructions come first.</p>
      </div>
      <div class="kinds">
        {KINDS.map((k) => (
          <div class={`kind k-${k}${hover === k ? ' lit' : ''}${counts[k] ? '' : ' none'}`} tabIndex={0} onMouseEnter={() => setHover(k)} onMouseLeave={() => setHover(null)} onFocusIn={() => setHover(k)} onFocusOut={() => setHover(null)}>
            <span class="kind-top"><i class="sw" /><b>{ISSUE_INFO[k].label}</b><span class="num">{counts[k]}</span></span>
            <div class="pop">
              <p>{ISSUE_INFO[k].tip}</p>
              <Jump box={box} sel={`mark.k-${k}`} n={counts[k]} />
            </div>
          </div>
        ))}
      </div>
      {text.trim() ? <div ref={box} class="box review" style="margin-top:12px">{parts}</div> : <p class="empty">Write or paste your essay above.</p>}
    </section>
  );
}

function Plagiarism({ text }: { text: string }) {
  const [sources, setSources] = useSaved<string[]>('check-sources', ['']);
  const results = useMemo(() => sources.map((s) => (s.trim() ? overlap(text, s) : null)), [text, sources]);
  // every copied stretch, from any source, merged for highlighting
  const spans = results.flatMap((r) => r?.spans ?? []).sort((a, b) => a.start - b.start);
  const parts: preact.ComponentChildren[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.end <= at) continue;
    const from = Math.max(at, s.start);
    parts.push(text.slice(at, from), <mark class="copied">{text.slice(from, s.end)}</mark>);
    at = s.end;
  }
  parts.push(text.slice(at));
  const sentences = useMemo(() => searchableSentences(text), [text]);
  const box = useRef<HTMLDivElement>(null);
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <h2>Plagiarism check</h2>
        <p class="small">Paste the sources you used. Any run of six or more words copied word for word is highlighted, so you can quote or reword it.</p>
      </div>
      <div class="stack">
        {sources.map((s, i) => (
          <Field label={`Source ${i + 1}${results[i] ? ` · ${Math.round(results[i]!.share * 100)}% of your words match` : ''}`}>
            <div class="row nowrap" style="align-items:flex-start">
              <textarea rows={3} value={s} onInput={(e) => {
                const v = e.currentTarget.value;
                setSources((l) => l.map((x, j) => (j === i ? v : x)));
              }} placeholder="Paste the text of an article or page you used…" />
              {sources.length > 1 && <IconBtn icon="trash" label={`Remove source ${i + 1}`} onClick={() => setSources(sources.filter((_, j) => j !== i))} />}
            </div>
          </Field>
        ))}
        <div><button class="btn sm" onClick={() => setSources([...sources, ''])}><Icon name="plus" size={15} /> Source</button></div>
      </div>
      {text.trim() && sources.some((s) => s.trim()) && (
        <div class="stack tight" style="margin-top:16px">
          <div class="spread">
            <span class={spans.length ? 'bad' : 'good'}>{spans.length ? `${spans.length} passage${spans.length === 1 ? '' : 's'} copied word for word` : 'Nothing copied word for word'}</span>
            {spans.length > 0 && <Jump box={box} sel="mark.copied" n={parts.filter((x) => typeof x !== 'string').length} />}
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
