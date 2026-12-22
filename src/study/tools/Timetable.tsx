import { useEffect, useRef, useState } from 'preact/hooks';
import { addMins, fmtMinutes, freePeriods, isMeal, mins, parseIcs, placeDay, sameName, saveLesson, splitRoom, usualLength, weekHours, type Lesson } from '../../lib/study';
import { callSteam } from '../../platform/steamClient';
import { uid, useSaved } from '../store';
import { useSubjects } from '../subjects';
import { Field, Icon, IconBtn, Tabs, toast } from '../ui';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const useLessons = () => useSaved<Lesson[]>('timetable', []);
/** Today's lessons, in order; day 0 is Monday. */
export const lessonsOn = (list: Lesson[], d = new Date()) => list.filter((l) => l.day === (d.getDay() + 6) % 7).sort((a, b) => a.start.localeCompare(b.start));

// colour and subject are kept per lesson name, so every "Biology" gets them at once (imports included)
type Look = { hue?: number; subject?: string };
const HUES: [number, string][] = [
  [5, 'Rose'], [25, 'Red'], [42, 'Coral'], [60, 'Orange'], [78, 'Amber'], [95, 'Yellow'], [120, 'Lime'], [150, 'Green'],
  [172, 'Mint'], [195, 'Teal'], [220, 'Sky'], [245, 'Blue'], [268, 'Indigo'], [290, 'Violet'], [312, 'Purple'], [335, 'Pink'],
];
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
  /** A renamed lesson keeps its look, unless the new name has one. */
  const rename = (from: string, to: string) => looks[key(from)] && key(from) !== key(to) && setLooks({ ...looks, [key(to)]: { ...looks[key(from)], ...looks[key(to)] } });
  return { of, set, rename };
}
export const tint = (hue?: number) => (hue === undefined ? undefined : `--h:${hue}`);

export function Timetable() {
  const [lessons, setLessons] = useLessons();
  const look = useLook();
  const [editing, setEditing] = useState(lessons.length === 0);
  const today = (new Date().getDay() + 6) % 7;
  const [draft, setDraft] = useState<Lesson | null>(null); // the lesson being edited, or a new one
  const usual = usualLength(lessons);
  const blank = (): Lesson => ({ id: '', day: today < 5 ? today : 0, start: '09:00', end: addMins('09:00', usual), title: '', room: '' });
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (draft) form.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [draft]);

  return (
    <div class="stack" style="gap:24px">
      <div class="spread">
        <span class="small muted">{editing ? 'Tap a lesson to change it, or a free period to fill it. Colours and subjects apply to every lesson with that name.' : ''}</span>
        <IconBtn icon={editing ? 'ok' : 'pencil'} label={editing ? 'Done' : 'Edit timetable'} primary={editing} onClick={() => (setEditing(!editing), setDraft(null))} />
      </div>

      {lessons.length === 0 ? <p class="empty">No lessons yet. Add them below, or import your school calendar.</p>
        : <Week lessons={lessons} usual={usual} today={today} on={draft?.id} pick={editing ? (l, d) => setDraft({ ...blank(), day: d, ...l }) : undefined} />}

      {editing ? (
        <>
          <div ref={form} class="lesson-form">
            <LessonForm key={draft ? draft.id || `${draft.day}${draft.start}` : 'new'} lesson={draft ?? blank()} usual={usual}
              others={draft?.id ? lessons.filter((x) => x.id !== draft.id && sameName(x.title, lessons.find((l) => l.id === draft.id)!.title)).length : 0}
              onCancel={draft ? () => setDraft(null) : undefined}
              onRemove={draft?.id ? () => (setLessons(lessons.filter((x) => x.id !== draft.id)), setDraft(null)) : undefined}
              onSave={(l, others) => {
                if (l.id) {
                  look.rename(lessons.find((x) => x.id === l.id)!.title, l.title);
                  setLessons(saveLesson(lessons, l, others));
                } else setLessons([...lessons, { ...l, id: uid() }]);
                setDraft(null);
              }} />
          </div>
          <Import lessons={lessons} setLessons={setLessons} />
        </>
      ) : lessons.some((l) => !isMeal(l.title)) && <Summary lessons={lessons} />}
    </div>
  );
}

