// The /study tools' logic: citations, text stats and grade maths. Pure functions, so they're tested on their own.

export type SourceType = 'article' | 'book' | 'website';
export type Style = 'apa' | 'mla' | 'chicago';
export type Source = {
  type: SourceType;
  authors: string; // one per line, "First Last" or "Last, First"
  title: string;
  container: string; // journal or website name
  publisher: string;
  year: string;
  volume: string;
  issue: string;
  pages: string;
  url: string;
  doi: string;
  accessed: string; // yyyy-mm-dd
};
// a citation as pieces, so titles can be shown (and copied) in italics
export type Seg = { t: string; i?: boolean };

export const emptySource = (type: SourceType = 'article'): Source => ({ type, authors: '', title: '', container: '', publisher: '', year: '', volume: '', issue: '', pages: '', url: '', doi: '', accessed: '' });

type Name = { given: string; family: string };
export function parseNames(s: string): Name[] {
  return s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    if (l.includes(',')) {
      const [family, ...rest] = l.split(',');
      return { family: family.trim(), given: rest.join(',').trim() };
    }
    const parts = l.split(/\s+/);
    // a single word (an organisation, a mononym) is all family name
    return { family: parts.pop()!, given: parts.join(' ') };
  });
}

const initials = (given: string) => given.split(/[\s-]+/).filter(Boolean).map((g) => `${g[0].toUpperCase()}.`).join(' ');
const full = (n: Name) => (n.given ? `${n.given} ${n.family}` : n.family);
const inverted = (n: Name) => (n.given ? `${n.family}, ${n.given}` : n.family);
const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
const doiUrl = (doi: string) => `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`;
const link = (src: Source) => (src.doi ? doiUrl(src.doi) : src.url);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mlaMonth = (m: string) => (m.length > 4 ? `${m.slice(0, 3)}.` : m);

function apaAuthors(ns: Name[]) {
  const a = ns.map((n) => (n.given ? `${n.family}, ${initials(n.given)}` : n.family));
  if (a.length <= 1) return a[0] ?? '';
  if (a.length > 20) return `${a.slice(0, 19).join(', ')}, . . . ${a[a.length - 1]}`;
  return `${a.slice(0, -1).join(', ')}, & ${a[a.length - 1]}`;
}
function mlaAuthors(ns: Name[]) {
  if (ns.length === 0) return '';
  if (ns.length === 1) return inverted(ns[0]);
  if (ns.length === 2) return `${inverted(ns[0])}, and ${full(ns[1])}`;
  return `${inverted(ns[0])}, et al.`;
}
// Chicago 18th edition: more than six authors gives the first three and "et al."
function chicagoAuthors(ns: Name[]) {
  const a = ns.map((n, i) => (i === 0 ? inverted(n) : full(n)));
  if (ns.length > 6) return `${a.slice(0, 3).join(', ')}, et al.`;
  if (a.length <= 1) return a[0] ?? '';
  if (a.length === 2) return `${a[0]}, and ${a[1]}`;
  return `${a.slice(0, -1).join(', ')}, and ${a[a.length - 1]}`;
}

