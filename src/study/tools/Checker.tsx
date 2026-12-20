import { useMemo } from 'preact/hooks';
import { overlap, searchableSentences } from '../../lib/study';
import { useSaved } from '../store';
import { Field, Icon } from '../ui';

export function Checker() {
  const [text, setText] = useSaved('essay', '');
  const [sources, setSources] = useSaved<string[]>('check-sources', ['']);
  const results = useMemo(() => sources.map((s) => (s.trim() ? overlap(text, s) : null)), [text, sources]);
  // every copied stretch, from any source, merged for highlighting
  const spans = results.flatMap((r) => r?.spans ?? []).sort((a, b) => a.start - b.start);
  const parts: preact.ComponentChildren[] = [];
  let at = 0;
  for (const s of spans) {
    if (s.end <= at) continue;
    const from = Math.max(at, s.start);
    parts.push(text.slice(at, from), <mark class="bad">{text.slice(from, s.end)}</mark>);
    at = s.end;
  }
  parts.push(text.slice(at));
  const sentences = useMemo(() => searchableSentences(text), [text]);

  return (
    <>
      <div class="head">
        <h1>Plagiarism checker</h1>
        <p>Paste your work and the sources you used. Any run of six or more words copied word for word is highlighted, so you can quote or reword it.</p>
      </div>
      <div class="cols">
        <Field label="Your work (shared with Word count)">
          <textarea class="essay" value={text} onInput={(e) => setText(e.currentTarget.value)} placeholder="Paste your essay…" />
        </Field>
        <div class="stack">
          {sources.map((s, i) => (
            <Field label={`Source ${i + 1}${results[i] ? ` · ${Math.round(results[i]!.share * 100)}% of your words match` : ''}`}>
              <div class="row nowrap" style="align-items:flex-start">
                <textarea rows={4} value={s} onInput={(e) => {
                  const v = e.currentTarget.value;
                  setSources((l) => l.map((x, j) => (j === i ? v : x)));
                }} placeholder="Paste the text of an article or page you used…" />
                {sources.length > 1 && <button class="icon-btn" aria-label={`Remove source ${i + 1}`} onClick={() => setSources(sources.filter((_, j) => j !== i))}><Icon name="trash" /></button>}
              </div>
            </Field>
          ))}
          <div><button class="btn sm" onClick={() => setSources([...sources, ''])}><Icon name="plus" size={15} /> Add a source</button></div>
        </div>
      </div>

      {text.trim() && sources.some((s) => s.trim()) && (
        <section>
          <div class="spread" style="margin-bottom:10px">
            <h2>Matches</h2>
            <span class={spans.length ? 'bad' : 'good'}>{spans.length ? `${spans.length} copied stretch${spans.length === 1 ? '' : 'es'}` : 'Nothing copied word for word'}</span>
          </div>
          <div class="box review">{parts}</div>
        </section>
      )}

      <section>
        <div class="head" style="margin-bottom:12px">
          <h2>Check online</h2>
          <p class="small">This page can't search the whole internet itself. Instead, search your longest sentences word for word: if a search finds the exact sentence somewhere else, check that you've cited it.</p>
        </div>
        {sentences.length === 0 ? <p class="empty">Sentences of eight words or more show up here.</p> : (
          <ul class="list">
            {sentences.map((s) => (
              <li>
                <span class="grow small">{s}</span>
                <a class="btn sm" href={`https://www.google.com/search?q=${encodeURIComponent(`"${s.replace(/[.!?]$/, '')}"`)}`} target="_blank" rel="noopener noreferrer">Search</a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
