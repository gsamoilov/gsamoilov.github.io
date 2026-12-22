import { useState } from 'preact/hooks';
import { daysUntil, dueCards, parseCards } from '../../lib/study';
import { useAuth } from '../../lib/auth';
import { SYSTEMS, useProfile } from '../profile';
import { set, useSaved } from '../store';
import { useSubjectName, useSubjects } from '../subjects';
import { Field, fmtDate, Icon, IconBtn, relDays, Tabs } from '../ui';
import { useReviews, type Deck } from './Cards';
import { isDone, useWork } from './Coursework';
import { Result } from './Grades';
import type { Deadline, Exam } from './Planner';
import { Free, LessonBody, lessonsOn, tint, useLessons, useLook, withFree } from './Timetable';

/** A section title that opens the page where its info is edited. */
const Title = ({ href, tab, children }: { href: string; tab?: string; children: string }) => (
  <a class="title-link" href={href} onClick={() => tab && set('plan-tab', tab)}><h2>{children}</h2><Icon name="next" size={16} /></a>
);

/** Week N of M, from the term's first and last day. */
export function termProgress(start: string, end: string, now = new Date()) {
  if (!start || !end || end < start) return null;
  const total = Math.max(1, Math.ceil((daysUntil(end, now) - daysUntil(start, now) + 1) / 7));
  const day = -daysUntil(start, now);
  if (day < 0) return { before: -day, week: 0, total, left: daysUntil(end, now) };
  return { before: 0, week: Math.min(total, Math.floor(day / 7) + 1), total, left: Math.max(0, daysUntil(end, now)) };
}

