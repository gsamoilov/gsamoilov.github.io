import { gpa, GRADE_POINTS, ibResult, neededOnFinal, UCAS, ucasPoints, type IbSubject } from '../../lib/study';
import { useSaved } from '../store';
import { Field, Icon, Tabs } from '../ui';

export function Grades() {
  const [system, setSystem] = useSaved<'gpa' | 'ib' | 'alevel'>('grade-system', 'gpa');
  return (
    <>
      <div class="head">
        <h1>Grades</h1>
        <p>Work out your GPA, IB Diploma points or A level UCAS points, and what you need on a final.</p>
      </div>
      <Tabs label="Grading system" value={system} onChange={setSystem} options={[['gpa', 'GPA (US)'], ['ib', 'IB Diploma'], ['alevel', 'A level']]} />
      <div style="margin-top:20px">
        {system === 'gpa' && <Gpa />}
        {system === 'ib' && <Ib />}
        {system === 'alevel' && <ALevel />}
      </div>
      <FinalCalc />
    </>
  );
}

function Gpa() {
  const [rows, setRows] = useSaved<{ name: string; grade: string; credits: number }[]>('gpa', [{ name: '', grade: '', credits: 3 }]);
  const g = gpa(rows);
  const edit = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  return (
    <div class="cols">
      <div class="stack tight">
        <div class="row nowrap small muted"><span class="grow">Class</span><span style="width:90px">Grade</span><span style="width:80px">Credits</span><span style="width:32px" /></div>
        {rows.map((r, i) => (
          <div class="row nowrap">
            <input class="grow" value={r.name} onInput={(e) => edit(i, { name: e.currentTarget.value })} placeholder="Class" aria-label="Class" />
            <select style="width:90px" value={r.grade} onChange={(e) => edit(i, { grade: e.currentTarget.value })} aria-label="Grade">
              <option value="">–</option>
              {Object.keys(GRADE_POINTS).map((k) => <option>{k}</option>)}
            </select>
            <input style="width:80px" type="number" min="0" step="0.5" value={r.credits} onInput={(e) => edit(i, { credits: +e.currentTarget.value })} aria-label="Credits" />
            <button class="icon-btn" aria-label="Remove class" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Icon name="trash" /></button>
          </div>
        ))}
        <div><button class="btn sm" onClick={() => setRows([...rows, { name: '', grade: '', credits: 3 }])}><Icon name="plus" size={15} /> Add class</button></div>
      </div>
      <div class="panel">
        <span class="muted small">Unweighted GPA</span>
        <p class="big">{g === null ? '–' : g.toFixed(2)}</p>
        <p class="muted small">{g === null ? 'Pick grades to see it.' : 'out of 4.0 (A+ counts as 4.0)'}</p>
      </div>
    </div>
  );
}

const IB_DEFAULT: IbSubject[] = Array.from({ length: 6 }, (_, i) => ({ name: '', level: i < 3 ? 'HL' : 'SL', grade: 0 }));
function Ib() {
  const [subjects, setSubjects] = useSaved<IbSubject[]>('ib', IB_DEFAULT);
  const [core, setCore] = useSaved('ib-core', { tok: '', ee: '' });
  const r = ibResult(subjects, core.tok, core.ee);
  const edit = (i: number, p: Partial<IbSubject>) => setSubjects(subjects.map((s, j) => (j === i ? { ...s, ...p } : s)));
  return (
    <div class="cols">
      <div class="stack tight">
        <div class="row nowrap small muted"><span class="grow">Subject</span><span style="width:76px">Level</span><span style="width:76px">Grade</span></div>
        {subjects.map((s, i) => (
          <div class="row nowrap">
            <input class="grow" value={s.name} onInput={(e) => edit(i, { name: e.currentTarget.value })} placeholder={`Subject ${i + 1}`} aria-label={`Subject ${i + 1}`} />
            <select style="width:76px" value={s.level} onChange={(e) => edit(i, { level: e.currentTarget.value as 'HL' | 'SL' })} aria-label="Level"><option>HL</option><option>SL</option></select>
            <select style="width:76px" value={s.grade} onChange={(e) => edit(i, { grade: +e.currentTarget.value })} aria-label="Grade">
              <option value="0">–</option>
              {[7, 6, 5, 4, 3, 2, 1].map((g) => <option value={g}>{g}</option>)}
            </select>
          </div>
        ))}
        <div class="fields" style="margin-top:8px">
          {(['tok', 'ee'] as const).map((k) => (
            <Field label={k === 'tok' ? 'Theory of Knowledge' : 'Extended Essay'}>
              <select value={core[k]} onChange={(e) => setCore({ ...core, [k]: e.currentTarget.value })}>
                <option value="">–</option>
                {['A', 'B', 'C', 'D', 'E'].map((g) => <option>{g}</option>)}
              </select>
            </Field>
          ))}
        </div>
      </div>
      <div class="panel stack tight">
        <span class="muted small">Diploma points</span>
        <p class="big">{r.total} <span class="muted" style="font-size:1.1rem">/ 45</span></p>
        <p class="small muted">{r.core === null ? 'Core: fail (E)' : `Includes ${r.core} core point${r.core === 1 ? '' : 's'} from TOK and the EE`}</p>
        {r.passes ? <p class="good"><b>Diploma awarded</b> on these grades.</p> : (
          <ul class="small" style="padding-left:18px;display:grid;gap:4px">{r.problems.map((p) => <li>{p}</li>)}</ul>
        )}
        <p class="small muted">CAS must also be completed. Rules as of the current IB Diploma; check with your coordinator.</p>
      </div>
    </div>
  );
}

