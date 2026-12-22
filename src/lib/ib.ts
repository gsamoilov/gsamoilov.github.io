// IB numbers: how much each paper counts, where the grades start, and coursework word limits.
// Weightings are the subject guides' (checked against Clastify and Save My Exams, December 2026). Boundaries are one real recent
// session per subject: the IB sets new ones every session and time zone, so the page lets students change all of these.
export type Part = [name: string, weight: number, outOf?: number]; // percent of the grade, and the paper's marks where they're fixed
type Preset = { name: string; match: RegExp; SL: Part[]; HL: Part[]; bounds: number[]; boundsHL?: number[]; guess?: string };
const IA = 'Internal assessment';
const sciences = (sl: [number, number], hl: [number, number]) => ({
  SL: [['Paper 1', 36, sl[0]], ['Paper 2', 44, sl[1]], [IA, 20, 24]] as Part[],
  HL: [['Paper 1', 36, hl[0]], ['Paper 2', 44, hl[1]], [IA, 20, 24]] as Part[],
});
const maths = {
  SL: [['Paper 1', 40, 80], ['Paper 2', 40, 80], [IA, 20, 20]] as Part[],
  HL: [['Paper 1', 30, 110], ['Paper 2', 30, 110], ['Paper 3', 20, 55], [IA, 20, 20]] as Part[],
};
const english = {
  SL: [['Paper 1', 35, 20], ['Paper 2', 35, 30], ['Individual oral', 30, 40]] as Part[],
  HL: [['Paper 1', 35, 40], ['Paper 2', 25, 30], ['HL essay', 20, 20], ['Individual oral', 20, 40]] as Part[],
};
const TYPICAL = [75, 63, 51, 39, 27, 13]; // about the middle of the subjects below
/** bounds: the lowest percentage for a 7, 6, 5, 4, 3 and 2; boundsHL where HL has its own. guess: why there are no real ones. */
export const IB_SUBJECTS: Preset[] = [
  { name: 'Biology', match: /bio/i, ...sciences([55, 50], [75, 80]), bounds: [74, 61, 48, 36, 24, 14] },
  { name: 'Business Management', match: /business/i, SL: [['Paper 1', 35, 30], ['Paper 2', 35, 40], [IA, 30, 25]], HL: [['Paper 1', 25, 30], ['Paper 2', 30, 50], ['Paper 3', 25, 25], [IA, 20, 25]], bounds: [79, 66, 52, 39, 28, 14] },
  { name: 'Chemistry', match: /chem/i, ...sciences([55, 50], [75, 90]), bounds: [76, 64, 53, 41, 28, 16] },
  { name: 'Computer Science', match: /comp(uter)?\.? ?sci|computing|\bcs\b/i, SL: [['Paper 1', 35, 50], ['Paper 2', 35, 50], [IA, 30, 30]], HL: [['Paper 1', 40, 80], ['Paper 2', 40, 80], [IA, 20, 30]], bounds: TYPICAL, guess: 'The first exams of this course are in May 2027, so there are no real boundaries yet.' },
  { name: 'Economics', match: /econ/i, SL: [['Paper 1', 30, 25], ['Paper 2', 40, 40], [IA, 30, 45]], HL: [['Paper 1', 20, 25], ['Paper 2', 30, 40], ['Paper 3', 30, 60], [IA, 20, 45]], bounds: [76, 64, 53, 42, 31, 16] },
  { name: 'Environmental Systems and Societies', match: /\bess\b|environmental/i, SL: [['Paper 1', 25, 35], ['Paper 2', 50, 60], [IA, 25, 30]], HL: [['Paper 1', 30, 70], ['Paper 2', 50, 80], [IA, 20, 30]], bounds: [71, 60, 48, 37, 24, 12], boundsHL: [64, 54, 43, 33, 21, 11] },
  { name: 'Geography', match: /geog/i, SL: [['Paper 1', 35], ['Paper 2', 40], [IA, 25, 25]], HL: [['Paper 1', 35], ['Paper 2', 25], ['Paper 3', 20], [IA, 20, 25]], bounds: [76, 65, 53, 42, 28, 14] },
  { name: 'Global Politics', match: /politic/i, SL: [['Paper 1', 30], ['Paper 2', 40], [IA, 30]], HL: [['Paper 1', 20], ['Paper 2', 30], ['Paper 3', 30], [IA, 20]], bounds: [68, 57, 45, 34, 21, 10] },
  { name: 'History', match: /hist/i, SL: [['Paper 1', 30, 24], ['Paper 2', 45, 30], [IA, 25, 25]], HL: [['Paper 1', 20, 24], ['Paper 2', 25, 30], ['Paper 3', 35, 45], [IA, 20, 25]], bounds: [77, 63, 49, 35, 25, 11] },
  { name: 'Language A (Literature, Lang & Lit)', match: /english(?! b)|literature|lang(uage)? ?a\b|lang.*lit/i, ...english, bounds: [77, 66, 53, 41, 29, 15] },
  { name: 'Language B', match: /spanish|french|german|mandarin|english b|\bb\b/i, SL: [['Paper 1 (writing)', 25, 30], ['Paper 2 (listening and reading)', 50, 65], ['Individual oral', 25, 30]], HL: [['Paper 1 (writing)', 25, 30], ['Paper 2 (listening and reading)', 50, 65], ['Individual oral', 25, 30]], bounds: [87, 71, 56, 40, 26, 13] },
  { name: 'Maths: Analysis and Approaches', match: /\baa\b|analysis|math/i, ...maths, bounds: [74, 60, 45, 31, 20, 9] },
  { name: 'Maths: Applications and Interpretation', match: /\bai\b|applications/i, ...maths, bounds: [71, 58, 43, 30, 21, 10] },
  { name: 'Philosophy', match: /philos/i, SL: [['Paper 1', 50], ['Paper 2', 25], [IA, 25]], HL: [['Paper 1', 40], ['Paper 2', 20], ['Paper 3', 20], [IA, 20]], bounds: [78, 67, 57, 46, 28, 14] },
  { name: 'Physics', match: /phys/i, ...sciences([45, 55], [60, 90]), bounds: [69, 58, 46, 35, 22, 13] },
  { name: 'Psychology', match: /psych/i, SL: [['Paper 1', 35, 35], ['Paper 2', 35, 35], [IA, 30, 24]], HL: [['Paper 1', 25, 35], ['Paper 2', 25, 35], ['Paper 3', 30, 30], [IA, 20, 24]], bounds: TYPICAL, guess: 'The first exams of this course are in May 2027, so there are no real boundaries yet.' },
  { name: 'Another subject', match: /$^/, SL: [['Paper 1', 40], ['Paper 2', 40], [IA, 20]], HL: [['Paper 1', 40], ['Paper 2', 40], [IA, 20]], bounds: TYPICAL, guess: 'There are no boundaries for this one.' },
];
/** The preset a subject's name points to. */
export const guessSubject = (name: string) => (/\bai\b|applications/i.test(name) ? 'Maths: Applications and Interpretation' : (IB_SUBJECTS.find((s) => s.match.test(name)) ?? IB_SUBJECTS[IB_SUBJECTS.length - 1]).name);

