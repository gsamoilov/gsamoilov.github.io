import { useState } from 'preact/hooks';
import { readingPace, type ReadingSession } from '../../lib/study';
import { uid, useSaved } from '../store';
import { Field, fmtDate, Icon, IconBtn, Tabs, toast } from '../ui';

type Book = {
  id: string; title: string; author: string; pages: number; cover: string;
  status: 'reading' | 'want' | 'done'; page: number; started: string; finished: string;
  rating: number; review: string; sessions: ReadingSession[]; quotes: { page: string; text: string }[];
};
const local = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => local(new Date());
const blank = (b: Partial<Book>): Book => ({ id: uid(), title: '', author: '', pages: 0, cover: '', status: 'reading', page: 0, started: today(), finished: '', rating: 0, review: '', sessions: [], quotes: [], ...b });

export function Books() {
  const [books, setBooks] = useSaved<Book[]>('books', []);
  const [goal, setGoal] = useSaved('books-goal', 12);
  const [tab, setTab] = useSaved<'reading' | 'want' | 'done'>('books-tab', 'reading');
  const [adding, setAdding] = useState(false);
  const put = (b: Book) => setBooks((l) => l.map((x) => (x.id === b.id ? b : x)));
  const year = String(new Date().getFullYear());
  const doneThisYear = books.filter((b) => b.status === 'done' && b.finished.startsWith(year)).length;
  // pages read in the last 7 days, across all books
  const weekAgo = local(new Date(Date.now() - 6 * 864e5));
  const pagesWeek = books.flatMap((b) => b.sessions).filter((s) => s.date >= weekAgo).reduce((t, s) => t + Math.max(0, s.to - s.from), 0);
  const shown = books.filter((b) => b.status === tab);

  return (
    <>
      <div class="head">
        <div class="spread"><h1>Books</h1><button class="btn primary" onClick={() => setAdding(true)}><Icon name="plus" size={15} /> Add book</button></div>
        <p>What you're reading, where you're up to, and what you thought. Log each session; the reflections are yours to keep.</p>
      </div>
      <div class="stats even" style="margin-bottom:24px">
        <div class="stat"><b>{books.filter((b) => b.status === 'reading').length}</b><span>reading now</span></div>
        <div class="stat"><b>{pagesWeek}</b><span>pages in 7 days</span></div>
        <div class="stat"><b>{doneThisYear} / <input class="wpm" type="number" min="1" max="500" value={goal} aria-label="Books to read this year" onChange={(e) => setGoal(Math.max(1, Math.round(+e.currentTarget.value) || 12))} /></b><span>books in {year}</span></div>
        <div class="stat"><b>{books.filter((b) => b.status === 'done').length}</b><span>finished in all</span></div>
      </div>
      {adding && <AddBook close={() => setAdding(false)} add={(b) => (setBooks([...books, b]), setTab(b.status), setAdding(false))} />}
      <Tabs label="Shelf" value={tab} onChange={setTab} options={[['reading', 'Currently reading'], ['want', 'Want to read'], ['done', 'Finished']]} />
      <div class="stack" style="margin-top:16px">
        {shown.length === 0 && <p class="empty">{tab === 'reading' ? 'Nothing on the go. Add a book to start.' : tab === 'want' ? 'Nothing saved for later.' : 'No finished books yet.'}</p>}
        {shown.map((b) => <BookCard book={b} put={put} remove={() => confirm(`Remove “${b.title}”?`) && setBooks(books.filter((x) => x.id !== b.id))} />)}
      </div>
    </>
  );
}