export function cite(src: Source, style: Style): Seg[] {
  const ns = parseNames(src.authors);
  const title = src.title.trim() || 'Untitled';
  const out: Seg[] = [];
  const push = (t: string, i = false) => t && out.push({ t, i });
  const url = link(src);
  const [y, m, d] = src.accessed.split('-').map(Number);
  const acc = src.accessed ? { d, mon: MONTHS[m - 1], y } : null;
  const italicTitle = src.type !== 'article' && !(src.type === 'website' && style !== 'apa');

  if (style === 'apa') {
    const who = apaAuthors(ns);
    const when = `(${src.year || 'n.d.'}).`;
    // no author: the title moves into the author's place
    if (who) push(`${end(who)} ${when} `);
    push(end(title), italicTitle);
    if (!who) push(` ${when}`);
    if (src.type === 'article') {
      if (src.container) {
        push(' ');
        push(src.container, true);
        if (src.volume) push(', '), push(src.volume, true);
        if (src.issue) push(`(${src.issue})`);
        if (src.pages) push(`, ${src.pages}`);
        push('.');
      }
    } else if (src.type === 'book') {
      if (src.publisher) push(` ${end(src.publisher)}`);
    } else if (src.container && src.container !== who) push(` ${end(src.container)}`);
    if (url) push(` ${url}`);
    return out;
  }

  if (style === 'mla') {
    const who = mlaAuthors(ns);
    if (who) push(`${end(who)} `);
    if (italicTitle) push(end(title), true);
    else push(`“${end(title)}”`);
    const rest: Seg[][] = [];
    if (src.type === 'article') {
      if (src.container) rest.push([{ t: src.container, i: true }]);
      if (src.volume) rest.push([{ t: `vol. ${src.volume}` }]);
      if (src.issue) rest.push([{ t: `no. ${src.issue}` }]);
      if (src.year) rest.push([{ t: src.year }]);
      if (src.pages) rest.push([{ t: `${src.pages.includes('-') || src.pages.includes('–') ? 'pp.' : 'p.'} ${src.pages}` }]);
    } else if (src.type === 'book') {
      if (src.publisher) rest.push([{ t: src.publisher }]);
      if (src.year) rest.push([{ t: src.year }]);
    } else {
      if (src.container) rest.push([{ t: src.container, i: true }]);
      if (src.publisher && src.publisher !== src.container) rest.push([{ t: src.publisher }]);
      if (src.year) rest.push([{ t: src.year }]);
    }
    if (url) rest.push([{ t: url.replace(/^https?:\/\//, '') }]);
    rest.forEach((r, k) => {
      push(' ');
      r.forEach((s) => push(s.t, s.i));
      push(k === rest.length - 1 ? '.' : ',');
    });
    if (acc && src.type === 'website') push(` Accessed ${acc.d} ${mlaMonth(acc.mon)} ${acc.y}.`);
    return out;
  }

  // Chicago 18, notes-bibliography style, bibliography entry
  const who = chicagoAuthors(ns);
  if (who) push(`${end(who)} `);
  if (italicTitle) push(end(title), true);
  else push(`“${end(title)}”`);
  if (src.type === 'article') {
    if (src.container) {
      push(' ');
      push(src.container, true);
      if (src.volume) push(` ${src.volume}`);
      if (src.issue) push(`, no. ${src.issue}`);
      if (src.year) push(` (${src.year})`);
      push(src.pages ? `: ${src.pages}.` : '.');
    }
  } else if (src.type === 'book') {
    const pub = [src.publisher, src.year].filter(Boolean).join(', ');
    if (pub) push(` ${pub}.`);
  } else {
    if (src.container) push(` ${end(src.container)}`);
    if (acc) push(` Accessed ${acc.mon} ${acc.d}, ${acc.y}.`);
  }
  if (url) push(` ${end(url)}`);
  return out;
}

export const segText = (segs: Seg[]) => segs.map((s) => s.t).join('');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const segHtml = (segs: Seg[]) => segs.map((s) => (s.i ? `<i>${esc(s.t)}</i>` : esc(s.t))).join('');

// ---------- lookups (both APIs answer cross-origin requests) ----------
export const isDoi = (s: string) => /^(https?:\/\/(dx\.)?doi\.org\/)?10\.\d{4,9}\/\S+$/i.test(s.trim());
export const isIsbn = (s: string) => /^(97[89])?\d{9}[\dX]$/i.test(s.replace(/[\s-]/g, ''));

export async function lookup(q: string): Promise<Source> {
  q = q.trim();
  if (isDoi(q)) {
    const doi = q.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
    const r = await fetch(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
    if (!r.ok) throw new Error('No record for that DOI.');
    const w = (await r.json()).message;
    const year = String(w.issued?.['date-parts']?.[0]?.[0] ?? '');
    const authors = (w.author ?? []).map((a: { given?: string; family?: string; name?: string }) => (a.family ? `${a.family}, ${a.given ?? ''}`.replace(/, $/, '') : a.name)).filter(Boolean).join('\n');
    const book = /book|monograph/.test(w.type);
    return { ...emptySource(book ? 'book' : 'article'), authors, title: w.title?.[0] ?? '', container: book ? '' : w['container-title']?.[0] ?? '', publisher: w.publisher ?? '', year, volume: w.volume ?? '', issue: w.issue ?? '', pages: (w.page ?? '').replace('-', '–'), doi };
  }
  if (isIsbn(q)) {
    const isbn = q.replace(/[\s-]/g, '');
    const r = await fetch(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`);
    const b = r.ok ? (await r.json())[`ISBN:${isbn}`] : null;
    if (!b) throw new Error('No book found for that ISBN.');
    return { ...emptySource('book'), authors: (b.authors ?? []).map((a: { name: string }) => a.name).join('\n'), title: b.subtitle ? `${b.title}: ${b.subtitle}` : b.title, publisher: b.publishers?.[0]?.name ?? '', year: (String(b.publish_date ?? '').match(/\d{4}/) ?? [''])[0] };
  }
  if (/^https?:\/\//i.test(q)) {
    // a web page can't be read from here (other sites block it), so the form starts with what the link gives
    const u = new URL(q);
    return { ...emptySource('website'), url: q, container: u.hostname.replace(/^www\./, ''), accessed: new Date().toISOString().slice(0, 10) };
  }
  throw new Error('Paste a DOI (10.xxxx/…), an ISBN or a link.');
}

// ---------- text stats ----------
// exactly 100 words, for timing how fast someone reads
export const SAMPLE = 'Every autumn, the monarch butterflies of North America begin an incredible journey. Millions of them leave Canada and the northern United States and fly south, sometimes covering more than four thousand kilometers. They travel to the same small forests in the mountains of central Mexico, even though none of them has ever been there before. Scientists believe the butterflies use the position of the sun and a kind of internal compass to find their way. When they arrive, they cluster on the branches of fir trees, turning the whole forest orange. In spring, they slowly head north again to breed.';
export function syllables(word: string) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 0;
  if (w.length <= 3) return 1;
  // shortcut: vowel-group count, ±1 on odd words; fine for an average over a whole text
  const n = (w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '').match(/[aeiouy]{1,2}/g) ?? []).length;
  return Math.max(1, n);
}

export function textStats(text: string, wpm = 238) {
  const words = text.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
  const sentences = Math.max(words.length ? 1 : 0, (text.match(/[^.!?]+[.!?]+(?=\s|$)/g) ?? []).length);
  const paragraphs = text.split(/\n\s*\n/).filter((p) => p.trim()).length;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  const wps = sentences ? words.length / sentences : 0;
  const spw = words.length ? syl / words.length : 0;
  return {
    words: words.length,
    chars: text.length,
    charsNoSpaces: text.replace(/\s/g, '').length,
    sentences,
    paragraphs,
    readMin: words.length / Math.max(1, wpm),
    speakMin: words.length / 130,
    ease: words.length ? Math.round(206.835 - 1.015 * wps - 84.6 * spw) : 0,
    grade: words.length ? Math.max(0, Math.round((0.39 * wps + 11.8 * spw - 15.59) * 10) / 10) : 0,
  };
}

// ---------- grades ----------
export const GRADE_POINTS: Record<string, number> = { 'A+': 4, A: 4, 'A-': 3.7, 'B+': 3.3, B: 3, 'B-': 2.7, 'C+': 2.3, C: 2, 'C-': 1.7, 'D+': 1.3, D: 1, 'D-': 0.7, F: 0 };
export function gpa(rows: { grade: string; credits: number }[]) {
  let pts = 0, cr = 0;
  for (const r of rows) {
    if (!(r.grade in GRADE_POINTS) || !(r.credits > 0)) continue;
    pts += GRADE_POINTS[r.grade] * r.credits;
    cr += r.credits;
  }
  return cr ? pts / cr : null;
}
// the score needed on the final to finish with `target`, all in percent
export const neededOnFinal = (current: number, weight: number, target: number) => (weight > 0 ? (target - current * (1 - weight / 100)) / (weight / 100) : null);

// ---------- flashcards: one per line, "term - definition" (also tab, colon or " = ") ----------
export const parseCards = (s: string) =>
  s.split('\n').map((l) => l.match(/^\s*(.+?)\s*(?:\t| [-–—=] |: )\s*(.+?)\s*$/)).filter((m): m is RegExpMatchArray => !!m).map((m) => ({ front: m[1], back: m[2] }));
