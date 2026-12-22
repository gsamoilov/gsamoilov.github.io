import { useEffect, useState } from 'preact/hooks';
import { daysUntil, isoDay, parseCards, studyPlan } from '../../lib/study';
import { uid, useSaved } from '../store';
import { ManageSubjects, SubjectFilter, SubjectSelect, useSubjectName } from '../subjects';
import { Field, fmtDate, Icon, IconBtn, relDays, Tabs } from '../ui';
import { Coursework, useWork } from './Coursework';
import { Timetable } from './Timetable';

export type Deadline = { id: string; title: string; subject: string; due: string; done: boolean };
export type Exam = { id: string; name: string; subject: string; date: string; topics: string; from?: string }; // from: the day its study plan starts
type Link = { id: string; title: string; url: string; subject: string };

export function Planner() {
  const [tab, setTab] = useSaved<'deadlines' | 'exams' | 'coursework' | 'timetable' | 'materials'>('plan-tab', 'deadlines');
  const [filter, setFilter] = useState('');
  const [deadlines] = useSaved<Deadline[]>('deadlines', []);
  const [exams] = useSaved<Exam[]>('exams', []);
  const [links] = useSaved<Link[]>('links', []);
  const [work] = useWork();
  const used = [...deadlines, ...exams, ...links, ...work].map((x) => x.subject);
  return (
    <>
      <div class="head">
        <h1>Planner</h1>
        <p>Deadlines, exam countdowns with a study plan, coursework with word limits, your weekly timetable, and your links and decks, grouped by subject.</p>
      </div>
      <div class="stack" style="gap:16px">
        <Tabs label="Planner" value={tab} onChange={setTab} options={[['deadlines', 'Deadlines'], ['exams', 'Exams'], ['coursework', 'Coursework'], ['timetable', 'Timetable'], ['materials', 'Materials']]} />
        {tab !== 'timetable' && <SubjectFilter value={filter} onChange={setFilter} used={used} />}
      </div>
      <div style="margin-top:20px">
        {tab === 'deadlines' && <Deadlines filter={filter} />}
        {tab === 'exams' && <Exams filter={filter} />}
        {tab === 'coursework' && <Coursework filter={filter} />}
        {tab === 'timetable' && <Timetable />}
        {tab === 'materials' && <Materials filter={filter} />}
      </div>
      <div class="gap-top"><ManageSubjects /></div>
    </>
  );
}

export function Deadlines({ filter }: { filter: string }) {
  const [list, setList] = useSaved<Deadline[]>('deadlines', []);
  const [draft, setDraft] = useState({ title: '', subject: filter, due: '' });
  const name = useSubjectName();
  const shown = list.filter((d) => !filter || d.subject === filter).sort((a, b) => +a.done - +b.done || a.due.localeCompare(b.due));
  return (
    <>
      <form class="add-row" onSubmit={(e) => {
        e.preventDefault();
        if (!draft.title.trim() || !draft.due) return;
        setList([...list, { id: uid(), ...draft, title: draft.title.trim(), done: false }]);
        setDraft({ ...draft, title: '' });
      }}>
        <input value={draft.title} onInput={(e) => setDraft({ ...draft, title: e.currentTarget.value })} placeholder="Assignment, e.g. History essay" aria-label="Assignment" />
        <SubjectSelect value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} />
        <input type="date" value={draft.due} min={isoDay()} onInput={(e) => setDraft({ ...draft, due: e.currentTarget.value })} aria-label="Due date" />
        <IconBtn icon="plus" label="Add deadline" primary disabled={!draft.title.trim() || !draft.due} />
      </form>
      {shown.length === 0 ? <p class="empty">Nothing due. Add an assignment above.</p> : (
        <ul class="list" style="margin-top:16px">
          {shown.map((d) => {
            const n = daysUntil(d.due);
            return (
              <li class={d.done ? 'done-row' : ''}>
                <input type="checkbox" checked={d.done} aria-label={`Done: ${d.title}`} onChange={() => setList(list.map((x) => (x.id === d.id ? { ...x, done: !x.done } : x)))} />
                <span class="grow">{d.title} {name(d.subject) && <span class="tag">{name(d.subject)}</span>}<small>{fmtDate(d.due)}</small></span>
                {!d.done && <span class={`small ${n <= 1 ? 'due-soon' : 'muted'}`}>{n < 0 ? `overdue by ${-n} day${n === -1 ? '' : 's'}` : relDays(n)}</span>}
                <button class="icon-btn" aria-label={`Delete ${d.title}`} onClick={() => setList(list.filter((x) => x.id !== d.id))}><Icon name="trash" /></button>
              </li>
            );
          })}
        </ul>
      )}
      {list.some((d) => d.done) && <button class="btn sm" style="margin-top:12px" onClick={() => setList(list.filter((d) => !d.done))}><Icon name="erase" size={15} /> Clear finished</button>}
    </>
  );
}