export type Marked = { weight: number; mark: number | null; of: number };
/** The percentage over the papers that have a mark, its grade, and the average needed on the rest (or in all) for one grade more. */
export function ibGrade(parts: Marked[], bounds: number[]) {
  const done = parts.filter((p) => p.mark !== null && p.of > 0 && p.weight > 0);
  const weight = done.reduce((n, p) => n + p.weight, 0), all = parts.reduce((n, p) => n + p.weight, 0);
  if (!weight) return null;
  const earned = done.reduce((n, p) => n + (Math.min(p.mark!, p.of) / p.of) * p.weight, 0);
  // totals are rounded to a whole percentage before they're graded
  const pct = Math.round((earned / weight) * 100);
  const at = bounds.findIndex((b) => pct >= b), grade = at < 0 ? 1 : 7 - at;
  const next = grade < 7 ? bounds[7 - (grade + 1)] : null;
  return { pct, grade, covered: Math.round((weight / all) * 100), next, need: next === null || all - weight < 0.01 ? null : (((next - 0.5) / 100) * all - earned) / (all - weight) * 100 };
}

/** Coursework and its word limit; 0: no limit in words. */
export const COURSEWORK: [name: string, limit: number][] = [
  ['Extended Essay', 4000], ['TOK essay', 1600], ['TOK exhibition', 950],
  ['IA: Biology, Chemistry, Physics or ESS', 3000], ['IA: Business Management', 1800], ['IA: Computer Science', 2000], ['IA: Economics (one commentary)', 800],
  ['IA: Geography', 2500], ['IA: History', 2200], ['IA: Maths (12 to 20 pages)', 0], ['IA: Psychology', 2200], ['Other', 0],
];
