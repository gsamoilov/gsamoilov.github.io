// The /study tools' logic: citations, writing checks, grades, planning. Pure functions, so they're tested on their own.

export type SourceType = 'article' | 'book' | 'website' | 'video';
export type Style = 'apa' | 'mla' | 'chicago';
export type Source = {
  type: SourceType;
  authors: string; // one per line, "First Last" or "Last, First" (videos: the channel, kept as written)
  title: string;
  container: string; // journal, website or video site
  publisher: string;
  year: string; // "2017" or "2017-10-05"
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
// words that make a name an organisation's: it's kept whole, not split into first and last names
const GROUP = /\b(organi[sz]ation|universit\p{L}+|college|institut\p{L}+|associat\p{L}+|society|foundation|department|ministry|council|committee|commission|agency|bank|bureau|cent(?:er|re)s?|contributors|editors|team|group|inc|ltd|llc|corporation|company|union|united|nations|national|international|news|museum|library|government|office|board|network|federation|services?|projects?|headquarters|laborator\p{L}+|academy|trust|alliance|of|for|the)\b|&/iu;
const caps = (s: string) => /\p{Lu}/u.test(s) && s === s.toUpperCase();
const proper = (s: string) => s.toLowerCase().replace(/(^|[\s\-'’.])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bMc(\p{L})/gu, (_, c) => `Mc${c.toUpperCase()}`);
/** "WATSON, JAMES D." to "Watson, James D.": databases often store names in capitals. Initials stay. */
function fixCase({ given, family }: Name): Name {
  if (!given) return { given, family };
  const shout = caps(family) && family.length > 1;
  return {
    family: shout ? proper(family).replace(/\b(Van|Von|Der|Den|De|Del|Di|Da|La)(?=\s)/g, (m) => m.toLowerCase()) : family,
    given: given.split(' ').map((g) => (caps(g) && !g.includes('.') && g.length > (shout ? 2 : 3) ? proper(g) : g)).join(' '),
  };
}
export function parseNames(s: string, literal = false): Name[] {
  return s.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const quoted = l.match(/^["“](.+)["”]$/)?.[1]; // quotes: "keep this whole"
    if (literal || quoted) return { family: quoted ?? l, given: '' };
    if (!l.includes(',') && GROUP.test(l)) return { family: l, given: '' };
    if (l.includes(',')) {
      const [family, ...rest] = l.split(',');
      return fixCase({ family: family.trim(), given: rest.join(',').trim() });
    }
    const parts = l.split(/\s+/);
    // a single word (an organisation, a mononym) is all family name
    return fixCase({ family: parts.pop()!, given: parts.join(' ') });
  });
}
/** An organisation's name for the authors box: in quotes only when it would be split like a person's. */
const groupLine = (name: string) => (parseNames(name)[0]?.given ? `"${name}"` : name);

// "James D.", "J.D." and "JD" are all J. D.
const initials = (given: string) => given.split(/[\s.-]+/).filter(Boolean).flatMap((g) => (/^\p{Lu}{2,3}$/u.test(g) ? [...g] : [g[0].toUpperCase()])).map((c) => `${c}.`).join(' ');
const full = (n: Name) => (n.given ? `${n.given} ${n.family}` : n.family);
const inverted = (n: Name) => (n.given ? `${n.family}, ${n.given}` : n.family);
const end = (s: string) => (/[.?!]$/.test(s) ? s : `${s}.`);
const doiUrl = (doi: string) => `https://doi.org/${doi.replace(/^https?:\/\/(dx\.)?doi\.org\//, '')}`;
const link = (src: Source) => (src.doi ? doiUrl(src.doi) : src.url);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const mlaMonth = (m: string) => (m.length > 4 ? `${m.slice(0, 3)}.` : m);
type When = { y: string; mon: string; d: number } | null;
const when = (s: string): When => {
  const m = s.trim().match(/^(\d{4})(?:-(\d{1,2})-(\d{1,2}))?/);
  return m ? { y: m[1], mon: m[2] ? MONTHS[+m[2] - 1] ?? '' : '', d: m[3] ? +m[3] : 0 } : null;
};
const apaDate = (w: When) => (!w ? 'n.d.' : w.mon && w.d ? `${w.y}, ${w.mon} ${w.d}` : w.y);
const mlaDate = (w: When) => (!w ? '' : w.mon && w.d ? `${w.d} ${mlaMonth(w.mon)} ${w.y}` : w.y);
const chiDate = (w: When) => (!w ? '' : w.mon && w.d ? `${w.mon} ${w.d}, ${w.y}` : w.y);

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
  const ns = parseNames(src.authors, src.type === 'video');
  const title = src.title.trim() || 'Untitled';
  const out: Seg[] = [];
  const push = (t: string, i = false) => t && out.push({ t, i });
  const url = link(src);
  const date = when(src.year);
  const yr = date?.y ?? '';
  const [ay, am, ad] = src.accessed.split('-').map(Number);
  const acc = src.accessed ? { d: ad, mon: MONTHS[am - 1], y: ay } : null;
  const web = src.type === 'website' || src.type === 'video';
  const italicTitle = src.type === 'book' || (web && style === 'apa');

  if (style === 'apa') {
    const who = apaAuthors(ns);
    const w = `(${web ? apaDate(date) : yr || 'n.d.'}).`;
    // no author: the title moves into the author's place
    if (who) push(`${end(who)} ${w} `);
    if (src.type === 'video') push(title, true), push(' [Video].');
    else push(end(title), italicTitle);
    if (!who) push(` ${w}`);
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
      if (yr) rest.push([{ t: yr }]);
      if (src.pages) rest.push([{ t: `${/[-–]/.test(src.pages) ? 'pp.' : 'p.'} ${src.pages}` }]);
    } else if (src.type === 'book') {
      if (src.publisher) rest.push([{ t: src.publisher }]);
      if (yr) rest.push([{ t: yr }]);
    } else {
      if (src.container) rest.push([{ t: src.container, i: true }]);
      if (src.publisher && src.publisher !== src.container) rest.push([{ t: src.publisher }]);
      if (date) rest.push([{ t: mlaDate(date) }]);
    }
    if (url) rest.push([{ t: url.replace(/^https?:\/\//, '') }]);
    rest.forEach((r, k) => {
      push(' ');
      r.forEach((s) => push(s.t, s.i));
      push(k === rest.length - 1 ? '.' : ',');
    });
    if (acc && src.type === 'website' && !date) push(` Accessed ${acc.d} ${mlaMonth(acc.mon)} ${acc.y}.`);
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
      if (yr) push(` (${yr})`);
      push(src.pages ? `: ${src.pages}.` : '.');
    }
  } else if (src.type === 'book') {
    const pub = [src.publisher, yr].filter(Boolean).join(', ');
    if (pub) push(` ${pub}.`);
  } else if (src.type === 'video') {
    push(` ${[`${src.container || 'Online'} video`, chiDate(date)].filter(Boolean).join(', ')}.`);
  } else {
    if (src.container) push(` ${end(src.container)}`);
    if (date) push(` ${chiDate(date)}.`);
    else if (acc) push(` Accessed ${acc.mon} ${acc.d}, ${acc.y}.`);
  }
  if (url) push(` ${end(url)}`);
  return out;
}

export const segText = (segs: Seg[]) => segs.map((s) => s.t).join('');
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const segHtml = (segs: Seg[]) => segs.map((s) => (s.i ? `<i>${esc(s.t)}</i>` : esc(s.t))).join('');

// ---------- lookups (Crossref and OpenLibrary answer cross-origin requests; web pages go through our server) ----------
export const isDoi = (s: string) => /^(https?:\/\/(dx\.)?doi\.org\/)?10\.\d{4,9}\/\S+$/i.test(s.trim());
const bareIsbn = (s: string) => s.replace(/^\s*isbn(?:-1[03])?:?/i, '').replace(/[\s\-‐-–]/g, '');
export const isIsbn = (s: string) => /^(97[89])?\d{9}[\dX]$/i.test(bareIsbn(s));

/** fetch, tried three times: these free services are often slow or busy for a moment. */
async function ask(url: string, headers?: Record<string, string>): Promise<Response> {
  for (let n = 1; ; n++) {
    const r = await fetch(url, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (r && r.status < 500 && r.status !== 429) return r;
    if (n === 3) throw new Error('The lookup service isn’t answering. Try again in a minute, or fill in the details yourself.');
    await new Promise((done) => setTimeout(done, n * 600));
  }
}

export async function lookup(q: string, readPage?: (url: string) => Promise<Partial<Source>>): Promise<Source> {
  q = q.trim();
  const doiInUrl = q.match(/^https?:\/\/(?:dx\.)?doi\.org\/(10\.\S+)$/i);
  if (isDoi(q) || doiInUrl) {
    const doi = doiInUrl?.[1] ?? q;
    // Crossref knows most papers; doi.org itself answers for the rest (arXiv, Zenodo) and when Crossref is down
    let w = await ask(`https://api.crossref.org/works/${encodeURIComponent(doi)}`).then(async (r) => (r.ok ? (await r.json()).message : null), () => null);
    if (!w) {
      const r = await ask(`https://doi.org/${doi}`, { accept: 'application/vnd.citationstyles.csl+json' });
      w = r.ok ? await r.json().catch(() => null) : null;
    }
    if (!w) throw new Error('No record for that DOI. Check it for typos.');
    const first = (x: string | string[] | undefined) => (Array.isArray(x) ? x[0] : x) ?? '';
    const authors = (w.author ?? []).map((a: { given?: string; family?: string; name?: string; literal?: string }) => {
      if (!a.family) return groupLine(a.name ?? a.literal ?? '');
      const n = fixCase({ family: a.family, given: a.given ?? '' });
      return n.given ? `${n.family}, ${n.given}` : n.family;
    }).filter(Boolean).join('\n');
    const book = /book|monograph/.test(w.type);
    return { ...emptySource(book ? 'book' : 'article'), authors, title: first(w.title), container: book ? '' : first(w['container-title']), publisher: w.publisher ?? '', year: String(w.issued?.['date-parts']?.[0]?.[0] ?? ''), volume: w.volume ?? '', issue: w.issue ?? '', pages: (w.page ?? '').replace('-', '–'), doi };
  }
  if (isIsbn(q)) {
    const isbn = bareIsbn(q);
    const book = (title: string, authors: string[], publisher = '', year = '') => ({ ...emptySource('book'), title, authors: authors.join('\n'), publisher, year });
    const b = await ask(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`).then(async (r) => (r.ok ? (await r.json())[`ISBN:${isbn}`] : null), () => null);
    if (b) return book(b.subtitle ? `${b.title}: ${b.subtitle}` : b.title, (b.authors ?? []).map((a: { name: string }) => a.name), b.publishers?.[0]?.name, String(b.publish_date ?? '').match(/\d{4}/)?.[0]);
    // Open Library's search runs separately, and knows editions the first address misses. Its year and publisher
    // can be another edition's, so those are left to fill in
    const r = await ask(`https://openlibrary.org/search.json?isbn=${isbn}&fields=title,subtitle,author_name&limit=1`);
    const d = r.ok ? (await r.json()).docs?.[0] : null;
    if (!d) throw new Error('No book found for that ISBN. Check it for typos, or fill in the details yourself.');
    return book(d.subtitle ? `${d.title}: ${d.subtitle}` : d.title, d.author_name ?? []);
  }
  if (/^https?:\/\/\S+$/i.test(q) || /^[\w-]+(\.[\w-]+)+\/\S*$/.test(q)) {
    const url = /^https?:/i.test(q) ? q : `https://${q}`;
    const base = { ...emptySource('website'), url, container: new URL(url).hostname.replace(/^www\./, ''), accessed: new Date().toISOString().slice(0, 10) };
    const page = readPage ? await readPage(url).catch(() => null) : null;
    if (!page) return base;
    const s = { ...base, ...Object.fromEntries(Object.entries(page).filter(([, v]) => v)) } as Source;
    // the server puts organisations in quotes; drop them where the name reads as one anyway
    s.authors = s.authors.split('\n').map((l) => (/^".+"$/.test(l) ? groupLine(l.slice(1, -1)) : l)).join('\n');
    // a scholarly page with a DOI: use the full record
    return s.doi && s.type === 'article' ? { ...s, ...(await lookup(s.doi).catch(() => ({}))), url } : s;
  }
  throw new Error('Paste a link, a DOI (10.xxxx/…) or an ISBN.');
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

/** The text with every full stop that doesn't end a sentence swapped for "․" (so positions stay the same): "e.g.", "p. 5", "Dr. Lee", "3.5". */
export function hideStops(text: string) {
  const hide = (m: string) => m.replace(/\./g, '․');
  return text
    .replace(/\.(?=[\p{L}\p{N}])/gu, '․') // inside a word or number: e.g, 3.5, bbc.co.uk
    .replace(/(?<![\p{L}․])(?:e․g|i․e|eg|ie|viz|cf|vs|approx|dr|mr|mrs|ms|prof|rev|hon|gen|sgt)\./giu, hide)
    .replace(/(?<!\p{L})(?:pp?|vols?|nos?|figs?|chs?|secs?|paras?|eds?|ca?|art)\.(?=\s*[\d(])/giu, hide)
    .replace(/(?<!\p{L})pp?\.(?=\s*[ivxlc]+\b)/giu, hide)
    // these can end a sentence too: only when the next word doesn't start with a capital (so no i flag here)
    .replace(/(?<!\p{L})(?:etc|al|[Jj]r|[Ss]r|[Ii]nc|[Ll]td|[Cc]o|[Dd]ept|est|[Ss]t|(?:\p{L}․)+\p{L})\.(?=[,;:)]|\s+[^\s\p{Lu}])/gu, hide)
    .replace(/(?<![\p{L}․])(?!I\.)\p{Lu}\.(?=\s*\p{Lu})/gu, hide); // initials: J. K. Rowling
}
const sentencesIn = (text: string) => hideStops(text).split(/[.!?…]+["”’')\]]*(?=\s|$)|\n\s*\n/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;

export function textStats(text: string, wpm = 238) {
  // "e.g", "3.5" and "1,000" are one word each
  const words = text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*(?:[.,]\p{N}+|\.\p{L}[\p{L}\p{N}'’-]*)*/gu) ?? [];
  const sentences = sentencesIn(text);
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

// ---------- words to avoid in essays ----------
export type IssueKind = 'spelling' | 'grammar' | 'filler' | 'vague' | 'informal' | 'cliche' | 'contraction' | 'person' | 'passive' | 'opener' | 'long' | 'repeat';
export type Issue = { start: number; end: number; kind: IssueKind; text: string; fix?: { options: string[]; advice: string } }; // fix: from the grammar checker
export const ISSUE_INFO: Record<IssueKind, { label: string; tip: string }> = {
  spelling: { label: 'Spelling', tip: 'Words that aren’t in the dictionary. Names and technical terms can turn up here: tap one and choose Ignore.' },
  grammar: { label: 'Grammar', tip: 'Agreement, mixed-up words, capitals and punctuation. The checker follows rules, so it can miss things and is sometimes wrong.' },
  filler: { label: 'Filler', tip: 'Intensifiers such as “very”, “really” and “basically” rarely add meaning. Remove them, or choose a more precise word.' },
  vague: { label: 'Vague', tip: 'Words such as “things”, “a lot” or “good” leave the reader to guess. Name the specific idea, amount or quality.' },
  informal: { label: 'Informal', tip: 'Conversational words such as “kids”, “cool” or “gonna” lower the register. Use the standard academic term.' },
  cliche: { label: 'Cliché', tip: 'Set phrases such as “in today’s society” are overused and add little. State your point directly.' },
  contraction: { label: 'Contraction', tip: 'Academic writing usually avoids contractions. Write “do not” rather than “don’t”.' },
  person: { label: 'I / you', tip: 'Many subjects discourage first- and second-person pronouns. Check the guidance for your course.' },
  passive: { label: 'Passive', tip: 'The passive voice can hide who performed an action. Prefer the active voice unless the agent is unknown or unimportant.' },
  opener: { label: 'Weak opener', tip: 'Openings such as “There is” or “It is … that” delay the subject of the sentence. Begin with the subject instead.' },
  long: { label: 'Long sentence', tip: 'Sentences over 35 words are harder to follow. Consider dividing this one at a natural break.' },
  repeat: { label: 'Repetition', tip: 'The same word appears three times in close succession. Vary the wording or restructure the sentence.' },
};
const WORDLISTS: [IssueKind, string[]][] = [
  ['filler', ['very', 'really', 'just', 'basically', 'actually', 'literally', 'quite', 'totally', 'extremely', 'definitely', 'simply', 'pretty much', 'kind of', 'sort of', 'in order to', 'due to the fact that', 'the fact that', 'it is important to note that', 'needless to say']],
  ['vague', ['thing', 'things', 'stuff', 'a lot', 'lots of', 'good', 'bad', 'nice', 'big', 'many people', 'society', 'etc']],
  ['informal', ['gonna', 'wanna', 'kinda', 'gotta', 'kids', 'cool', 'awesome', 'okay', 'ok', 'huge', 'super', 'tons of', 'anyways']],
  ['cliche', ['in today’s society', "in today's society", 'since the dawn of time', 'throughout history', 'at the end of the day', 'all in all', 'last but not least', 'in a nutshell', 'it goes without saying', 'each and every', 'first and foremost', 'in this day and age', 'the bottom line']],
  ['person', ['i', 'me', 'my', 'mine', 'we', 'our', 'us', 'you', 'your', 'yours']],
];
const IRREGULAR = 'been|born|broken|built|bought|caught|chosen|done|drawn|driven|eaten|fallen|felt|found|forgotten|given|gone|grown|heard|held|hidden|kept|known|laid|led|left|lost|made|meant|met|paid|put|read|run|said|seen|sent|set|shown|sold|spent|spoken|stolen|taken|taught|thought|told|understood|won|worn|written';
// "were tired" describes someone; "were built" is something done to it. With "by" after it, it's passive after all
const STATES = new Set('tired excited bored interested worried scared pleased surprised confused married determined concerned convinced ashamed amazed annoyed disappointed embarrassed exhausted frightened relaxed satisfied shocked thrilled delighted dedicated devoted committed experienced talented skilled educated advanced complicated detailed limited related supposed used prepared motivated frustrated depressed relieved crowded aged red bed need indeed hundred naked wicked sacred'.split(' '));
const STOP = new Set('the a an and or but of to in on at for with by from as is are was were be been it its this that these those they them their he she his her not no so if then than there which who whom what when where while also into over under about after before more most such can could would should may might will shall do does did has have had i you we our your my me us'.split(' '));

export function findIssues(text: string): Issue[] {
  const flat = hideStops(text); // same length, but only real sentence ends still have their full stop
  const out: Issue[] = [];
  const add = (start: number, end: number, kind: IssueKind) => out.push({ start, end, kind, text: text.slice(start, end) });
  for (const [kind, words] of WORDLISTS) {
    const re = new RegExp(`(?<![\\p{L}'’])(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?![\\p{L}'’])`, 'giu');
    for (const m of flat.matchAll(re)) {
      const [i, j] = [m.index!, m.index! + m[0].length];
      // not pronouns: the "i" of "i.e." or "(i)", and the US
      if (kind === 'person' && (m[0] === 'US' || flat[j] === '․' || flat[i - 1] === '․' || (m[0] === 'i' && flat[i - 1] === '(' && flat[j] === ')'))) continue;
      add(i, j, kind);
    }
  }
  for (const m of text.matchAll(/\b\p{L}+(?:n['’]t|['’](?:re|ve|ll|d|m|s))\b/giu)) {
    // "John's" is a possessive, not a contraction: only flag the usual short words
    if (/['’]s$/i.test(m[0]) && !/^(it|that|there|what|here|who|he|she|let)['’]s$/i.test(m[0])) continue;
    add(m.index!, m.index! + m[0].length, 'contraction');
  }
  for (const m of text.matchAll(new RegExp(`\\b(am|is|are|was|were|be|been|being)\\s+(\\w+ly\\s+)?(\\w+ed|${IRREGULAR})\\b(\\s+by\\b)?`, 'gi'))) {
    if (STATES.has(m[3].toLowerCase()) && !m[4]) continue;
    add(m.index!, m.index! + m[0].length - (m[4]?.length ?? 0), 'passive');
  }
  // "There is/are…", "It is/was…" at the start of a sentence
  for (const m of flat.matchAll(/(?:^|[.!?]\s+|\n)((?:there)\s+(?:is|are|was|were)|it\s+(?:is|was))\b/gi)) {
    const start = m.index! + m[0].length - m[1].length;
    add(start, start + m[1].length, 'opener');
  }
  for (const m of flat.matchAll(/[^.!?\n]+[.!?]*/g)) {
    if ((m[0].match(/[\p{L}\p{N}'’-]+/gu) ?? []).length > 35) {
      const lead = m[0].length - m[0].trimStart().length;
      add(m.index! + lead, m.index! + m[0].trimEnd().length, 'long');
    }
  }
  // the same word 3+ times within 40 words
  const words = [...text.matchAll(/[\p{L}'’]+/gu)];
  const seen = new Map<string, number[]>();
  words.forEach((w, i) => {
    const k = w[0].toLowerCase();
    if (k.length < 4 || STOP.has(k)) return;
    const at = (seen.get(k) ?? []).filter((j) => i - j < 40);
    at.push(i);
    seen.set(k, at);
    if (at.length >= 3) for (const j of at.slice(-3)) if (!out.some((o) => o.kind === 'repeat' && o.start === words[j].index)) add(words[j].index!, words[j].index! + words[j][0].length, 'repeat');
  });
  return out.sort((a, b) => a.start - b.start || b.end - a.end);
}

// ---------- fixes for a flagged word: replacements where there are clear ones, advice where there aren't ----------
const SWAPS: Record<string, string[]> = {
  // '' means "remove it"
  very: ['', 'highly', 'extremely'], really: ['', 'genuinely'], just: ['', 'only', 'merely'], basically: [''], actually: ['', 'in fact'],
  literally: [''], quite: ['', 'fairly', 'somewhat'], totally: ['', 'entirely', 'completely'], extremely: ['', 'highly'], definitely: ['', 'clearly', 'certainly'],
  simply: [''], 'pretty much': ['almost', 'largely'], 'kind of': ['somewhat', 'partly'], 'sort of': ['somewhat', 'partly'], 'in order to': ['to'],
  'due to the fact that': ['because', 'since'], 'the fact that': ['that'], 'it is important to note that': [''], 'needless to say': [''],
  'a lot': ['much', 'many', 'a great deal'], 'lots of': ['many', 'much', 'numerous'], good: ['effective', 'beneficial', 'strong', 'valuable'],
  bad: ['harmful', 'poor', 'ineffective', 'damaging'], nice: ['pleasant', 'favourable'], big: ['large', 'substantial', 'significant', 'major'], etc: ['and so on'],
  gonna: ['going to'], wanna: ['want to'], kinda: ['somewhat'], gotta: ['have to', 'must'], kids: ['children', 'young people'], cool: ['impressive', 'notable'],
  awesome: ['remarkable', 'impressive'], okay: ['acceptable', 'adequate'], ok: ['acceptable', 'adequate'], huge: ['substantial', 'vast', 'considerable'],
  super: ['highly', 'especially'], 'tons of': ['a great many', 'large amounts of'], anyways: ['anyway', 'nevertheless'],
  'all in all': ['overall', 'in summary'], 'last but not least': ['finally'], 'in a nutshell': ['in short', 'in summary'], 'each and every': ['every', 'each'],
  'first and foremost': ['first', 'above all'], 'at the end of the day': ['ultimately'], 'in this day and age': ['today', 'currently'],
  'it goes without saying': [''], 'the bottom line': ['the key point'],
};
const CONTRACTIONS: Record<string, string> = {
  "can't": 'cannot', "won't": 'will not', "shan't": 'shall not', "it's": 'it is', "that's": 'that is', "there's": 'there is', "what's": 'what is',
  "here's": 'here is', "who's": 'who is', "he's": 'he is', "she's": 'she is', "let's": 'let us', "i'm": 'I am',
};
const ADVICE: Partial<Record<IssueKind, string>> & Record<string, string> = {
  thing: 'Name the specific object, idea or factor you mean.',
  things: 'Name the specific objects, ideas or factors you mean.',
  stuff: 'Name the specific material, evidence or ideas you mean.',
  'many people': 'Say who, and how many if you know: “most voters”, “62% of respondents”.',
  society: 'Say which group: a country, a generation, a profession.',
  'a lot': 'Give the exact quantity if you have it, or use “much” or “many”.',
  'lots of': 'Give the exact quantity if you have it, or use “many” or “much”.',
  cliche: 'Delete the phrase and open with your actual claim.',
  person: 'Rephrase without the pronoun: “I believe X” becomes “X”; “you can see” becomes “this shows”.',
  passive: 'Put whoever did the action first: “the dog ate the cake”, not “the cake was eaten by the dog”.',
  opener: 'Start with the real subject: “There are many causes of X” becomes “X has many causes”.',
  long: 'Split it in two where a new idea begins, or cut a clause that repeats something earlier.',
  repeat: 'Use a pronoun or a synonym for one of the uses, or merge the sentences.',
  contraction: 'Write both words out in full.',
  filler: 'Remove it, or pick a more precise word.',
  vague: 'Be specific: say exactly what, or how much.',
  informal: 'Use the standard, formal term.',
};
const matchCase = (src: string, rep: string) => (rep && /^[A-Z]/.test(src) && src !== 'I' ? rep[0].toUpperCase() + rep.slice(1) : rep);

/** Replacements for a flagged passage ('' = remove it) and one line of advice. */
export function suggest(i: Issue): { options: string[]; advice: string } {
  if (i.fix) return i.fix;
  const key = i.text.toLowerCase().replace(/’/g, "'");
  let options: string[] = [];
  if (i.kind === 'contraction') {
    const full = CONTRACTIONS[key] ?? (key.endsWith("n't") ? key.slice(0, -3) + ' not' : key.replace(/'re$/, ' are').replace(/'ve$/, ' have').replace(/'ll$/, ' will').replace(/'d$/, ' would').replace(/'m$/, ' am'));
    if (full !== key) options = [full];
  } else if (i.kind !== 'person' && i.kind !== 'repeat') options = SWAPS[key] ?? [];
  return { options: options.map((o) => matchCase(i.text, o)), advice: ADVICE[key] ?? ADVICE[i.kind] };
}

/** `text` with the issue replaced by `rep`; removing a word also removes the space it leaves behind. */
export function applyFix(text: string, i: Pick<Issue, 'start' | 'end'>, rep: string) {
  let { start, end } = i;
  // only a word leaves a space behind, not a stray comma or space
  if (!rep && /^[\p{L}\p{N}].*[\p{L}\p{N}]$|^[\p{L}\p{N}]$/u.test(text.slice(start, end))) {
    if (text[end] === ' ') end++;
    else if (text[start - 1] === ' ') start--;
    // removing the first word of a sentence: capitalise the next one
    const out = text.slice(0, start) + text.slice(end);
    return /(^|[.!?]\s+)$/.test(text.slice(0, start)) ? out.slice(0, start) + out.charAt(start).toUpperCase() + out.slice(start + 1) : out;
  }
  return text.slice(0, start) + rep + text.slice(end);
}

// ---------- plagiarism: shared runs of words between a text and its sources ----------
const tokens = (s: string) => [...s.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ w: m[0].toLowerCase(), start: m.index!, end: m.index! + m[0].length }));
/** Spans of `text` that appear word-for-word (at least `n` words in a row) in `source`, and the share of words they cover. */
export function overlap(text: string, source: string, n = 6) {
  const a = tokens(text), b = tokens(source).map((t) => t.w);
  const grams = new Set<string>();
  for (let i = 0; i + n <= b.length; i++) grams.add(b.slice(i, i + n).join(' '));
  const hit = new Array(a.length).fill(false);
  for (let i = 0; i + n <= a.length; i++) if (grams.has(a.slice(i, i + n).map((t) => t.w).join(' '))) for (let k = i; k < i + n; k++) hit[k] = true;
  const spans: { start: number; end: number }[] = [];
  hit.forEach((h, i) => {
    if (!h) return;
    const last = spans[spans.length - 1];
    if (last && hit[i - 1]) last.end = a[i].end;
    else spans.push({ start: a[i].start, end: a[i].end });
  });
  return { spans, share: a.length ? hit.filter(Boolean).length / a.length : 0 };
}
/** The longest sentences: the ones worth searching for word-for-word online. */
export const searchableSentences = (text: string, max = 8) =>
  (hideStops(text).match(/[^.!?\n]+[.!?]?/g) ?? []).map((s) => s.replace(/․/g, '.').trim()).filter((s) => s.split(/\s+/).length >= 8).sort((x, y) => y.length - x.length).slice(0, max);

// ---------- IB Diploma ----------
// Theory of Knowledge × Extended Essay → core points (null: a failing E)
const CORE: Record<string, Record<string, number>> = { A: { A: 3, B: 3, C: 2, D: 2 }, B: { A: 3, B: 2, C: 2, D: 1 }, C: { A: 2, B: 2, C: 1, D: 0 }, D: { A: 2, B: 1, C: 0, D: 0 } };
export const corePoints = (tok: string, ee: string) => (tok && ee ? CORE[tok]?.[ee] ?? null : 0);
export type IbSubject = { name: string; level: 'HL' | 'SL'; grade: number };
/** Every way to leave one out, until six are left. */
const sixes = <T,>(l: T[], from = 0): T[][] => (l.length <= 6 ? [l] : l.slice(from).flatMap((_, i) => sixes(l.filter((_, k) => k !== from + i), from + i)));
const hlCount = (l: IbSubject[]) => l.filter((s) => s.level === 'HL').length;
export function ibResult(subjects: IbSubject[], tok: string, ee: string) {
  const all = subjects.filter((s) => s.grade >= 1 && s.grade <= 7);
  // the diploma counts six subjects: with more, the best six, keeping to three or four HL when that's possible
  const points = (l: IbSubject[]) => l.reduce((n, s) => n + s.grade, 0);
  const fits = (l: IbSubject[]) => +(hlCount(l) === 3 || hlCount(l) === 4);
  const graded = sixes(all).reduce((best, l) => (fits(l) - fits(best) || points(l) - points(best)) > 0 ? l : best);
  const core = corePoints(tok, ee);
  const total = points(graded) + (core ?? 0);
  const hl = graded.filter((s) => s.level === 'HL').map((s) => s.grade).sort((a, b) => b - a);
  const sl = graded.filter((s) => s.level === 'SL').map((s) => s.grade);
  const problems: string[] = [];
  if (all.length < 6) problems.push(`Add all six subjects (${all.length} so far).`);
  if (all.length > 6) problems.push(`The diploma is exactly six subjects and you have ${all.length}. Only the best six are counted here.`);
  if (all.length >= 6 && !fits(graded)) problems.push(`Three or four subjects must be HL (you have ${hl.length}).`);
  if (core === null) problems.push('An E in TOK or the Extended Essay fails the diploma.');
  if (total < 24) problems.push('At least 24 points are needed.');
  if (graded.some((s) => s.grade === 1)) problems.push('A grade 1 in any subject fails the diploma.');
  if (graded.filter((s) => s.grade === 2).length >= 3) problems.push('Three or more grade 2s fail the diploma.');
  if (graded.filter((s) => s.grade <= 3).length >= 4) problems.push('Four or more grades of 3 or below fail the diploma.');
  // with four HL subjects, the best three count
  if (hl.length >= 3 && hl.slice(0, 3).reduce((a, b) => a + b, 0) < 12) problems.push('Your HL subjects need at least 12 points.');
  if (sl.length >= 2 && sl.reduce((a, b) => a + b, 0) < (sl.length === 2 ? 5 : 9)) problems.push(`Your SL subjects need at least ${sl.length === 2 ? 5 : 9} points.`);
  return { total, core, passes: problems.length === 0, problems };
}

// ---------- A level ----------
export const UCAS: Record<string, Record<string, number>> = {
  'A level': { 'A*': 56, A: 48, B: 40, C: 32, D: 24, E: 16 },
  'AS level': { A: 20, B: 16, C: 12, D: 10, E: 6 },
  EPQ: { 'A*': 28, A: 24, B: 20, C: 16, D: 12, E: 8 },
};
export const ucasPoints = (rows: { kind: string; grade: string }[]) => rows.reduce((n, r) => n + (UCAS[r.kind]?.[r.grade] ?? 0), 0);

// ---------- study planner: topics learned early, then repeated at growing gaps until the exam ----------
const DAY = 86_400_000;
export const daysUntil = (iso: string, now = new Date()) => Math.round((Date.parse(`${iso}T00:00:00`) - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / DAY);
/** The local date `days` from now as yyyy-mm-dd (not UTC: in the evening, that's often already tomorrow). */
export function isoDay(days = 0, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export type PlanDay = { date: string; topics: string[]; again: string[] };
const REPEATS = [1, 3, 7, 14]; // days until the next session on a topic; two weeks apart at most
/** A day-by-day plan starting on `start`: new topics in the first 60% of the time, at most three days apart, each one repeated. */
export function studyPlan(topics: string[], examIso: string, start = new Date()): PlanDay[] {
  const days = daysUntil(examIso, start);
  if (days < 1 || topics.length === 0) return [];
  // the last day before the exam is for going over everything, when there's room for it
  const study = days >= 2 ? days - 1 : days;
  const plan = Array.from({ length: study }, (_, i): PlanDay => ({ date: isoDay(i, start), topics: [], again: [] }));
  const step = Math.min(3, (study * 0.6) / topics.length);
  topics.forEach((t, i) => {
    let d = Math.floor(i * step);
    plan[d].topics.push(t);
    for (let k = 0; (d += REPEATS[Math.min(k, REPEATS.length - 1)]) < study; k++) plan[d].again.push(t);
  });
  if (days >= 2) plan.push({ date: isoDay(days - 1, start), topics: [], again: ['Everything'] });
  return plan.filter((p) => p.topics.length || p.again.length);
}

// ---------- quiz ----------
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\b(the|a|an)\b/g, ' ').replace(/\s+/g, ' ').trim();
function editDistance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return d[b.length];
}
/** A typed answer counts if it matches apart from case, accents, articles, punctuation and a small typo. */
export function answerMatches(typed: string, answer: string) {
  const a = norm(typed), b = norm(answer);
  if (!a) return false;
  return a === b || editDistance(a, b) <= Math.floor(b.length / 8);
}

// ---------- flashcard learning: a card comes back sooner the less sure you were; a 5 retires it ----------
const GAP = [0, 1, 3, 6, 10]; // cards until it's back, for confidence 1–4
/** The queue after rating its first card 1–5. The session is over when the queue is empty. */
export function relearn(queue: number[], confidence: number) {
  const [card, ...rest] = queue;
  if (confidence < 5) rest.splice(Math.min(GAP[confidence], rest.length), 0, card);
  return rest;
}

// ---------- spaced repetition: a card you know comes back after a longer and longer break ----------
/** A card's next review: `gap` days after its last one. */
export type Review = { gap: number; due: string };
/** Days until the next review, from the last gap (0: a new card) and how sure you were, 1–5. */
export const nextGap = (gap: number, confidence: number) =>
  Math.min(180, confidence <= 2 ? 1 : confidence === 3 ? Math.max(1, gap) : confidence === 4 ? Math.max(2, Math.round(gap * 1.8)) : Math.max(4, Math.round(gap * 2.5)));
/** A deck's cards by what they need today (reviews are kept by the card's front), and the next date something's due. */
export function dueCards(cards: { front: string }[], seen: Record<string, Review> = {}, today = isoDay()) {
  const due: number[] = [], fresh: number[] = [];
  let next = '';
  cards.forEach((c, i) => {
    const r = seen[c.front];
    if (!r) fresh.push(i);
    else if (r.due <= today) due.push(i);
    else if (!next || r.due < next) next = r.due;
  });
  return { due, fresh, next };
}

// ---------- timetable: weekly lessons, and importing them from a calendar (.ics) ----------
export type Lesson = { id: string; day: number; start: string; end: string; title: string; room: string };
/** "Lesson (Classroom #3)", "[Lab 2]" or "{B12}" at the end of a name: the bracket is the room. */
export function splitRoom(name: string, room = '') {
  const m = name.trim().match(/^(.*?)\s*(?:\(([^()]*)\)|\[([^[\]]*)\]|\{([^{}]*)\})$/);
  const inside = m && (m[2] ?? m[3] ?? m[4]).trim();
  return m && m[1] && inside ? { title: m[1], room: inside } : { title: name.trim(), room: room.trim() };
}
export const mins = (hm: string) => +hm.slice(0, 2) * 60 + +hm.slice(3, 5);
/** "09:00" and 60 minutes: "10:00" (at most 23:59). */
export function addMins(hm: string, n: number) {
  const m = Math.min(1439, mins(hm) + n);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
const length = (l: { start: string; end: string }) => Math.max(0, mins(l.end) - mins(l.start));
/** Snack Break, Lunch, Dinner…: on the timetable like any lesson, but not one in the summary. */
export const isMeal = (title: string) => /snack|lunch|dinner|breakfast|brunch|supper|recess|\bbreak\b/i.test(title);
/** The timetable's usual lesson length: the most common one of half an hour or more, the shorter on a tie. */
export function usualLength(list: Lesson[]) {
  const by = new Map<number, number>();
  for (const l of list) if (!isMeal(l.title) && length(l) >= 30) by.set(length(l), (by.get(length(l)) ?? 0) + 1);
  return [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 60;
}
/** Save an edited lesson. With `others`, the ones that had its name follow: new name always, room and times where they were the same. */
export function saveLesson(list: Lesson[], l: Lesson, others: boolean): Lesson[] {
  const was = list.find((x) => x.id === l.id);
  if (!was) return list;
  return list.map((x) => {
    if (x.id === l.id) return l;
    if (!others || !sameName(x.title, was.title)) return x;
    const time = x.start === was.start && x.end === was.end ? { start: l.start, end: l.end } : {};
    return { ...x, ...time, title: l.title, room: x.room === was.room ? l.room : x.room };
  });
}
export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export type Placed = { l: Lesson; lane: number; lanes: number; inside: boolean; clear: number };
/** Where one day's lessons go: overlapping ones side by side, but a break in the middle of a lesson inside it. clear: minutes before that break. */
export function placeDay(day: Lesson[]): Placed[] {
  const sorted = [...day].sort((a, b) => a.start.localeCompare(b.start) || b.end.localeCompare(a.end));
  const hosts = new Map<Lesson, Lesson>();
  for (const l of sorted) {
    const h = isMeal(l.title) && sorted.find((x) => !isMeal(x.title) && mins(l.start) - mins(x.start) >= 15 && l.end <= x.end);
    if (h) hosts.set(l, h);
  }
  const out: Placed[] = [];
  let group: Placed[] = [], ends: string[] = [];
  const close = () => (group.forEach((g) => (g.lanes = ends.length)), (group = []), (ends = []));
  for (const l of sorted) {
    if (hosts.has(l)) continue;
    if (ends.every((e) => e <= l.start)) close();
    let lane = ends.findIndex((e) => e <= l.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = l.end;
    const p = { l, lane, lanes: 1, inside: false, clear: length(l) };
    group.push(p), out.push(p);
  }
  close();
  for (const [l, h] of hosts) {
    const at = out.find((p) => p.l === h)!;
    at.clear = Math.min(at.clear, mins(l.start) - mins(h.start));
    out.push({ l, lane: at.lane, lanes: at.lanes, inside: true, clear: length(l) });
  }
  return out;
}
/** Minutes a week per group (a lesson's subject, or its name when it has none), most first; and the week's total. Meals don't count, nor do the parts of lessons they interrupt. */
export function weekHours(list: Lesson[], group: (l: Lesson) => string) {
  const by = new Map<string, number>(), meals = list.filter((l) => isMeal(l.title));
  for (const l of list) {
    if (isMeal(l.title)) continue;
    const eaten = meals.filter((m) => m.day === l.day).reduce((t, m) => t + Math.max(0, Math.min(mins(m.end), mins(l.end)) - Math.max(mins(m.start), mins(l.start))), 0);
    by.set(group(l), (by.get(group(l)) ?? 0) + Math.max(0, length(l) - eaten));
  }
  return { groups: [...by].sort((a, b) => b[1] - a[1]), total: [...by.values()].reduce((a, b) => a + b, 0) };
}
/** "1 h 30 min", "45 min", "2 h". */
export const fmtMinutes = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`);
/** Gaps of half an hour or more between one day's lessons (shorter ones are just getting to the next room). */
export function freePeriods(day: Lesson[]): { start: string; end: string; min: number }[] {
  const out: { start: string; end: string; min: number }[] = [];
  let end = '';
  for (const l of [...day].sort((a, b) => a.start.localeCompare(b.start))) {
    if (end && mins(l.start) - mins(end) >= 30) out.push({ start: end, end: l.start, min: mins(l.start) - mins(end) });
    if (l.end > end) end = l.end; // lessons can overlap
  }
  return out;
}
const DAYS_ICS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
/** Weekly repeating events of an iCalendar file (Google Calendar, Outlook, Apple) as lessons; day 0 is Monday. */
export function parseIcs(ics: string, now = new Date()): Omit<Lesson, 'id'>[] {
  const lines = ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  const out: Omit<Lesson, 'id'>[] = [];
  let ev: Record<string, string> | null = null;
  const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1').trim();
  // "20260105T090000Z" (UTC) or "20260105T090000" (local time as written)
  const when = (v: string) => {
    const m = v.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)/);
    if (!m) return null;
    const d = v.endsWith('Z') ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])) : new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    return { day: (d.getDay() + 6) % 7, time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` };
  };
  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') ev = {};
    else if (line === 'END:VEVENT' && ev) {
      const rule = ev.RRULE ?? '', start = when(ev.DTSTART ?? ''), end = when(ev.DTEND ?? '');
      const until = rule.match(/UNTIL=(\d{8})/)?.[1];
      const over = until && until < `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
      if (/FREQ=WEEKLY/.test(rule) && start && end && !over) {
        const days = rule.match(/BYDAY=([A-Z,]+)/)?.[1].split(',').map((d) => DAYS_ICS.indexOf(d)).filter((d) => d >= 0) ?? [start.day];
        for (const day of days) {
          const l = { day, start: start.time, end: end.time, ...splitRoom(unescape(ev.SUMMARY ?? 'Lesson'), unescape(ev.LOCATION ?? '')) };
          if (!out.some((o) => o.day === l.day && o.start === l.start && o.title === l.title)) out.push(l);
        }
      }
      ev = null;
    } else if (ev) {
      const m = line.match(/^([A-Z-]+)(?:;[^:]*)?:(.*)$/);
      if (m) ev[m[1]] = m[2];
    }
  }
  return out.sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
}

// ---------- books: reading pace and when you'll finish ----------
export type ReadingSession = { date: string; from: number; to: number; min?: number; note?: string };
/** Pages a day since you started (at least one day), and the date you'd finish at that pace; null before any reading. */
export function readingPace(b: { pages: number; page: number; started: string; sessions: ReadingSession[] }, now = new Date()) {
  const read = b.sessions.reduce((t, s) => t + Math.max(0, s.to - s.from), 0);
  if (!read || !b.started) return null;
  const [y, m, d] = b.started.split('-').map(Number);
  const days = Math.max(1, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(y, m - 1, d).getTime()) / 864e5) + 1);
  const perDay = read / days;
  const left = Math.max(0, b.pages - b.page);
  const finish = new Date(now.getFullYear(), now.getMonth(), now.getDate() + Math.ceil(left / perDay));
  return { perDay, finish: left && b.pages ? finish : null };
}
