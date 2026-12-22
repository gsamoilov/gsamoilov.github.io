import { useMemo, useState } from 'preact/hooks';
import { cite, emptySource, lookup, segHtml, segText, type Seg, type Source, type SourceType, type Style } from '../../lib/study';
import { callSteam } from '../../platform/steamClient';
import { uid, useSaved } from '../store';
import { copy, Field, Icon, IconBtn, Tabs, toast } from '../ui';

type Saved = { id: string; src: Source; note: string };
const TYPES = [['website', 'Website'], ['video', 'Video'], ['article', 'Article'], ['book', 'Book']] as const;
const STYLES = [['apa', 'APA 7'], ['mla', 'MLA 9'], ['chicago', 'Chicago 18']] as const;
const FIELDS: Record<SourceType, [keyof Source, string, string?][]> = {
  website: [['title', 'Page title'], ['container', 'Website name'], ['publisher', 'Publisher (if different)'], ['year', 'Published', 'yyyy or yyyy-mm-dd'], ['url', 'URL'], ['accessed', 'Date accessed']],
  video: [['title', 'Video title'], ['container', 'Site', 'YouTube'], ['year', 'Published', 'yyyy or yyyy-mm-dd'], ['url', 'URL']],
  article: [['title', 'Article title'], ['container', 'Journal'], ['year', 'Year'], ['volume', 'Volume'], ['issue', 'Issue'], ['pages', 'Pages'], ['doi', 'DOI'], ['url', 'URL (if no DOI)']],
  book: [['title', 'Title'], ['publisher', 'Publisher'], ['year', 'Year'], ['doi', 'DOI'], ['url', 'URL']],
};
const readPage = (url: string) => callSteam<Partial<Source>>('cite-meta', { url });
const Cited = ({ segs }: { segs: Seg[] }) => <>{segs.map((s) => (s.i ? <i>{s.t}</i> : s.t))}</>;

