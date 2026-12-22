// Spelling and grammar with Harper (https://writewithharper.com, Apache 2.0): rules and a dictionary, no AI. It runs in this
// browser, so the essay isn't sent anywhere. About 8 MB to fetch, so only the essay page loads it, once there's text to check.
import type { Lint, Linter } from 'harper.js';
import type { Issue } from './study';

export const DIALECTS = ['American', 'British', 'Australian', 'Canadian', 'Indian'] as const;
export type DialectName = (typeof DIALECTS)[number];
export const guessDialect = (lang: string): DialectName => ({ US: 'American', AU: 'Australian', NZ: 'Australian', CA: 'Canadian', IN: 'Indian' } as const)[lang.split('-')[1] as 'US'] ?? 'British';

const SPELLING = ['Spelling', 'Typo'];
const TASTE = ['Readability', 'Style', 'Enhancement', 'Redundancy']; // the words to avoid cover these

/** Harper's finding as one of ours: Replace is the new text, Remove is '', InsertAfter keeps what's there. */
function toIssue(text: string, l: Lint): Issue {
  const { start, end } = l.span(), here = text.slice(start, end), kind = SPELLING.includes(l.lint_kind()) ? 'spelling' : 'grammar';
  const options = l.suggestions().map((s) => (s.kind() === 2 ? here + s.get_replacement_text() : s.kind() === 1 ? '' : s.get_replacement_text()));
  const seen = new Set<string>();
  return { start, end, kind, text: here, fix: { options: options.filter((o) => !seen.has(o.trim()) && seen.add(o.trim())).slice(0, 5), advice: l.message().replace(/`([^`]*)`/g, '“$1”') } };
}

/** null: the text isn't in English. */
export async function check(linter: Linter, text: string): Promise<Issue[] | null> {
  if (!(await linter.isLikelyEnglish(text))) return null;
  // its own way with overlaps lets "this sentence is long" hide every mistake in the sentence, so they're settled here
  const lints = (await linter.lint(text, { language: 'plaintext', dedup: false })).filter((l) => !TASTE.includes(l.lint_kind()));
  const rank = (l: Lint) => +(l.lint_kind() === 'Spelling'); // "todays": the missing apostrophe says more than "not in the dictionary"
  const out: Issue[] = [];
  for (const l of lints.sort((a, b) => rank(a) - rank(b))) {
    const i = toIssue(text, l);
    if (!out.some((o) => o.start < i.end && i.start < o.end)) out.push(i);
  }
  return out.sort((a, b) => a.start - b.start);
}

type Reply = { id: number; found?: Issue[] | null; error?: string };
let worker: Worker | null = null, sent = 0;
const waiting = new Map<number, { resolve: (found: Issue[] | null) => void; reject: (e: Error) => void }>();
/** check(), in a worker so typing stays smooth. (Harper's own worker fetches those 8 MB twice, and hangs if that fails.) */
export function checkInWorker(text: string, dialect: DialectName): Promise<Issue[] | null> {
  if (!worker) {
    const w = (worker = new Worker(new URL('./grammarWorker.ts', import.meta.url), { type: 'module' }));
    // start afresh next time
    const fail = (message: string) => {
      w.terminate();
      if (worker === w) worker = null;
      for (const { reject } of waiting.values()) reject(new Error(message));
      waiting.clear();
    };
    w.onerror = (e) => fail(e.message);
    w.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.error) return fail(data.error);
      waiting.get(data.id)?.resolve(data.found ?? null);
      waiting.delete(data.id);
    };
  }
  const id = ++sent;
  worker.postMessage({ id, text, dialect });
  return new Promise((resolve, reject) => waiting.set(id, { resolve, reject }));
}

/** What "Ignore" remembers: a word anywhere, or a grammar point in this particular place. */
export const ignoreKey = (text: string, i: Issue) => (i.kind === 'spelling' ? i.text.toLowerCase() : text.slice(Math.max(0, i.start - 15), i.end + 15));
