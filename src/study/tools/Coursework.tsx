// Long pieces of work with a word limit: the Extended Essay, TOK and IAs.
import { useState } from 'preact/hooks';
import { COURSEWORK } from '../../lib/ib';
import { daysUntil, isoDay, textStats } from '../../lib/study';
import { get, uid, useSaved } from '../store';
import { SubjectSelect, useSubjectName } from '../subjects';
import { fmtDate, IconBtn, relDays } from '../ui';

const STAGES = ['Planning', 'Researching', 'Drafting', 'Feedback', 'Final version', 'Handed in'] as const;
export type Work = { id: string; kind: string; title: string; subject: string; words: string; limit: string; due: string; stage: string };
export const useWork = () => useSaved<Work[]>('coursework', []);
export const isDone = (w: Work) => w.stage === 'Handed in';

export function Coursework({ filter }: { filter: string }) {
  const [list, setList] = useWork();
  const [draft, setDraft] = useState({ kind: COURSEWORK[0][0], subject: filter, due: '' });
  const name = useSubjectName();
  const edit = (id: string, p: Partial<Work>) => setList((l) => l.map((w) => (w.id === id ? { ...w, ...p } : w)));
  const shown = list.filter((w) => !filter || w.subject === filter).sort((a, b) => +isDone(a) - +isDone(b) || (a.due || '9').localeCompare(b.due || '9'));
  const essay = () => textStats(get('essay', '')).words;
  return (
    <>
      <form class="add-row" onSubmit={(e) => {
        e.preventDefault();
        const limit = COURSEWORK.find(([k]) => k === draft.kind)![1];
        setList([...list, { id: uid(), ...draft, title: '', words: '', limit: limit ? String(limit) : '', stage: STAGES[0] }]);
      }}>
        <select value={draft.kind} aria-label="Kind of work" onChange={(e) => setDraft({ ...draft, kind: e.currentTarget.value })}>{COURSEWORK.map(([k, n]) => <option value={k}>{k}{n ? ` · ${n.toLocaleString('en')} words` : ''}</option>)}</select>
        <SubjectSelect value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} />
        <input type="date" value={draft.due} min={isoDay()} onInput={(e) => setDraft({ ...draft, due: e.currentTarget.value })} aria-label="Due date" />
        <IconBtn icon="plus" label="Add coursework" primary />
      </form>
      {shown.length === 0 ? <p class="empty">Track your Extended Essay, TOK and IAs here, each with its word limit.</p> : (
        <ul class="list" style="margin-top:16px">
          {shown.map((w) => {
            const words = +w.words || 0, limit = +w.limit || 0, n = w.due ? daysUntil(w.due) : null;
            return (
              <li class={`work${isDone(w) ? ' done-row' : ''}`}>
                <div class="spread">
                  <span class="small muted">{w.kind} {name(w.subject) && <span class="tag">{name(w.subject)}</span>}</span>
                  {w.due && <span class={`small ${!isDone(w) && n! <= 7 ? 'due-soon' : 'muted'}`}>{fmtDate(w.due)}{!isDone(w) && ` · ${relDays(n!)}`}</span>}
                </div>
                <div class="work-row">
                  <input value={w.title} placeholder="Title or research question" aria-label={`Title of your ${w.kind}`} onInput={(e) => edit(w.id, { title: e.currentTarget.value })} />
                  <select value={w.stage} aria-label="Stage" onChange={(e) => edit(w.id, { stage: e.currentTarget.value })}>{STAGES.map((s) => <option>{s}</option>)}</select>
                  <span class="row nowrap"><input type="number" min="0" value={w.words} placeholder="0" aria-label="Words so far" onInput={(e) => edit(w.id, { words: e.currentTarget.value })} /><span class="muted">/</span><input type="number" min="0" value={w.limit} placeholder="limit" aria-label="Word limit" onInput={(e) => edit(w.id, { limit: e.currentTarget.value })} /></span>
                  <span class="row nowrap" style="gap:0">
                    <IconBtn icon="essay" label="Use the word count from the Essay page" disabled={!get('essay', '').trim()} onClick={() => edit(w.id, { words: String(essay()) })} />
                    <IconBtn icon="trash" label={`Delete ${w.title || w.kind}`} onClick={() => confirm(`Delete “${w.title || w.kind}”?`) && setList(list.filter((x) => x.id !== w.id))} />
                  </span>
                </div>
                {limit > 0 && (
                  <>
                    <div class={`progress${words > limit ? ' over' : ''}`}><i style={{ width: `${Math.min(100, (words / limit) * 100)}%` }} /></div>
                    <span class={`small ${words > limit ? 'bad' : 'muted'}`}>{words > limit ? `${(words - limit).toLocaleString('en')} words over. Examiners stop reading at the limit.` : `${(limit - words).toLocaleString('en')} words left`}</span>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <p class="small muted" style="margin-top:12px">Limits are for current IB guides. Check yours: they change, and so does what counts towards them.</p>
    </>
  );
}