/** The week by time of day: everything is as tall as it is long, so what happens at once lines up across the days. */
function Week({ lessons, usual, today, on, pick }: { lessons: Lesson[]; usual: number; today: number; on?: string; pick?: (l: Partial<Lesson>, day: number) => void }) {
  const look = useLook();
  const days = lessons.some((l) => l.day > 4) ? 7 : 5;
  const [day, setDay] = useState(today < days ? today : 0); // the one a phone shows
  const from = Math.min(...lessons.map((l) => mins(l.start))), to = Math.max(...lessons.map((l) => mins(l.end)));
  // a usual lesson is about 84px tall; the limits keep a quarter of an hour readable and long days short
  const scale = Math.min(2, Math.max(1.4, 84 / usual));
  const box = (l: { start: string; end: string }) => ({ top: `${(mins(l.start) - from) * scale}px`, height: `${Math.max(18, (mins(l.end) - mins(l.start)) * scale - 2)}px` });
  const hours = Array.from({ length: Math.floor(to / 60) - Math.ceil(from / 60) + 1 }, (_, i) => Math.ceil(from / 60) + i);
  return (
    <div class="cal" style={{ '--days': days }}>
      <div class="cal-pick"><Tabs label="Day" value={String(day)} onChange={(d) => setDay(+d)} options={DAY_NAMES.slice(0, days).map((n, i) => [String(i), n.slice(0, 3)] as const)} /></div>
      <div class="cal-row cal-head"><span />{DAY_NAMES.slice(0, days).map((n, d) => <h3 class={d === today ? 'today' : ''}>{n.slice(0, 3)}</h3>)}</div>
      <div class="cal-row" style={{ height: `${(to - from) * scale}px` }}>
        {hours.map((h) => <div class="hour" style={{ top: `${(h * 60 - from) * scale}px` }}><span class="num">{String(h).padStart(2, '0')}:00</span></div>)}
        <span />
        {DAY_NAMES.slice(0, days).map((name, d) => {
          const list = lessons.filter((l) => l.day === d);
          return (
            <div class={`cal-day${d === day ? ' picked' : ''}`} role="group" aria-label={name}>
              {freePeriods(list).map((f) => <Free f={f} style={box(f)} onClick={pick && (() => pick({ start: f.start, end: f.end }, d))} />)}
              {placeDay(list).map(({ l, lane, lanes, inside, clear }) => {
                const room = clear * scale;
                const size = room < 40 ? 'line' : room < 62 ? 'short' : room < 80 ? 'full' : 'full tall';
                const Tag = pick ? 'button' : 'div';
                return (
                  <Tag class={`lesson at ${size}${inside ? ' inside' : ''}${pick ? ' editable' : ''}${on === l.id ? ' on' : ''}`} title={`${l.title}, ${l.start}–${l.end}${l.room && `, ${l.room}`}`}
                    aria-label={pick && `Change ${l.title} on ${name}, ${l.start}`} onClick={pick && (() => pick(l, d))}
                    style={{ ...box(l), '--lane': lane, '--lanes': lanes, '--h': look.of(l.title).hue }}>
                    <b>{l.title}</b>
                    <span class="num muted">{size === 'line' ? l.start : `${l.start}–${l.end}`}{size === 'short' && l.room && ` · ${l.room}`}</span>
                    {size.startsWith('full') && l.room && <span class="muted">{l.room}</span>}
                  </Tag>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type FreePeriod = ReturnType<typeof freePeriods>[number];
/** One day's lessons with the free periods between them, in order. */
export const withFree = (day: Lesson[]): (Lesson | FreePeriod)[] => [...day, ...freePeriods(day)].sort((a, b) => a.start.localeCompare(b.start));
/** A free period; in edit mode it's a button that starts a lesson there. */
export function Free({ f, onClick, cls = '', style }: { f: FreePeriod; onClick?: () => void; cls?: string; style?: { top: string; height: string } }) {
  // on the week it's named like the lessons around it; on Home the time comes first
  const body = style ? <><b>Free</b><span class="num">{fmtMinutes(f.min)}</span></> : <><span class="num small">{f.start}–{f.end}</span><b>Free</b><span class="small">{fmtMinutes(f.min)}</span></>;
  const c = `lesson free${style ? ` at${parseFloat(style.height) < 48 ? ' line' : ''}` : ''}${cls}`;
  return onClick ? <button class={c} style={style} aria-label={`Add a lesson from ${f.start} to ${f.end}`} onClick={onClick}>{body}</button> : <div class={c} style={style}>{body}</div>;
}

/** The time, the name, and the room under it. */
export const LessonBody = ({ l }: { l: Lesson }) => (
  <><span class="num small muted">{l.start}–{l.end}</span><b>{l.title}</b>{l.room && <span class="small muted">{l.room}</span>}</>
);

function LessonForm({ lesson, usual, others, onSave, onCancel, onRemove }: { lesson: Lesson; usual: number; others: number; onSave: (l: Lesson, others: boolean) => void; onCancel?: () => void; onRemove?: () => void }) {
  const [all, setAll] = useState(true); // the other lessons with this name change too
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
      onSave({ ...d, ...parsed }, all);
      if (!d.id) setD({ ...d, title: '', room: '', start: d.end, end: addMins(d.end, usual) });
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
            {HUES.map(([h, name]) => <button type="button" role="radio" aria-checked={cur.hue === h} class="hue" style={tint(h)} title={name} aria-label={name} onClick={() => look.set(parsed.title, { hue: h })} />)}
          </div>
          {subjects.length > 0 && (
            <select value={cur.subject?.id ?? ''} aria-label={`Subject for ${parsed.title}`} onChange={(e) => look.set(parsed.title, { subject: e.currentTarget.value })}>
              <option value="">No subject</option>
              {subjects.map((s) => <option value={s.id}>{s.name}</option>)}
            </select>
          )}
        </div>
      )}
      {others > 0 && (
        <label class="row small" style="gap:8px"><input type="checkbox" checked={all} onChange={(e) => setAll(e.currentTarget.checked)} /> Change the other {others} “{lesson.title}” lesson{others === 1 ? '' : 's'} too. Rooms and times only change where they were the same.</label>
      )}
      <div class="row">
        <button class="btn primary" disabled={!ok}><Icon name={d.id ? 'ok' : 'plus'} size={15} /> {d.id ? 'Save' : 'Add lesson'}</button>
        {onCancel && <button type="button" class="btn" onClick={onCancel}>Cancel</button>}
        {onRemove && <IconBtn icon="trash" label={`Remove this ${lesson.title}`} onClick={onRemove} />}
      </div>
    </form>
  );
}

function Summary({ lessons }: { lessons: Lesson[] }) {
  const look = useLook();
  const named = (l: Lesson) => look.of(l.title).subject?.name ?? l.title;
  const { groups, total } = weekHours(lessons, named);
  const perDay = weekHours(lessons, (l) => DAY_NAMES[l.day]);
  const classes = lessons.filter((l) => !isMeal(l.title));
  const busy = perDay.groups[0][1], busiest = DAY_NAMES.filter((d) => perDay.groups.some(([n, m]) => n === d && m === busy)); // ties share it
  const finishes = classes.map((l) => l.end).sort();
  const gaps = DAY_NAMES.flatMap((_, d) => freePeriods(lessons.filter((l) => l.day === d)));
  const hueOf = (name: string) => look.of(classes.find((l) => named(l) === name)!.title).hue;
  return (
    <div class="stack">
      <div class="stats even">
        <div class="stat"><b>{classes.length}</b><span>lessons a week</span></div>
        <div class="stat"><b>{fmtMinutes(total)}</b><span>of lessons a week</span></div>
        <div class="stat"><b>{busiest.map((d) => d.slice(0, 3)).join(', ')}</b><span>busiest day{busiest.length > 1 && 's'} · {fmtMinutes(busy)}{busiest.length > 1 && ' each'}</span></div>
        <div class="stat"><b>{finishes[finishes.length - 1]}</b><span>latest finish</span></div>
      </div>
      <ul class="list">
        {groups.map(([name, m]) => {
          const n = classes.filter((l) => named(l) === name).length;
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
