import { useState } from 'preact/hooks';
import { parseIcs, type Lesson } from '../../lib/study';
import { callSteam } from '../../platform/steamClient';
import { uid, useSaved } from '../store';
import { Field, Icon, IconBtn, toast } from '../ui';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const useLessons = () => useSaved<Lesson[]>('timetable', []);
/** Today's lessons, in order; day 0 is Monday. */
export const lessonsOn = (list: Lesson[], d = new Date()) => list.filter((l) => l.day === (d.getDay() + 6) % 7).sort((a, b) => a.start.localeCompare(b.start));

export function Timetable() {
  const [lessons, setLessons] = useLessons();
  const [feed, setFeed] = useSaved('calendar-url', '');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState({ day: 0, start: '09:00', end: '10:00', title: '', room: '' });
  const days = lessons.some((l) => l.day > 4) ? 7 : 5;
  const today = (new Date().getDay() + 6) % 7;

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
    <div class="stack" style="gap:24px">
      {lessons.length === 0 ? <p class="empty">No lessons yet. Add them below, or import your school calendar.</p> : (
        <div class="week" style={{ '--days': days }}>
          {DAY_NAMES.slice(0, days).map((name, d) => (
            <div class={`day${d === today ? ' today' : ''}`}>
              <h3>{name.slice(0, 3)}</h3>
              {lessons.filter((l) => l.day === d).sort((a, b) => a.start.localeCompare(b.start)).map((l) => (
                <div class="lesson">
                  <span class="num small muted">{l.start}–{l.end}</span>
                  <b>{l.title}</b>
                  {l.room && <span class="small muted">{l.room}</span>}
                  <IconBtn icon="close" label={`Remove ${l.title} on ${name}`} onClick={() => setLessons(lessons.filter((x) => x.id !== l.id))} />
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      <form class="box stack" onSubmit={(e) => {
        e.preventDefault();
        if (!draft.title.trim() || draft.end <= draft.start) return;
        setLessons([...lessons, { ...draft, id: uid(), title: draft.title.trim(), room: draft.room.trim() }]);
        setDraft({ ...draft, title: '', room: '', start: draft.end, end: '' });
      }}>
        <h3>Add a lesson</h3>
        <div class="fields">
          <Field label="Day"><select value={draft.day} onChange={(e) => setDraft({ ...draft, day: +e.currentTarget.value })}>{DAY_NAMES.map((n, i) => <option value={i}>{n}</option>)}</select></Field>
          <Field label="Lesson"><input value={draft.title} placeholder="Biology" onInput={(e) => setDraft({ ...draft, title: e.currentTarget.value })} /></Field>
          <Field label="Starts"><input type="time" value={draft.start} onInput={(e) => setDraft({ ...draft, start: e.currentTarget.value })} /></Field>
          <Field label="Ends"><input type="time" value={draft.end} min={draft.start} onInput={(e) => setDraft({ ...draft, end: e.currentTarget.value })} /></Field>
          <Field label="Room (optional)"><input value={draft.room} placeholder="Lab 2" onInput={(e) => setDraft({ ...draft, room: e.currentTarget.value })} /></Field>
        </div>
        <div><button class="btn primary" disabled={!draft.title.trim() || !draft.end || draft.end <= draft.start}><Icon name="plus" size={15} /> Add lesson</button></div>
      </form>

      <div class="box stack">
        <h3>Import from Google Calendar</h3>
        <p class="small muted" style="max-width:62ch">In Google Calendar on a computer, open <b>Settings</b>, pick your school calendar on the left, and copy its <b>Secret address in iCal format</b>. Paste it here. Lessons that repeat every week are imported; one-off events are left out. Outlook and Apple calendars give the same kind of link, or you can upload an .ics file.</p>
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
    </div>
  );
}
