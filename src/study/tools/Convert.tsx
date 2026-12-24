import { useEffect, useRef, useState } from 'preact/hooks';
import { ACCEPT, convert, extOf, kindOf, stop, targets, type Kind } from '../../lib/convert';
import { uid } from '../store';
import { Icon, IconBtn, toast } from '../ui';

type Item = { id: string; file: File; kind: Kind; to: string; state: 'ready' | 'working' | 'done' | 'failed'; p: number; url?: string; size?: number; error?: string };
const size = (b: number) => (b < 1e6 ? `${Math.max(1, Math.round(b / 1e3))} KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e9).toFixed(2)} GB`);
const newName = (i: Item) => `${i.file.name.replace(/\.[a-z0-9]+$/i, '')}.${i.to}`;
const save = (i: Item) => Object.assign(document.createElement('a'), { href: i.url, download: newName(i) }).click();

export function Convert() {
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const now = useRef(items);
  now.current = items;
  const pick = useRef<HTMLInputElement>(null);
  const put = (id: string, patch: Partial<Item>) => setItems((l) => l.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const add = (files: FileList | null | undefined) => {
    const list = [...(files ?? [])], known = list.flatMap((file) => {
      const kind = kindOf(file);
      return kind ? [{ id: uid(), file, kind, to: targets(kind, file.name)[0][1][0], state: 'ready' as const, p: 0 }] : [];
    });
    if (known.length < list.length) toast('Only pictures, sound and video work here.');
    setItems((l) => [...l, ...known]);
  };
  const ready = items.filter((i) => i.state === 'ready'), done = items.filter((i) => i.state === 'done');
  const run = async () => {
    setBusy(true);
    // one at a time, looking again each round: files can be added, changed or removed meanwhile
    for (let i: Item | undefined; (i = now.current.find((x) => x.state === 'ready')); ) {
      const { id, file, kind, to } = i;
      put(id, { state: 'working', p: 0 });
      await convert(file, kind, to, (p) => put(id, { p }))
        .then((b) => put(id, { state: 'done', url: URL.createObjectURL(b), size: b.size }), (e) => put(id, { state: 'failed', error: e.message }));
      await new Promise((r) => setTimeout(r, 30)); // lets the list catch up
    }
    setBusy(false);
  };
  const remove = (i: Item) => {
    if (i.state === 'working') stop();
    if (i.url) URL.revokeObjectURL(i.url);
    setItems((l) => l.filter((x) => x.id !== i.id));
  };
  const retarget = (i: Item, to: string) => {
    if (i.url) URL.revokeObjectURL(i.url);
    put(i.id, { to, state: 'ready', url: undefined, error: undefined });
  };
  useEffect(() => {
    if (!busy) return;
    const warn = (e: Event) => e.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [busy]);

  return (
    <>
      <div class="head">
        <h1>Converter</h1>
        <p>Change pictures, sound and video to another format, or take the sound out of a video. Everything happens on this device, so your files aren't sent anywhere.</p>
      </div>
      <input ref={pick} type="file" multiple hidden accept={ACCEPT} onChange={(e) => (add(e.currentTarget.files), (e.currentTarget.value = ''))} />
      <button class={`drop${over ? ' over' : ''}`} onClick={() => pick.current!.click()}
        onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={(e) => (e.preventDefault(), setOver(false), add(e.dataTransfer?.files))}>
        <Icon name="plus" size={22} />
        <span>Drop files here, or click to choose them</span>
      </button>
      {items.length > 0 && (
        <>
          <ul class="list" style="margin-top:20px">
            {items.map((i) => (
              <li class="conv" key={i.id}>
                <span class="grow"><span class="conv-name">{i.file.name}</span>
                  {i.state === 'failed' ? <small class="bad" role="alert">{i.error}</small>
                    : i.state === 'working' ? <span class="progress" role="progressbar" aria-label={`Converting ${i.file.name}`} aria-valuenow={Math.round(i.p * 100)}><i style={`width:${i.p * 100}%`} /></span>
                    : <small>{size(i.file.size)}{i.state === 'done' && ` → ${size(i.size!)}`}</small>}
                </span>
                <span class="tag num">{extOf(i.file.name).toUpperCase() || '?'}</span>
                <Icon name="next" />
                <select value={i.to} disabled={i.state === 'working'} aria-label={`Convert ${i.file.name} to`} onChange={(e) => retarget(i, e.currentTarget.value)}>
                  {targets(i.kind, i.file.name).map(([g, list]) => <optgroup label={g}>{list.map((t) => <option value={t}>{t.toUpperCase()}</option>)}</optgroup>)}
                </select>
                {i.state === 'done' ? <IconBtn icon="save" label={`Download ${newName(i)}`} primary onClick={() => save(i)} />
                  : i.state === 'failed' ? <IconBtn icon="reset" label="Try again" onClick={() => retarget(i, i.to)} />
                  : <span class="conv-gap num small muted">{i.state === 'working' && (i.p > 0 ? `${Math.round(i.p * 100)}%` : '…')}</span>}
                <IconBtn icon="close" label={i.state === 'working' ? 'Stop' : `Remove ${i.file.name}`} onClick={() => remove(i)} />
              </li>
            ))}
          </ul>
          <div class="row" style="margin-top:16px">
            <button class="btn primary" disabled={busy || !ready.length} onClick={run}><Icon name="convert" size={15} /> {busy ? 'Converting…' : 'Convert'}</button>
            {done.length > 1 && <button class="btn" onClick={() => done.forEach(save)}><Icon name="save" size={15} /> Download all</button>}
          </div>
        </>
      )}
      <p class="small muted" style="margin-top:16px;max-width:62ch">The first sound or video takes longer, while a 12 MB converter loads. Long videos can take several minutes. Uses <a href="https://ffmpeg.org" target="_blank" rel="noopener noreferrer">FFmpeg</a>.</p>
    </>
  );
}