type Found = { title: string; author_name?: string[]; number_of_pages_median?: number; cover_i?: number };
function AddBook({ add, close }: { add: (b: Book) => void; close: () => void }) {
  const [b, setB] = useState(() => blank({}));
  const [q, setQ] = useState('');
  const [found, setFound] = useState<Found[] | null>(null);
  const search = () => {
    if (!q.trim()) return;
    setFound(null);
    fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q.trim())}&limit=6&fields=title,author_name,number_of_pages_median,cover_i`)
      .then((r) => r.json())
      .then((r) => setFound(r.docs ?? []))
      .catch(() => (setFound([]), toast('Couldn’t search right now. Fill it in yourself.')));
  };
  return (
    <div class="box stack" style="margin-bottom:24px">
      <div class="spread"><h3>Add a book</h3><IconBtn icon="close" label="Cancel" onClick={close} /></div>
      <form class="row nowrap" onSubmit={(e) => (e.preventDefault(), search())}>
        <input class="grow" value={q} onInput={(e) => setQ(e.currentTarget.value)} placeholder="Search by title or author" aria-label="Search for a book" />
        <button class="btn"><Icon name="search" size={15} /> Search</button>
      </form>
      {found && (found.length === 0 ? <p class="small muted">Nothing found. Fill in the details below.</p> : (
        <div class="found">
          {found.map((f) => (
            <button class="found-item" onClick={() => setB({ ...b, title: f.title, author: f.author_name?.slice(0, 2).join(', ') ?? '', pages: f.number_of_pages_median ?? b.pages, cover: f.cover_i ? `https://covers.openlibrary.org/b/id/${f.cover_i}-M.jpg` : '' })}>
              {f.cover_i ? <img src={`https://covers.openlibrary.org/b/id/${f.cover_i}-S.jpg`} alt="" loading="lazy" /> : <span class="cover-none" />}
              <span><b>{f.title}</b><small>{f.author_name?.[0] ?? ''}{f.number_of_pages_median ? ` · ${f.number_of_pages_median} pages` : ''}</small></span>
            </button>
          ))}
        </div>
      ))}
      <form class="stack" onSubmit={(e) => (e.preventDefault(), b.title.trim() && add({ ...b, title: b.title.trim() }))}>
        <div class="fields">
          <Field label="Title"><input value={b.title} onInput={(e) => setB({ ...b, title: e.currentTarget.value })} /></Field>
          <Field label="Author"><input value={b.author} onInput={(e) => setB({ ...b, author: e.currentTarget.value })} /></Field>
          <Field label="Pages"><input type="number" min="0" value={b.pages || ''} onInput={(e) => setB({ ...b, pages: Math.max(0, Math.round(+e.currentTarget.value) || 0) })} /></Field>
          <Field label="Shelf"><select value={b.status} onChange={(e) => setB({ ...b, status: e.currentTarget.value as Book['status'] })}><option value="reading">Currently reading</option><option value="want">Want to read</option></select></Field>
        </div>
        <div><button class="btn primary" disabled={!b.title.trim()}><Icon name="plus" size={15} /> Add</button></div>
      </form>
    </div>
  );
}

