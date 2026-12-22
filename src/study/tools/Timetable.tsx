import { useState } from 'preact/hooks';
import { fmtMinutes, freePeriods, parseIcs, splitRoom, weekHours, type Lesson } from '../../lib/study';
import { callSteam } from '../../platform/steamClient';
import { uid, useSaved } from '../store';
import { useSubjects } from '../subjects';
import { Field, Icon, IconBtn, toast } from '../ui';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const useLessons = () => useSaved<Lesson[]>('timetable', []);
/** Today's lessons, in order; day 0 is Monday. */
export const lessonsOn = (list: Lesson[], d = new Date()) => list.filter((l) => l.day === (d.getDay() + 6) % 7).sort((a, b) => a.start.localeCompare(b.start));

// colour and subject are kept per lesson name, so every "Biology" gets them at once (imports included)
type Look = { hue?: number; subject?: string };
const HUES = [25, 60, 95, 150, 195, 245, 290, 335];
const key = (title: string) => title.trim().toLowerCase();

/** Colour and Grades subject of a lesson name; a lesson named like a subject belongs to it until you pick otherwise. */
export function useLook() {
  const [looks, setLooks] = useSaved<Record<string, Look>>('lesson-look', {});
  const [subjects] = useSubjects();
  const of = (title: string) => {
    const l = looks[key(title)] ?? {};
    const subject = subjects.find((s) => s.id === (l.subject ?? subjects.find((x) => key(x.name) === key(title))?.id));
    return { hue: l.hue, subject };
  };
  const set = (title: string, patch: Look) => setLooks({ ...looks, [key(title)]: { ...looks[key(title)], ...patch } });
  return { of, set };
}
export const tint = (hue?: number) => (hue === undefined ? undefined : `--h:${hue}`);

export function Timetable() {
  const [lessons, setLessons] = useLessons();
  const look = useLook();
  const [editing, setEditing] = useState(lessons.length === 0);
  const days = lessons.some((l) => l.day > 4) ? 7 : 5;
  const today = (new Date().getDay() + 6) % 7;
  const [draft, setDraft] = useState<Lesson | null>(null); // the lesson being edited, or a new one
  const blank = (): Lesson => ({ id: '', day: today < 5 ? today : 0, start: '09:00', end: '10:00', title: '', room: '' });

  return (
    <div class="stack" style="gap:24px">
      <div class="spread">
        <span class="small muted">{editing ? 'Click a lesson to change it, or a free period to fill it. Colours and subjects apply to every lesson with that name.' : ''}</span>
        <IconBtn icon={editing ? 'ok' : 'pencil'} label={editing ? 'Done' : 'Edit timetable'} primary={editing} onClick={() => (setEditing(!editing), setDraft(null))} />
      </div>

      {lessons.length === 0 ? <p class="empty">No lessons yet. Add them below, or import your school calendar.</p> : (
        <div class="week" style={{ '--days': days }}>
          {DAY_NAMES.slice(0, days).map((name, d) => (
            <div class={`day${d === today ? ' today' : ''}`}>
              <h3>{name.slice(0, 3)}</h3>
              {withFree(lessons.filter((l) => l.day === d)).map((l) => {
                if ('min' in l) return <Free f={l} onClick={editing ? () => setDraft({ ...blank(), day: d, start: l.start, end: l.end }) : undefined} />;
                const body = <LessonBody l={l} />;
                return editing ? (
                  <div class={`lesson editable${draft?.id === l.id ? ' on' : ''}`} style={tint(look.of(l.title).hue)}>
                    <button class="lesson-hit" aria-label={`Change ${l.title} on ${name}`} onClick={() => setDraft({ ...l })} />
                    {body}
                    <IconBtn icon="close" label={`Remove ${l.title} on ${name}`} onClick={() => (setLessons(lessons.filter((x) => x.id !== l.id)), draft?.id === l.id && setDraft(null))} />
                  </div>
                ) : <div class="lesson" style={tint(look.of(l.title).hue)}>{body}</div>;
              })}
            </div>
          ))}
        </div>
      )}

      {editing ? (
        <>
          <LessonForm key={draft ? draft.id || `${draft.day}${draft.start}` : 'new'} lesson={draft ?? blank()} onCancel={draft ? () => setDraft(null) : undefined} onSave={(l) => {
            setLessons(l.id ? lessons.map((x) => (x.id === l.id ? l : x)) : [...lessons, { ...l, id: uid() }]);
            setDraft(null);
          }} />
          <Import lessons={lessons} setLessons={setLessons} />
        </>
      ) : lessons.length > 0 && <Summary lessons={lessons} />}
    </div>
  );
}