export function Cite() {
  const [style, setStyle] = useSaved<Style>('cite-style', 'apa');
  const [list, setList] = useSaved<Saved[]>('sources', []);
  const [src, setSrc] = useState<Source>(emptySource('website'));
  const [editing, setEditing] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k: keyof Source, v: string) => setSrc({ ...src, [k]: v });

  const find = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      const s = await lookup(q, readPage);
      setSrc(s);
      if (s.type === 'website' && !s.title) setErr('Couldn’t read that page. Fill in the details below.');
      else if (s.type === 'video' && !s.year) setErr('Add the date the video was posted: it’s under the video, and video sites don’t share it.');
    } catch (x) {
      setErr((x as Error).message);
      // don't leave the last source sitting there, ready to be added by mistake
      setSrc(emptySource(src.type));
      setEditing(null);
    }
    setBusy(false);
  };
  const save = () => {
    if (editing) setList(list.map((s) => (s.id === editing ? { ...s, src } : s)));
    else setList([...list, { id: uid(), src, note: '' }]);
    toast(editing ? 'Updated' : 'Added to bibliography');
    setSrc(emptySource(src.type));
    setEditing(null);
    setQ('');
  };
  const segs = cite(src, style);
  const started = !!(src.title.trim() || src.url.trim() || src.authors.trim());
  const sorted = useMemo(() => list.map((s) => ({ ...s, c: cite(s.src, style) })).sort((a, b) => segText(a.c).localeCompare(segText(b.c))), [list, style]);
  const withNotes = sorted.some((s) => s.note.trim());
  const copyAll = () =>
    copy(
      sorted.map((s) => segText(s.c) + (s.note.trim() ? `\n    ${s.note.trim()}` : '')).join('\n\n'),
      sorted.map((s) => `<p style="padding-left:.5in;text-indent:-.5in">${segHtml(s.c)}</p>${s.note.trim() ? `<p style="padding-left:.5in">${s.note.trim().replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>` : ''}`).join(''),
    );

  return (
    <>
      <div class="head">
        <h1>Citations</h1>
        <p>Paste a link, DOI or ISBN. Check the details, then add it to your bibliography. Add notes to make an annotated bibliography.</p>
      </div>
      <div class="cols">
        <div class="stack">
          <form class="row nowrap" onSubmit={find}>
            <input value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Link, DOI or ISBN" aria-label="Link, DOI or ISBN" />
            <button class="btn primary" disabled={busy || !q.trim()}><Icon name="search" size={15} /> {busy ? 'Looking…' : 'Look up'}</button>
          </form>
          {err && <p class="small bad">{err}</p>}
          <Tabs label="Source type" value={src.type} options={TYPES} onChange={(t) => set('type', t)} />
          <Field label={src.type === 'video' ? 'Channel or creator' : 'Authors, one per line (an organisation in "quotes")'}>
            <textarea rows={2} style="min-height:0" value={src.authors} onInput={(e) => set('authors', e.currentTarget.value)} placeholder={src.type === 'video' ? 'Crash Course' : 'Jane Smith\n"Doctors Without Borders"'} />
          </Field>
          <div class="fields">
            {FIELDS[src.type].map(([k, label, ph]) => (
              <Field label={label} class={k === 'title' || k === 'url' ? 'wide' : ''}>
                {k === 'accessed'
                  ? <input type="date" value={src[k]} onInput={(e) => set(k, e.currentTarget.value)} />
                  : <input value={src[k]} placeholder={ph} onInput={(e) => set(k, e.currentTarget.value)} />}
              </Field>
            ))}
          </div>
        </div>
        <div class="stack">
          <Tabs label="Citation style" value={style} options={STYLES} onChange={setStyle} />
          <p class="cite-out">{started ? <Cited segs={segs} /> : <span class="muted">Your citation shows up here.</span>}</p>
          {started && !src.title.trim() && <p class="small bad">The title is missing, so this says “Untitled”. Add it before you use this citation.</p>}
          <div class="row">
            <IconBtn icon="copy" label="Copy citation" disabled={!started || busy} onClick={() => copy(segText(segs), segHtml(segs))} />
            <button class="btn primary" disabled={!src.title.trim() || busy} onClick={save}><Icon name={editing ? 'ok' : 'plus'} size={15} /> {editing ? 'Save changes' : 'Add to bibliography'}</button>
            {(editing || src.title || src.url) && <IconBtn icon={editing ? 'close' : 'erase'} label={editing ? 'Cancel editing' : 'Clear form'} onClick={() => (setSrc(emptySource(src.type)), setEditing(null))} />}
          </div>
        </div>
      </div>

      <section>
        <div class="spread" style="margin-bottom:10px">
          <h2>Bibliography <span class="muted">· {list.length}</span></h2>
          {list.length > 0 && (
            <div class="row">
              <button class="btn sm" onClick={copyAll}><Icon name="copy" size={15} /> {withNotes ? 'Copy with notes' : 'Copy all'}</button>
              <IconBtn icon="erase" label="Remove every source" onClick={() => confirm('Remove every source?') && setList([])} />
            </div>
          )}
        </div>
        {list.length === 0 ? <p class="empty">Sources you add show up here, sorted A–Z.</p> : (
          <ol class="list bib">
            {sorted.map((s) => (
              <li>
                <div class="grow">
                  <div class="entry"><Cited segs={s.c} /></div>
                  <textarea class="note" rows={2} placeholder="Notes: what's this source about, and how will you use it?" value={s.note} onInput={(e) => {
                    const note = e.currentTarget.value;
                    setList((l) => l.map((x) => (x.id === s.id ? { ...x, note } : x)));
                  }} />
                </div>
                <IconBtn icon="pencil" label="Edit source" onClick={() => (setSrc(s.src), setEditing(s.id), scrollTo({ top: 0, behavior: 'smooth' }))} />
                <button class="icon-btn" aria-label="Remove" onClick={() => setList(list.filter((x) => x.id !== s.id))}><Icon name="trash" /></button>
              </li>
            ))}
          </ol>
        )}
      </section>
    </>
  );
}
