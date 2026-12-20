// Subjects group decks, links, deadlines and exams. Shared by the flashcards and the planner.
import { uid, useSaved } from './store';
import { Icon } from './ui';

// level: HL/SL (IB) or A level/AS level/EPQ; grade and target: a letter (GPA), 1–7 (IB) or A*–E (A level)
export type Subject = { id: string; name: string; level?: string; credits?: number; grade?: string; target?: string };
export const useSubjects = () => useSaved<Subject[]>('subjects', []);

export function SubjectSelect({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const [subjects, setSubjects] = useSubjects();
  return (
    <select value={value} aria-label="Subject" onChange={(e) => {
      const v = e.currentTarget.value;
      if (v !== '+') return onChange(v);
      const name = prompt('New subject name')?.trim();
      if (!name) return (e.currentTarget.value = value);
      const s = { id: uid(), name };
      setSubjects([...subjects, s]);
      onChange(s.id);
    }}>
      <option value="">No subject</option>
      {subjects.map((s) => <option value={s.id}>{s.name}</option>)}
      <option value="+">+ New subject…</option>
    </select>
  );
}

/** "All" plus one chip per subject that has something in it. */
export function SubjectFilter({ value, onChange, used }: { value: string; onChange: (id: string) => void; used: string[] }) {
  const [subjects] = useSubjects();
  const shown = subjects.filter((s) => used.includes(s.id));
  if (!shown.length) return null;
  return (
    <div class="chips" role="radiogroup" aria-label="Subject">
      <button role="radio" aria-checked={value === ''} class={`chip${value === '' ? ' on' : ''}`} onClick={() => onChange('')}>All</button>
      {shown.map((s) => <button role="radio" aria-checked={value === s.id} class={`chip${value === s.id ? ' on' : ''}`} onClick={() => onChange(s.id)}>{s.name}</button>)}
    </div>
  );
}

export function useSubjectName() {
  const [subjects] = useSubjects();
  return (id: string) => subjects.find((s) => s.id === id)?.name ?? '';
}

export function ManageSubjects() {
  const [subjects, setSubjects] = useSubjects();
  if (!subjects.length) return null;
  return (
    <details>
      <summary class="small muted" style="cursor:pointer">Rename or remove subjects</summary>
      <div class="stack tight" style="margin-top:8px;max-width:420px">
        {subjects.map((s) => (
          <div class="row nowrap">
            <input value={s.name} aria-label="Subject name" onChange={(e) => {
              const name = e.currentTarget.value.trim();
              if (name) setSubjects(subjects.map((x) => (x.id === s.id ? { ...x, name } : x)));
            }} />
            <button class="btn sm" onClick={() => confirm(`Remove “${s.name}”? Things in it stay, without a subject.`) && setSubjects(subjects.filter((x) => x.id !== s.id))} aria-label={`Remove ${s.name}`} title="Remove"><Icon name="trash" size={15} /></button>
          </div>
        ))}
      </div>
    </details>
  );
}