export function Home() {
  const [p, setP] = useProfile();
  const { profile: steam } = useAuth();
  const [exams] = useSaved<Exam[]>('exams', []);
  const [deadlines] = useSaved<Deadline[]>('deadlines', []);
  const [subjects] = useSubjects();
  const [lessons] = useLessons();
  const todays = lessonsOn(lessons);
  const nowHm = new Date().toTimeString().slice(0, 5);
  const look = useLook();
  const upcoming = todays.find((l) => l.start > nowHm);
  const inMin = upcoming && +upcoming.start.slice(0, 2) * 60 + +upcoming.start.slice(3) - (new Date().getHours() * 60 + new Date().getMinutes());
  const day = withFree(todays);
  const when = (x: { start: string; end: string }) => (x.end <= nowHm ? ' past' : x.start <= nowHm ? ' now' : '');
  // one row when they fit, else two even rows, like the essay's word kinds
  const cols = { '--one': day.length <= 7 ? day.length : Math.ceil(day.length / 2), '--two': Math.ceil(day.length / 2) };
  const subj = useSubjectName();
  const [work] = useWork();
  const due = [...deadlines.filter((d) => !d.done), ...work.filter((w) => w.due && !isDone(w)).map((w) => ({ ...w, title: w.title || w.kind }))].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 6);
  const name = p.name || steam?.persona_name || '';
  const term = termProgress(p.termStart, p.termEnd);
  const next = exams.filter((e) => daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const [decks] = useSaved<Deck[]>('decks', []);
  const [reviews] = useReviews();
  const review = decks.map((d) => ({ d, n: dueCards(parseCards(d.cards), reviews[d.id]).due.length })).filter((x) => x.n);
  const setup = !p.term && !p.year && !p.name;
  // a new board opens with the form; it stays open while you type until you press Done
  const [editing, setEditing] = useState(setup);

  return (
    <>
      <div class="head">
        <div class="spread">
          <h1>{name ? `Hi, ${name}` : 'Your board'}</h1>
          <IconBtn icon={editing ? 'ok' : 'pencil'} label={editing ? 'Done' : 'Edit profile'} primary={editing} onClick={() => setEditing(!editing)} />
        </div>
        <p>{[p.year, p.term].filter(Boolean).join(' · ') || (setup ? 'Add your year and term. Subjects go in Grades, deadlines and exams in Planner.' : '')}</p>
      </div>

      {editing && (
        <div class="box stack" style="margin-bottom:24px">
          <div class="fields">
            <Field label="Name"><input value={p.name} placeholder={steam?.persona_name ?? 'Your name'} onInput={(e) => setP({ ...p, name: e.currentTarget.value })} /></Field>
            <Field label="Year or grade"><input value={p.year} placeholder="Year 12" onInput={(e) => setP({ ...p, year: e.currentTarget.value })} /></Field>
            <Field label="Term"><input value={p.term} placeholder="Spring term" onInput={(e) => setP({ ...p, term: e.currentTarget.value })} /></Field>
            <Field label="Term starts"><input type="date" value={p.termStart} onInput={(e) => setP({ ...p, termStart: e.currentTarget.value })} /></Field>
            <Field label="Term ends"><input type="date" value={p.termEnd} min={p.termStart} onInput={(e) => setP({ ...p, termEnd: e.currentTarget.value })} /></Field>
          </div>
          <Field label="Grading system"><Tabs label="Grading system" value={p.system} onChange={(system) => setP({ ...p, system })} options={SYSTEMS} /></Field>
        </div>
      )}

      {term && (
        <div class="stack tight" style="margin-bottom:28px">
          <div class="spread small">
            <span>{term.before ? `Term starts in ${term.before} day${term.before === 1 ? '' : 's'}` : <><b>Week {term.week}</b> of {term.total}</>}</span>
            <span class="muted">{term.left ? `${term.left} day${term.left === 1 ? '' : 's'} left · ends ${fmtDate(p.termEnd)}` : 'Last day of term'}</span>
          </div>
          <div class="progress"><i style={{ width: `${term.before ? 0 : (term.week / term.total) * 100}%` }} /></div>
        </div>
      )}

      {lessons.length > 0 && (
        <div class="stack tight" style="margin-bottom:28px">
          <div class="spread"><Title href="#plan" tab="timetable">Today</Title>{upcoming && <span class="small muted">{upcoming.title} in {inMin! >= 60 ? `${Math.floor(inMin! / 60)} h ${inMin! % 60} min` : `${inMin} min`}</span>}</div>
          {todays.length === 0 ? <p class="empty">No lessons today.</p> : (
            <div class="today-row" style={cols}>
              {day.map((l) => 'min' in l ? <Free f={l} cls={when(l)} /> : (
                <div class={`lesson${when(l)}`} style={tint(look.of(l.title).hue)}><LessonBody l={l} /></div>
              ))}
            </div>
          )}
        </div>
      )}

      <div class="cols">
        <div class="stack">
          <Title href="#plan" tab="deadlines">Deadlines</Title>
          {due.length === 0 ? <p class="empty">Nothing due.</p> : (
            <ul class="list">
              {due.map((d) => {
                const n = daysUntil(d.due);
                return <li><span class="grow">{d.title} {subj(d.subject) && <span class="tag">{subj(d.subject)}</span>}<small>{fmtDate(d.due)}</small></span><span class={`small ${n <= 1 ? 'due-soon' : 'muted'}`}>{n < 0 ? `overdue by ${-n} day${n === -1 ? '' : 's'}` : relDays(n)}</span></li>;
              })}
            </ul>
          )}
          <div class="gap-top" />
          <Title href="#plan" tab="exams">Exams</Title>
          {next.length === 0 ? <p class="empty">No exams coming up.</p> : (
            <ul class="list">
              {next.map((e) => {
                const n = daysUntil(e.date);
                return <li><span class="grow">{e.name}<small>{fmtDate(e.date)}</small></span><span class={`small ${n <= 2 ? 'due-soon' : 'muted'}`}>{n === 0 ? 'today' : `${n} day${n === 1 ? '' : 's'}`}</span></li>;
              })}
            </ul>
          )}
          {review.length > 0 && (
            <>
              <div class="gap-top" />
              <Title href="#cards">Flashcards to review</Title>
              <ul class="list">{review.map(({ d, n }) => <li><span class="grow">{d.name}</span><span class="small muted">{n} card{n === 1 ? '' : 's'}</span></li>)}</ul>
            </>
          )}
        </div>
        <div class="stack">
          <Title href="#grades">Subjects</Title>
          <Result system={p.system} />
          {subjects.length === 0 ? <p class="empty">No subjects yet.</p> : (
            <ul class="list">
              {subjects.map((x) => (
                <li><span class="grow">{x.name || 'Untitled'}{x.level && <small>{x.level}</small>}</span><span class="num">{x.grade || '–'}</span><span class="num muted" title="Target">→ {x.target || '–'}</span></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