const KINDS = Object.keys(UCAS);
function ALevel() {
  const [rows, setRows] = useSaved<{ name: string; kind: string; grade: string }[]>('alevel', [{ name: '', kind: 'A level', grade: '' }, { name: '', kind: 'A level', grade: '' }, { name: '', kind: 'A level', grade: '' }]);
  const edit = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const full = rows.filter((r) => r.kind === 'A level' && r.grade);
  return (
    <div class="cols">
      <div class="stack tight">
        <div class="row nowrap small muted"><span class="grow">Subject</span><span style="width:110px">Type</span><span style="width:70px">Grade</span><span style="width:32px" /></div>
        {rows.map((r, i) => (
          <div class="row nowrap">
            <input class="grow" value={r.name} onInput={(e) => edit(i, { name: e.currentTarget.value })} placeholder="Subject" aria-label="Subject" />
            <select style="width:110px" value={r.kind} onChange={(e) => edit(i, { kind: e.currentTarget.value, grade: '' })} aria-label="Type">{KINDS.map((k) => <option>{k}</option>)}</select>
            <select style="width:70px" value={r.grade} onChange={(e) => edit(i, { grade: e.currentTarget.value })} aria-label="Grade">
              <option value="">–</option>
              {Object.keys(UCAS[r.kind]).map((g) => <option>{g}</option>)}
            </select>
            <button class="icon-btn" aria-label="Remove" onClick={() => setRows(rows.filter((_, j) => j !== i))}><Icon name="trash" /></button>
          </div>
        ))}
        <div><button class="btn sm" onClick={() => setRows([...rows, { name: '', kind: 'A level', grade: '' }])}><Icon name="plus" size={15} /> Add subject</button></div>
      </div>
      <div class="panel stack tight">
        <span class="muted small">UCAS tariff points</span>
        <p class="big">{ucasPoints(rows)}</p>
        {full.length > 0 && <p>A levels: <b class="num">{full.map((r) => r.grade).sort((a, b) => 'A*ABCDE'.indexOf(a) - 'A*ABCDE'.indexOf(b)).join('')}</b></p>}
        <p class="small muted">Universities usually ask for grades (like AAB) rather than points, so check each course's offer.</p>
      </div>
    </div>
  );
}

function FinalCalc() {
  const [f, setF] = useSaved('final', { current: '', weight: '', target: '' });
  const need = f.current && f.weight && f.target ? neededOnFinal(+f.current, +f.weight, +f.target) : null;
  return (
    <section>
      <div class="head" style="margin-bottom:12px">
        <h2>What do I need on the final?</h2>
        <p class="small">Works with any percentage-graded class.</p>
      </div>
      <div class="cols">
        <div class="fields">
          {([['current', 'My grade now (%)'], ['weight', 'Final is worth (%)'], ['target', 'Final grade I want (%)']] as const).map(([k, l]) => (
            <Field label={l}><input type="number" min="0" max="100" value={f[k]} onInput={(e) => setF({ ...f, [k]: e.currentTarget.value })} /></Field>
          ))}
        </div>
        <div class="panel">
          {need === null ? <p class="muted">Fill in all three.</p> : need <= 0 ? <p>You've already got it, even with a 0 on the final.</p> : (
            <>
              <p class="big">{need.toFixed(1)}%</p>
              <p class="muted small">{need > 100 ? 'More than 100%: not possible without extra credit.' : 'needed on the final'}</p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
