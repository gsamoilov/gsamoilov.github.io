import { neededOnFinal } from '../../lib/study';
import { overall, SubjectTable, SYSTEMS, useProfile, type System } from '../profile';
import { useSubjects } from '../subjects';
import { useSaved } from '../store';
import { Field, Tabs } from '../ui';
import { IbPapers } from './IbPapers';

export function Grades() {
  const [profile, setProfile] = useProfile();
  return (
    <>
      <div class="head">
        <h1>Grades</h1>
        <p>Your subjects are saved, and shared with your home page. Set a grade and a target for each.</p>
      </div>
      <Tabs label="Grading system" value={profile.system} onChange={(system) => setProfile({ ...profile, system })} options={SYSTEMS} />
      <div class="cols" style="margin-top:20px">
        <div class="stack">
          <SubjectTable system={profile.system} />
          {profile.system === 'ib' && <IbCore />}
        </div>
        <Result system={profile.system} />
      </div>
      {profile.system === 'ib' && <IbPapers />}
      <FinalCalc />
    </>
  );
}

function IbCore() {
  const [core, setCore] = useSaved('ib-core', { tok: '', ee: '' });
  return (
    <div class="fields">
      {(['tok', 'ee'] as const).map((k) => (
        <Field label={k === 'tok' ? 'Theory of Knowledge' : 'Extended Essay'}>
          <select value={core[k]} onChange={(e) => setCore({ ...core, [k]: e.currentTarget.value })}>
            <option value="">–</option>
            {['A', 'B', 'C', 'D', 'E'].map((g) => <option>{g}</option>)}
          </select>
        </Field>
      ))}
    </div>
  );
}

/** Now and target side by side; for IB, whether the diploma would be awarded. */
export function Result({ system }: { system: System }) {
  const [subjects] = useSubjects();
  const [core] = useSaved('ib-core', { tok: '', ee: '' });
  const now = overall(subjects, system, 'grade', core), target = overall(subjects, system, 'target', core);
  return (
    <div class="panel stack tight">
      <span class="muted small">{now.label}</span>
      <div class="row" style="gap:28px;align-items:baseline">
        <div><p class="big">{now.value ?? '–'}{now.of && <span class="muted" style="font-size:1rem"> / {now.of}</span>}</p><span class="small muted">now</span></div>
        <div><p class="big muted">{target.value ?? '–'}</p><span class="small muted">target</span></div>
      </div>
      {system === 'ib' && now.ib && (now.ib.passes ? <p class="good small"><b>Diploma awarded</b> on these grades (CAS also needed).</p> : (
        <ul class="small" style="padding-left:18px;display:grid;gap:4px">{now.ib.problems.map((p) => <li>{p}</li>)}</ul>
      ))}
      {system === 'gpa' && <p class="small muted">Unweighted, out of 4.0 (A+ counts as 4.0).</p>}
      {system === 'alevel' && <p class="small muted">Universities usually ask for grades (like AAB) rather than points.</p>}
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