function BookCard({ book: b, put, remove }: { book: Book; put: (b: Book) => void; remove: () => void }) {
  const [open, setOpen] = useState<'' | 'log' | 'notes' | 'finish'>('');
  const [log, setLog] = useState({ to: '', min: '', note: '' });
  const [quote, setQuote] = useState({ page: '', text: '' });
  const pace = readingPace(b);
  const pct = b.pages ? Math.min(100, (b.page / b.pages) * 100) : 0;
  const toggle = (k: typeof open) => setOpen(open === k ? '' : k);
  return (
    <div class="book">
      {b.cover ? <img class="cover" src={b.cover} alt="" loading="lazy" /> : <span class="cover cover-none" aria-hidden="true"><Icon name="books" size={22} /></span>}
      <div class="stack tight" style="min-width:0">
        <div class="spread" style="align-items:flex-start">
          <span><b>{b.title}</b>{b.author && <span class="muted"> · {b.author}</span>}</span>
          <IconBtn icon="trash" label={`Remove ${b.title}`} onClick={remove} />
        </div>
        {b.status === 'reading' && (
          <>
            <div class="spread small"><span>Page <b class="num">{b.page}</b>{b.pages ? <> of <span class="num">{b.pages}</span></> : ''}</span><span class="muted">{pace ? `${Math.round(pace.perDay)} pages a day${pace.finish ? ` · done by ${fmtDate(local(pace.finish))}` : ''}` : `Started ${fmtDate(b.started)}`}</span></div>
            {b.pages > 0 && <div class="progress"><i style={{ width: `${pct}%` }} /></div>}
            <div class="row" style="margin-top:6px">
              <button class="btn sm primary" aria-expanded={open === 'log'} onClick={() => toggle('log')}><Icon name="pencil" size={14} /> Log reading</button>
              <button class="btn sm" aria-expanded={open === 'notes'} onClick={() => toggle('notes')}><Icon name="essay" size={14} /> Sessions & quotes{b.sessions.length + b.quotes.length ? ` (${b.sessions.length + b.quotes.length})` : ''}</button>
              <button class="btn sm" aria-expanded={open === 'finish'} onClick={() => toggle('finish')}><Icon name="ok" size={14} /> Finished</button>
            </div>
          </>
        )}
        {b.status === 'want' && <div class="row"><button class="btn sm primary" onClick={() => put({ ...b, status: 'reading', started: today() })}><Icon name="play" size={14} /> Start reading</button></div>}
        {b.status === 'done' && (
          <>
            <span class="small muted">Finished {b.finished ? fmtDate(b.finished) : ''}{b.sessions.length ? ` · ${b.sessions.length} sessions` : ''}</span>
            <Stars value={b.rating} set={(rating) => put({ ...b, rating })} />
            {b.review && <p class="small">{b.review}</p>}
            <div class="row"><button class="btn sm" aria-expanded={open === 'notes'} onClick={() => toggle('notes')}><Icon name="essay" size={14} /> Sessions & quotes</button></div>
          </>
        )}

        {open === 'log' && (
          <form class="stack inset" onSubmit={(e) => {
            e.preventDefault();
            const to = Math.round(+log.to);
            if (!to || to <= b.page) return toast('Enter the page you got to.');
            const s: ReadingSession = { date: today(), from: b.page, to: b.pages ? Math.min(b.pages, to) : to, ...(+log.min ? { min: Math.round(+log.min) } : {}), ...(log.note.trim() ? { note: log.note.trim() } : {}) };
            put({ ...b, page: s.to, sessions: [...b.sessions, s] });
            setLog({ to: '', min: '', note: '' });
            setOpen('');
            toast(`${s.to - s.from} pages logged`);
          }}>
            <div class="fields">
              <Field label="I got to page"><input type="number" min={b.page + 1} max={b.pages || undefined} value={log.to} onInput={(e) => setLog({ ...log, to: e.currentTarget.value })} autoFocus /></Field>
              <Field label="Minutes (optional)"><input type="number" min="1" value={log.min} onInput={(e) => setLog({ ...log, min: e.currentTarget.value })} /></Field>
            </div>
            <Field label="Reflection (optional)"><textarea rows={3} value={log.note} placeholder="What happened? What did you notice, or question? How does it connect to what you're studying?" onInput={(e) => setLog({ ...log, note: e.currentTarget.value })} /></Field>
            <div><button class="btn primary"><Icon name="ok" size={15} /> Save session</button></div>
          </form>
        )}

        {open === 'finish' && (
          <div class="stack inset">
            <Field label="Your rating"><Stars value={b.rating} set={(rating) => put({ ...b, rating })} /></Field>
            <Field label="A few lines on it (optional)"><textarea rows={3} value={b.review} placeholder="Would you recommend it? What stayed with you?" onInput={(e) => put({ ...b, review: e.currentTarget.value })} /></Field>
            <div><button class="btn primary" onClick={() => put({ ...b, status: 'done', finished: today(), page: b.pages || b.page })}><Icon name="ok" size={15} /> Move to finished</button></div>
          </div>
        )}

        {open === 'notes' && (
          <div class="stack inset">
            {b.sessions.length === 0 ? <p class="small muted">No sessions logged yet.</p> : (
              <ul class="list">
                {[...b.sessions].reverse().map((s) => (
                  <li style="display:grid;gap:2px"><span class="small"><b>{fmtDate(s.date)}</b> <span class="muted">· pages {s.from}–{s.to}{s.min ? ` · ${s.min} min` : ''}</span></span>{s.note && <span class="small">{s.note}</span>}</li>
                ))}
              </ul>
            )}
            <h3 style="margin-top:8px">Quotes</h3>
            {b.quotes.map((x, i) => (
              <blockquote class="quote"><span>“{x.text}”{x.page && <span class="muted small"> p. {x.page}</span>}</span><IconBtn icon="trash" label="Remove quote" onClick={() => put({ ...b, quotes: b.quotes.filter((_, j) => j !== i) })} /></blockquote>
            ))}
            <form class="row" onSubmit={(e) => (e.preventDefault(), quote.text.trim() && (put({ ...b, quotes: [...b.quotes, { page: quote.page.trim(), text: quote.text.trim() }] }), setQuote({ page: '', text: '' })))}>
              <input class="grow" style="flex:3 1 220px" value={quote.text} onInput={(e) => setQuote({ ...quote, text: e.currentTarget.value })} placeholder="A line worth keeping" aria-label="Quote" />
              <input style="flex:0 1 80px" value={quote.page} onInput={(e) => setQuote({ ...quote, page: e.currentTarget.value })} placeholder="Page" aria-label="Page" />
              <IconBtn icon="plus" label="Save quote" primary disabled={!quote.text.trim()} />
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

const Stars = ({ value, set }: { value: number; set: (n: number) => void }) => (
  <div class="stars" role="radiogroup" aria-label="Rating">
    {[1, 2, 3, 4, 5].map((n) => <button role="radio" aria-checked={value === n} aria-label={`${n} out of 5`} class={n <= value ? 'on' : ''} onClick={() => set(value === n ? 0 : n)}><Icon name="star" size={18} /></button>)}
  </div>
);
