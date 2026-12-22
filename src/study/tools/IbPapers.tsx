// Work out an IB grade from paper marks: weightings and boundaries are filled in per subject, and can all be changed.
import { useState } from 'preact/hooks';
import { guessSubject, IB_SUBJECTS, ibGrade } from '../../lib/ib';
import { useSaved } from '../store';
import { useSubjects } from '../subjects';
import { Field, IconBtn } from '../ui';

// only what differs from the preset is kept, by paper name
type Sheet = { preset?: string; marks?: Record<string, string>; of?: Record<string, string>; weight?: Record<string, string>; bounds?: string[] };

export function IbPapers() {
  const [subjects, setSubjects] = useSubjects();
  const [sheets, setSheets] = useSaved<Record<string, Sheet>>('ib-papers', {});
  const [id, setId] = useState('');
  const s = subjects.find((x) => x.id === id) ?? subjects[0];
  const head = (
    <div class="head" style="margin-bottom:12px">
      <h2>Grade from your papers</h2>
      <p class="small">Put in your marks from mocks or past papers to see the grade they add up to, and what the next one takes.</p>
    </div>
  );
  if (!s) return <section>{head}<p class="empty">Add a subject above first.</p></section>;
  const level = s.level === 'SL' ? 'SL' : 'HL';
  const sheet = sheets[s.id] ?? {};
  const preset = IB_SUBJECTS.find((p) => p.name === (sheet.preset ?? guessSubject(s.name)))!;
  const edit = (p: Partial<Sheet>) => setSheets((all) => ({ ...all, [s.id]: { ...all[s.id], ...p } }));
  const rows = preset[level].map(([name, weight, of]) => ({ name, mark: sheet.marks?.[name] ?? '', of: sheet.of?.[name] ?? String(of ?? ''), weight: sheet.weight?.[name] ?? String(weight) }));
  const bounds = ((level === 'HL' && preset.boundsHL) || preset.bounds).map((b, i) => sheet.bounds?.[i] ?? String(b));
  const r = ibGrade(rows.map((x) => ({ weight: +x.weight || 0, mark: x.mark === '' ? null : +x.mark, of: +x.of || 0 })), bounds.map(Number));
  const total = rows.reduce((n, x) => n + (+x.weight || 0), 0);
  const over = rows.find((x) => +x.of > 0 && +x.mark > +x.of), noMax = rows.find((x) => x.mark !== '' && !(+x.of > 0));
  const num = (k: 'marks' | 'of' | 'weight', name: string, value: string, label: string) => (
    <input type="number" min="0" value={value} placeholder="–" aria-label={`${name}: ${label}`} onInput={(e) => edit({ [k]: { ...sheet[k], [name]: e.currentTarget.value } })} />
  );
  return (
    <section>
      {head}
      <div class="cols">
        <div class="stack">
          <div class="fields">
            <Field label="Subject"><select value={s.id} onChange={(e) => setId(e.currentTarget.value)}>{subjects.map((x) => <option value={x.id}>{x.name} {x.level === 'SL' ? 'SL' : 'HL'}</option>)}</select></Field>
            <Field label="Papers as in"><select value={preset.name} onChange={(e) => edit({ preset: e.currentTarget.value, of: undefined, weight: undefined, bounds: undefined })}>{IB_SUBJECTS.map((p) => <option>{p.name}</option>)}</select></Field>
          </div>
          <div class="paper-row small muted"><span>Paper</span><span>Mark</span><span>Out of</span><span>Counts %</span></div>
          {rows.map((x) => <div class="paper-row" key={x.name}><span>{x.name}</span>{num('marks', x.name, x.mark, 'your mark')}{num('of', x.name, x.of, 'out of')}{num('weight', x.name, x.weight, 'percent of the grade')}</div>)}
          {over && <p class="small bad">{over.name}: {over.mark} is more than {over.of}.</p>}
          {noMax && <p class="small bad">{noMax.name}: add what it’s out of.</p>}
          {total !== 100 && <p class="small bad">The papers count for {total}% together, not 100%.</p>}
          <details>
            <summary class="small muted" style="cursor:pointer">Grade boundaries</summary>
            <div class="bounds">{bounds.map((b, i) => <Field label={`${7 - i} from %`}><input type="number" min="0" max="100" value={b} onInput={(e) => edit({ bounds: bounds.map((x, k) => (k === i ? e.currentTarget.value : x)) })} /></Field>)}</div>
            <p class="small muted" style="margin-top:8px">{preset.guess ? `${preset.guess} These are typical of other subjects.` : 'From one recent session.'} The IB sets new ones every session and time zone, so use your teacher’s if you have them.</p>
          </details>
        </div>
        <div class="panel stack tight">
          {!r ? <p class="muted">Add a mark to see your grade.</p> : (
            <>
              <div class="spread">
                <p class="big">{r.grade}<span class="muted" style="font-size:1rem"> · {r.pct}%</span></p>
                {s.grade !== String(r.grade) && <IconBtn icon="ok" label={`Save ${r.grade} as your grade in ${s.name}`} primary onClick={() => setSubjects(subjects.map((x) => (x.id === s.id ? { ...x, grade: String(r.grade) } : x)))} />}
              </div>
              <span class="small muted">{preset.guess && !sheet.bounds && 'A rough guess, with typical boundaries, '}{r.covered < 100 ? `on the papers so far, ${r.covered}% of the grade` : 'on all your papers'}</span>
              {r.next !== null && <p class="small">{r.need === null ? `A ${r.grade + 1} starts at ${r.next}%: ${r.next - r.pct} more.` : r.need > 100 ? `A ${r.grade + 1} is out of reach with what’s left.` : `For a ${r.grade + 1}, average ${Math.max(0, Math.ceil(r.need))}% on the rest.`}</p>}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
