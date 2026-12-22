// The profile board's data: who you are, your term, and your subjects with their grades.
// Grades live on the subjects themselves, so the home page, Grades, the planner and flashcards share one list.
import { gpa, GRADE_POINTS, ibResult, UCAS, ucasPoints } from '../lib/study';
import { get, set, uid, useSaved } from './store';
import { useSubjects, type Subject } from './subjects';
import { Icon } from './ui';

export type System = 'gpa' | 'ib' | 'alevel';
export type Profile = { name: string; system: System; year: string; term: string; termStart: string; termEnd: string };
export const useProfile = () => useSaved<Profile>('profile', { name: '', system: 'gpa', year: '', term: '', termStart: '', termEnd: '' });
export const SYSTEMS = [['gpa', 'GPA (US)'], ['ib', 'IB Diploma'], ['alevel', 'A level']] as const;

const GRADES: Record<System, (s: Subject) => string[]> = {
  gpa: () => Object.keys(GRADE_POINTS),
  ib: () => ['7', '6', '5', '4', '3', '2', '1'],
  alevel: (s) => Object.keys(UCAS[s.level ?? 'A level'] ?? UCAS['A level']),
};
const LEVELS: Record<System, string[]> = { gpa: [], ib: ['HL', 'SL'], alevel: Object.keys(UCAS) };

/** Your overall result from each subject's current grade (or target). */
export function overall(subjects: Subject[], system: System, which: 'grade' | 'target', core = { tok: '', ee: '' }) {
  // no targets at all: nothing to show. With some, a subject without one counts at its current grade, so blanks don't drag the total down
  if (which === 'target' && !subjects.some((s) => s.target)) return { value: null, of: '', label: '' };
  const g = (s: Subject) => (which === 'target' ? s.target || s.grade : s.grade) ?? '';
  if (system === 'gpa') {
    const v = gpa(subjects.map((s) => ({ grade: g(s), credits: s.credits ?? 3 })));
    return { value: v === null ? null : v.toFixed(2), of: '4.0', label: 'GPA' };
  }
  if (system === 'ib') {
    const graded = subjects.filter((s) => g(s));
    if (!graded.length) return { value: null, of: '45', label: 'IB points' };
    const r = ibResult(graded.map((s) => ({ name: s.name, level: (s.level === 'SL' ? 'SL' : 'HL') as 'HL' | 'SL', grade: +g(s) })), core.tok, core.ee);
    return { value: String(r.total), of: '45', label: 'IB points', ib: r };
  }
  const rows = subjects.filter((s) => g(s)).map((s) => ({ kind: s.level ?? 'A level', grade: g(s) }));
  return { value: rows.length ? String(ucasPoints(rows)) : null, of: '', label: 'UCAS points' };
}

/** One table of your subjects: name, level or credits, current grade, target. Used on Home and in Grades. */
export function SubjectTable({ system }: { system: System }) {
  const [subjects, setSubjects] = useSubjects();
  const edit = (id: string, p: Partial<Subject>) => setSubjects(subjects.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const levels = LEVELS[system];
  const pick = (s: Subject, k: 'grade' | 'target') => (
    <select style="width:78px" value={s[k] ?? ''} aria-label={`${k === 'grade' ? 'Current grade' : 'Target'} for ${s.name}`} onChange={(e) => edit(s.id, { [k]: e.currentTarget.value })}>
      <option value="">–</option>
      {GRADES[system](s).map((g) => <option>{g}</option>)}
    </select>
  );
  return (
    <div class="stack tight">
      {subjects.length > 0 && (
        <div class="row nowrap small muted subj-head">
          <span class="grow">Subject</span>
          {system === 'gpa' ? <span style="width:72px">Credits</span> : <span style="width:96px">Level</span>}
          <span style="width:78px">Now</span><span style="width:78px">Target</span><span style="width:32px" />
        </div>
      )}
      {subjects.map((s) => (
        <div class="row nowrap subj-row">
          <input class="grow" value={s.name} aria-label="Subject name" onChange={(e) => e.currentTarget.value.trim() && edit(s.id, { name: e.currentTarget.value.trim() })} />
          {system === 'gpa'
            ? <input style="width:72px" type="number" min="0" step="0.5" value={s.credits ?? 3} aria-label={`Credits for ${s.name}`} onInput={(e) => edit(s.id, { credits: +e.currentTarget.value })} />
            : (
              <select style="width:96px" value={s.level && levels.includes(s.level) ? s.level : levels[0]} aria-label={`Level for ${s.name}`} onChange={(e) => edit(s.id, { level: e.currentTarget.value })}>
                {levels.map((l) => <option>{l}</option>)}
              </select>
            )}
          {pick(s, 'grade')}
          {pick(s, 'target')}
          <button class="icon-btn" aria-label={`Remove ${s.name}`} onClick={() => confirm(`Remove “${s.name}”? Decks, links and deadlines in it stay, without a subject.`) && setSubjects(subjects.filter((x) => x.id !== s.id))}><Icon name="trash" /></button>
        </div>
      ))}
      <form class="row nowrap" onSubmit={(e) => {
        e.preventDefault();
        const f = e.currentTarget.elements.namedItem('name') as HTMLInputElement;
        const name = f.value.trim();
        if (!name) return;
        setSubjects([...subjects, { id: uid(), name, level: levels[0] }]);
        f.value = '';
      }}>
        <input name="name" placeholder={subjects.length ? 'Add a subject' : 'Your first subject, e.g. Biology'} aria-label="New subject" />
        <button class="btn"><Icon name="plus" size={15} /> Add</button>
      </form>
    </div>
  );
}

type Old = { gpa?: { name: string; grade: string; credits: number }[]; ib?: { name: string; level: string; grade: number }[]; alevel?: { name: string; kind: string; grade: string }[] };
/** The grade tools used to keep their own subject lists: fold those into the shared subjects (by name), once. */
export function foldOldGrades(subjects: Subject[], old: Old, system: System): Subject[] {
  const rows: Partial<Subject>[] =
    system === 'ib' ? (old.ib ?? []).map((r) => ({ name: r.name, level: r.level, grade: r.grade ? String(r.grade) : undefined }))
    : system === 'alevel' ? (old.alevel ?? []).map((r) => ({ name: r.name, level: r.kind, grade: r.grade || undefined }))
    : (old.gpa ?? []).map((r) => ({ name: r.name, credits: r.credits, grade: r.grade || undefined }));
  const out = [...subjects];
  for (const r of rows) {
    const name = r.name?.trim();
    if (!name) continue;
    const i = out.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
    const clean = Object.fromEntries(Object.entries({ ...r, name }).filter(([, v]) => v !== undefined && v !== ''));
    if (i >= 0) out[i] = { ...clean, ...out[i], grade: out[i].grade ?? (clean.grade as string | undefined) };
    else out.push({ id: uid(), ...clean } as Subject);
  }
  return out;
}
export function migrateOldGrades() {
  if (get('grades-moved', false)) return;
  const system = get<System>('grade-system', 'gpa');
  const old: Old = { gpa: get('gpa', undefined), ib: get('ib', undefined), alevel: get('alevel', undefined) };
  const subjects = foldOldGrades(get<Subject[]>('subjects', []), old, system);
  if (subjects.length !== get<Subject[]>('subjects', []).length || subjects.some((s) => s.grade)) set('subjects', subjects);
  const p = get<Profile | null>('profile', null);
  if (!p) set('profile', { name: '', system, year: '', term: '', termStart: '', termEnd: '' });
  set('grades-moved', true);
}
