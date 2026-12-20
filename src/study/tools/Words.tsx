import { useEffect, useMemo, useState } from 'preact/hooks';
import { findIssues, ISSUE_INFO, SAMPLE, textStats, type IssueKind } from '../../lib/study';
import { useSaved } from '../store';

const mins = (m: number) => (m < 1 ? `${Math.round(m * 60)} s` : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`);

export function Words() {
  const [text, setText] = useSaved('essay', '');
  const [wpm, setWpm] = useSaved('wpm', 238);
  const [testing, setTesting] = useState(false);
  const s = textStats(text, wpm);
  const level = s.ease >= 70 ? 'easy' : s.ease >= 50 ? 'fairly hard' : s.ease >= 30 ? 'hard' : 'very hard';
  return (
    <>
      <div class="head">
        <h1>Word count</h1>
        <p>Counts, reading time at your own speed, and the words to avoid in an essay.</p>
      </div>
      <textarea class="essay" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Paste or type your essay…" aria-label="Your essay" />
      <div class="stats" style="margin-top:12px">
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
        <button class="btn primary" onClick={() => setTesting(true)}>Take the reading test</button>
      </div>
      {testing && <ReadingTest onClose={() => setTesting(false)} onResult={setWpm} />}
      <Review text={text} />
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
        <button class="btn sm" onClick={onClose}>Close <kbd>Esc</kbd></button>
      </div>
      {result !== null ? (
        <div class="stack" style="margin:auto;text-align:center;justify-items:center">
          <p class="big">{result} wpm</p>
          <p class="muted" style="max-width:32em">
            {result < 150 ? 'A careful pace.' : result < 300 ? 'About average for students.' : result < 450 ? 'Faster than most.' : result <= 1000 ? 'Very fast. Did you skim?' : 'Too fast to be real, so your speed wasn’t changed.'}
            {result <= 1000 && ' Reading times now use this speed.'}
          </p>
          <div class="row"><button class="btn" onClick={go}>Try again</button><button class="btn primary" onClick={onClose}>Done</button></div>
        </div>
      ) : (
        <p class={`sample${running ? '' : ' hidden'}`} aria-hidden={!running}>{SAMPLE}</p>
      )}
      {result === null && (
        <div class="row" style="justify-content:center">
          <button class="btn primary" onClick={go}>{running ? 'I’m done' : 'Start'}</button>
          <span class="muted small">or press <kbd>Space</kbd>{running ? ' when you finish reading' : ' to start. The paragraph appears when the clock starts.'}</span>
        </div>
      )}
    </div>
  );
}

const KINDS = Object.keys(ISSUE_INFO) as IssueKind[];
function Review({ text }: { text: string }) {
  const [off, setOff] = useSaved<IssueKind[]>('review-off', ['person']);
  const issues = useMemo(() => findIssues(text), [text]);
  const shown = issues.filter((i) => !off.includes(i.kind));
  const counts = Object.fromEntries(KINDS.map((k) => [k, issues.filter((i) => i.kind === k).length]));
  // highlight without overlaps: an issue inside an earlier one is skipped
  const parts: preact.ComponentChildren[] = [];
  let at = 0;
  for (const i of shown) {
    if (i.start < at) continue;
    parts.push(text.slice(at, i.start));
    parts.push(<mark class={i.kind === 'long' || i.kind === 'passive' ? '' : 'bad'} title={`${ISSUE_INFO[i.kind].label}: ${ISSUE_INFO[i.kind].tip}`}>{text.slice(i.start, i.end)}</mark>);
    at = i.end;
  }
  parts.push(text.slice(at));
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <h2>Words to avoid</h2>
        <p class="small">Hover a highlight for a tip. Turn kinds on and off below. These are suggestions, not rules.</p>
      </div>
      <div class="legend">
        {KINDS.map((k) => (
          <button class={off.includes(k) ? '' : 'on'} aria-pressed={!off.includes(k)} title={ISSUE_INFO[k].tip} onClick={() => setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k])}>
            {ISSUE_INFO[k].label} <span class="num">{counts[k]}</span>
          </button>
        ))}
      </div>
      {text.trim() ? <div class="box review" style="margin-top:12px">{parts}</div> : <p class="empty">Write or paste something above.</p>}
    </section>
  );
}