function Exams({ filter }: { filter: string }) {
  const [list, setList] = useSaved<Exam[]>('exams', []);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState({ name: '', subject: filter, date: '', topics: '' });
  const [adding, setAdding] = useState(list.length === 0);
  const name = useSubjectName();
  const shown = list.filter((e) => !filter || e.subject === filter).sort((a, b) => a.date.localeCompare(b.date));
  const upcoming = shown.filter((e) => daysUntil(e.date) >= 0), past = shown.filter((e) => daysUntil(e.date) < 0);
  const edit = (id: string, p: Partial<Exam>) => setList(list.map((x) => (x.id === id ? { ...x, ...p } : x)));
  // exams from before plans had a start date begin today
  useEffect(() => {
    if (list.some((x) => !x.from)) setList(list.map((x) => ({ ...x, from: x.from ?? isoDay() })));
  }, []);
  return (
    <>
      {!adding ? <button class="btn" onClick={() => setAdding(true)}><Icon name="plus" size={15} /> Add exam</button> : (
      <form class="box stack" onSubmit={(e) => {
        e.preventDefault();
        if (!draft.name.trim() || !draft.date) return;
        const ex = { id: uid(), ...draft, name: draft.name.trim(), from: isoDay() };
        setList([...list, ex]);
        setDraft({ name: '', subject: filter, date: '', topics: '' });
        setOpen(ex.id);
        setAdding(false);
      }}>
        <div class="fields">
          <Field label="Exam"><input value={draft.name} onInput={(e) => setDraft({ ...draft, name: e.currentTarget.value })} placeholder="Biology paper 1" /></Field>
          <Field label="Subject"><SubjectSelect value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} /></Field>
          <Field label="Date"><input type="date" min={isoDay()} value={draft.date} onInput={(e) => setDraft({ ...draft, date: e.currentTarget.value })} /></Field>
        </div>
        <Field label="Topics to revise, one per line (for your study plan)">
          <textarea rows={3} value={draft.topics} onInput={(e) => setDraft({ ...draft, topics: e.currentTarget.value })} placeholder={'Cells\nEnzymes\nGenetics'} />
        </Field>
        <div class="row">
          <button class="btn primary" disabled={!draft.name.trim() || !draft.date}><Icon name="plus" size={15} /> Add exam</button>
          {list.length > 0 && <button type="button" class="btn" onClick={() => setAdding(false)}>Cancel</button>}
        </div>
      </form>
      )}
      {upcoming.length === 0 && <p class="empty">No upcoming exams.</p>}
      <ul class="list" style="margin-top:16px">
        {upcoming.map((ex) => {
          const n = daysUntil(ex.date);
          const topics = ex.topics.split('\n').map((t) => t.trim()).filter(Boolean);
          const plan = studyPlan(topics, ex.date, new Date(`${ex.from ?? isoDay()}T12:00:00`)).filter((p) => p.date >= isoDay());
          return (
            <li style="display:block">
              <div class="row nowrap">
                <div class="grow">
                  <b>{ex.name}</b> {name(ex.subject) && <span class="tag">{name(ex.subject)}</span>}
                  <small>{fmtDate(ex.date)}</small>
                </div>
                <span class={`num ${n <= 2 ? 'due-soon' : ''}`} style="font-size:1.3rem;font-weight:600">{n === 0 ? 'Today' : `${n} day${n === 1 ? '' : 's'}`}</span>
                <button class="btn sm" aria-expanded={open === ex.id} onClick={() => setOpen(open === ex.id ? null : ex.id)}>{open === ex.id ? 'Hide plan' : 'Study plan'}</button>
                <button class="icon-btn" aria-label={`Delete ${ex.name}`} onClick={() => confirm(`Delete “${ex.name}”?`) && setList(list.filter((x) => x.id !== ex.id))}><Icon name="trash" /></button>
              </div>
              {open === ex.id && (
                <div class="cols" style="margin-top:14px">
                  <Field label="Topics, one per line">
                    <textarea rows={6} value={ex.topics} onInput={(e) => edit(ex.id, { topics: e.currentTarget.value })} />
                  </Field>
                  <div style="max-height:440px;overflow-y:auto">
                    {plan.length > 0 && <div class="spread small muted"><span>Each topic comes back after 1, 3, 7, then every 14 days.</span>{ex.from !== isoDay() && <IconBtn icon="reset" label="Start the plan again from today" onClick={() => edit(ex.id, { from: isoDay() })} />}</div>}
                    {plan.length === 0 ? <p class="empty">{n === 0 ? 'It’s today. Good luck!' : 'Add topics to get a day-by-day plan.'}</p> : plan.map((p) => (
                      <div class="plan-day"><span class="muted">{daysUntil(p.date) === 0 ? 'Today' : fmtDate(p.date)}</span><span>{p.topics.length > 0 && <b>{p.topics.join(', ')}</b>}{p.again.length > 0 && <span class="muted">{p.topics.length ? ' · again: ' : 'Again: '}{p.again.join(', ')}</span>}</span></div>
                    ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {past.length > 0 && (
        <details class="gap-top">
          <summary class="small muted" style="cursor:pointer">Past exams · {past.length}</summary>
          <ul class="list" style="margin-top:8px">
            {past.map((ex) => <li><span class="grow">{ex.name}<small>{fmtDate(ex.date)}</small></span><button class="icon-btn" aria-label={`Delete ${ex.name}`} onClick={() => setList(list.filter((x) => x.id !== ex.id))}><Icon name="trash" /></button></li>)}
          </ul>
        </details>
      )}
    </>
  );
}

function Materials({ filter }: { filter: string }) {
  const [links, setLinks] = useSaved<Link[]>('links', []);
  const [decks] = useSaved<{ id: string; name: string; subject: string; cards: string }[]>('decks', []);
  const [draft, setDraft] = useState({ url: '', title: '', subject: filter });
  const name = useSubjectName();
  const subjects = [...new Set([...links, ...decks].filter((x) => !filter || x.subject === filter).map((x) => x.subject))].sort((a, b) => (!a ? 1 : !b ? -1 : name(a).localeCompare(name(b))));
  return (
    <>
      <form class="row" onSubmit={(e) => {
        e.preventDefault();
        let url = draft.url.trim();
        if (!url) return;
        if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
        try {
          new URL(url);
        } catch {
          return;
        }
        setLinks([...links, { id: uid(), url, title: draft.title.trim() || url.replace(/^https?:\/\/(www\.)?/, ''), subject: draft.subject }]);
        setDraft({ ...draft, url: '', title: '' });
      }}>
        <input style="flex:2 1 220px" value={draft.url} onInput={(e) => setDraft({ ...draft, url: e.currentTarget.value })} placeholder="Link" aria-label="Link" />
        <input style="flex:2 1 180px" value={draft.title} onInput={(e) => setDraft({ ...draft, title: e.currentTarget.value })} placeholder="Name (optional)" aria-label="Name" />
        <div style="flex:1 1 140px"><SubjectSelect value={draft.subject} onChange={(subject) => setDraft({ ...draft, subject })} /></div>
        <button class="btn primary" disabled={!draft.url.trim()}><Icon name="plus" size={15} /> Save link</button>
      </form>
      {subjects.length === 0 && <p class="empty">Save links here. Flashcard decks show up here too, by subject.</p>}
      {subjects.map((s) => (
        <section style="margin-top:22px">
          <h3 class="muted small" style="margin-bottom:6px">{name(s) || 'No subject'}</h3>
          <ul class="list">
            {decks.filter((d) => d.subject === s).map((d) => (
              <li><Icon name="cards" /><a class="grow" href="#cards">{d.name}<small>Flashcards · {parseCards(d.cards).length} cards</small></a></li>
            ))}
            {links.filter((l) => l.subject === s).map((l) => (
              <li>
                <Icon name="link" />
                <a class="grow" href={l.url} target="_blank" rel="noopener noreferrer">{l.title}<small>{l.url.replace(/^https?:\/\/(www\.)?/, '')}</small></a>
                <button class="icon-btn" aria-label={`Delete ${l.title}`} onClick={() => setLinks(links.filter((x) => x.id !== l.id))}><Icon name="trash" /></button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