type FreePeriod = ReturnType<typeof freePeriods>[number];
/** One day's lessons with the free periods between them, in order. */
export const withFree = (day: Lesson[]): (Lesson | FreePeriod)[] => [...day, ...freePeriods(day)].sort((a, b) => a.start.localeCompare(b.start));
/** A free period; in edit mode it's a button that starts a lesson there. */
export function Free({ f, onClick, cls = '' }: { f: FreePeriod; onClick?: () => void; cls?: string }) {
  const body = <><span class="num small">{f.start}–{f.end}</span><b>Free</b><span class="small">{fmtMinutes(f.min)}</span></>;
  return onClick ? <button class="lesson free" aria-label={`Add a lesson from ${f.start} to ${f.end}`} onClick={onClick}>{body}</button> : <div class={`lesson free${cls}`}>{body}</div>;
}

/** The time, the name, and the room under it. */
export const LessonBody = ({ l }: { l: Lesson }) => (
  <><span class="num small muted">{l.start}–{l.end}</span><b>{l.title}</b>{l.room && <span class="small muted">{l.room}</span>}</>
);

function LessonForm({ lesson, onSave, onCancel }: { lesson: Lesson; onSave: (l: Lesson) => void; onCancel?: () => void }) {
  const [d, setD] = useState(lesson);
  const look = useLook();
  const [subjects] = useSubjects();
  const parsed = splitRoom(d.title, d.room);
  const bracket = parsed.title !== d.title.trim(); // a room written in brackets wins over the room box
  const cur = look.of(parsed.title);
  const ok = parsed.title && d.end && d.end > d.start;
  return (
    <form class="box stack" onSubmit={(e) => {
      e.preventDefault();
      if (!ok) return;
      onSave({ ...d, ...parsed });
      if (!d.id) setD({ ...d, title: '', room: '', start: d.end, end: '' });
    }}>
      <h3>{d.id ? `Change ${lesson.title}` : 'Add a lesson'}</h3>
      <div class="fields">
        <Field label="Day"><select value={d.day} onChange={(e) => setD({ ...d, day: +e.currentTarget.value })}>{DAY_NAMES.map((n, i) => <option value={i}>{n}</option>)}</select></Field>
        <Field label="Lesson"><input value={d.title} placeholder="Biology (Lab 2)" onInput={(e) => setD({ ...d, title: e.currentTarget.value })} /></Field>
        <Field label="Starts"><input type="time" value={d.start} onInput={(e) => setD({ ...d, start: e.currentTarget.value })} /></Field>
        <Field label="Ends"><input type="time" value={d.end} min={d.start} onInput={(e) => setD({ ...d, end: e.currentTarget.value })} /></Field>
        <Field label="Room (optional)"><input value={bracket ? parsed.room : d.room} disabled={bracket} placeholder="or write it in brackets" onInput={(e) => setD({ ...d, room: e.currentTarget.value })} /></Field>
      </div>
      {parsed.title && (
        <div class="row look-row" style="gap:16px">
          <span class="small muted">Every “{parsed.title}”:</span>
          <div class="hues" role="radiogroup" aria-label={`Colour for ${parsed.title}`}>
            <button type="button" role="radio" aria-checked={cur.hue === undefined} class="hue none" title="No colour" aria-label="No colour" onClick={() => look.set(parsed.title, { hue: undefined })} />
            {HUES.map((h) => <button type="button" role="radio" aria-checked={cur.hue === h} class="hue" style={tint(h)} aria-label={`Colour ${h}`} onClick={() => look.set(parsed.title, { hue: h })} />)}
          </div>
          {subjects.length > 0 && (
            <select value={cur.subject?.id ?? ''} aria-label={`Subject for ${parsed.title}`} onChange={(e) => look.set(parsed.title, { subject: e.currentTarget.value })}>
              <option value="">No subject</option>
              {subjects.map((s) => <option value={s.id}>{s.name}</option>)}
            </select>
          )}
        </div>
      )}
      <div class="row">
        <button class="btn primary" disabled={!ok}><Icon name={d.id ? 'ok' : 'plus'} size={15} /> {d.id ? 'Save' : 'Add lesson'}</button>
        {onCancel && <button type="button" class="btn" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function Summary({ lessons }: { lessons: Lesson[] }) {
  const look = useLook();
  const named = (l: Lesson) => look.of(l.title).subject?.name ?? l.title;
  const { groups, total } = weekHours(lessons, named);
  const perDay = weekHours(lessons, (l) => DAY_NAMES[l.day]);
  const [busiest, busy] = perDay.groups[0];
  const finishes = lessons.map((l) => l.end).sort();
  const gaps = DAY_NAMES.flatMap((_, d) => freePeriods(lessons.filter((l) => l.day === d)));
  const hueOf = (name: string) => look.of(lessons.find((l) => named(l) === name)!.title).hue;
  return (
    <div class="stack">
      <div class="stats even">
        <div class="stat"><b>{lessons.length}</b><span>lessons a week</span></div>
        <div class="stat"><b>{fmtMinutes(total)}</b><span>of lessons a week</span></div>
        <div class="stat"><b>{busiest.slice(0, 3)}</b><span>busiest day · {fmtMinutes(busy)}</span></div>
        <div class="stat"><b>{finishes[finishes.length - 1]}</b><span>latest finish</span></div>
      </div>
      <ul class="list">
        {groups.map(([name, m]) => {
          const n = lessons.filter((l) => named(l) === name).length;
          return <li><span class="dot" style={tint(hueOf(name))} /><span class="grow"><b class="num">{fmtMinutes(m)}</b> of {name} this week</span><span class="small muted">{n} lesson{n === 1 ? '' : 's'}</span></li>;
        })}
        {gaps.length > 0 && <li><span class="dot free" /><span class="grow"><b class="num">{fmtMinutes(gaps.reduce((t, g) => t + g.min, 0))}</b> free between lessons this week</span><span class="small muted">{gaps.length} free period{gaps.length === 1 ? '' : 's'}</span></li>}
      </ul>
    </div>
  );
}

function Import({ lessons, setLessons }: { lessons: Lesson[]; setLessons: (l: Lesson[]) => void }) {
  const [feed, setFeed] = useSaved('calendar-url', '');
  const [busy, setBusy] = useState(false);
  const load = (ics: string) => {
    const found = parseIcs(ics);
    if (!found.length) return toast('No weekly repeating events in that calendar.');
    if (lessons.length && !confirm(`Replace your timetable with ${found.length} lessons from the calendar?`)) return;
    setLessons(found.map((l) => ({ ...l, id: uid() })));
    toast(`Imported ${found.length} lessons`);
  };
  const fromUrl = () => {
    if (!feed.trim()) return;
    setBusy(true);
    callSteam<{ ics: string }>('calendar', { url: feed.trim() })
      .then((r) => load(r.ics))
      .catch((e) => toast(e?.message || 'Couldn’t load that calendar.'))
      .finally(() => setBusy(false));
  };
  return (
    <div class="box stack">
      <h3>Import from Google Calendar</h3>
      <p class="small muted" style="max-width:62ch">In Google Calendar on a computer, open <b>Settings</b>, pick your school calendar on the left, and copy its <b>Secret address in iCal format</b>. Lessons that repeat every week come in; a room in brackets, like “Maths (B12)”, goes under the name.</p>
      <form class="row nowrap" onSubmit={(e) => (e.preventDefault(), fromUrl())}>
        <input class="grow" value={feed} onInput={(e) => setFeed(e.currentTarget.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" aria-label="Calendar address" />
        <button class="btn" disabled={busy || !feed.trim()}><Icon name="reset" size={15} /> {busy ? 'Loading…' : 'Import'}</button>
      </form>
      <label class="btn sm file-btn" style="width:fit-content">
        <Icon name="plus" size={15} /> Upload .ics file
        <input type="file" accept=".ics,text/calendar" onChange={async (e) => {
          const f = e.currentTarget.files?.[0];
          if (f) load(await f.text());
          e.currentTarget.value = '';
        }} />
      </label>
      <p class="small muted">The secret address lets anyone who has it see that calendar. It's saved with your other /study data.</p>
    </div>
  );
}
