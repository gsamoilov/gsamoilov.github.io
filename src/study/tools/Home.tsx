import { useState } from 'preact/hooks';
import { daysUntil } from '../../lib/study';
import { useAuth } from '../../lib/auth';
import { SubjectTable, SYSTEMS, useProfile } from '../profile';
import { useSaved } from '../store';
import { Field, fmtDate, Tabs } from '../ui';
import { Result } from './Grades';
import { Deadlines, type Exam } from './Planner';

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
  const name = p.name || steam?.persona_name || '';
  const term = termProgress(p.termStart, p.termEnd);
  const next = exams.filter((e) => daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 4);
  const setup = !p.term && !p.year && !p.name;
  // a new board opens with the form; it stays open while you type until you press Done
  const [editing, setEditing] = useState(setup);

  return (
    <>
      <div class="head">
        <div class="spread">
          <h1>{name ? `Hi, ${name}` : 'Your board'}</h1>
          <button class="btn sm" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit profile'}</button>
        </div>
        <p>{[p.year, p.term].filter(Boolean).join(' · ') || (setup ? 'Add your year and term, then your subjects below.' : '')}</p>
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

      <div class="cols">
        <div class="stack">
          <div class="spread"><h2>Deadlines</h2><a class="link" href="#plan">Planner</a></div>
          <Deadlines filter="" />
          {next.length > 0 && (
            <>
              <h2 style="margin-top:20px">Exams</h2>
              <ul class="list">
                {next.map((e) => {
                  const n = daysUntil(e.date);
                  return <li><span class="grow">{e.name}<small>{fmtDate(e.date)}</small></span><span class={`num ${n <= 2 ? 'due-soon' : ''}`}>{n === 0 ? 'today' : `${n} day${n === 1 ? '' : 's'}`}</span></li>;
                })}
              </ul>
            </>
          )}
        </div>
        <div class="stack">
          <h2>Subjects</h2>
          <Result system={p.system} />
          <SubjectTable system={p.system} />
        </div>
      </div>
    </>
  );
}
