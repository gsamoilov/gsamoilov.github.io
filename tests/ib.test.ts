import { expect, it } from 'vitest';
import { guessSubject, IB_SUBJECTS, ibGrade } from '../src/lib/ib';

it('every subject adds up to 100% and has falling boundaries', () => {
  for (const s of IB_SUBJECTS) {
    for (const l of ['SL', 'HL'] as const) expect([s.name, l, s[l].reduce((n, [, w]) => n + w, 0)]).toEqual([s.name, l, 100]);
    for (const b of [s.bounds, s.boundsHL ?? s.bounds]) {
      expect(b.length).toBe(6);
      expect([...b].sort((x, y) => y - x)).toEqual(b);
    }
  }
});
it('guesses the papers from the subject name', () => {
  expect(['Biology', 'Maths AA', 'Math AI HL', 'English', 'English B', 'Spanish', 'Film', 'World history', 'Philosophy', 'Physics', 'ESS', 'Business', 'Comp Sci', 'CS HL', 'Psychology'].map(guessSubject)).toEqual(['Biology', 'Maths: Analysis and Approaches', 'Maths: Applications and Interpretation', 'Language A (Literature, Lang & Lit)', 'Language B', 'Language B', 'Another subject', 'History', 'Philosophy', 'Physics', 'Environmental Systems and Societies', 'Business Management', 'Computer Science', 'Computer Science', 'Psychology']);
});
it('weights papers and says what the next grade takes', () => {
  const b = [70, 60, 50, 40, 30, 15];
  const p = (weight: number, mark: number | null, of: number) => ({ weight, mark, of });
  expect(ibGrade([p(40, 40, 80), p(40, 60, 80), p(20, 20, 20)], b)).toEqual({ pct: 70, grade: 7, covered: 100, next: null, need: null });
  expect(ibGrade([p(40, 40, 80), p(40, 40, 80), p(20, 10, 20)], b)).toMatchObject({ pct: 50, grade: 5, next: 60, need: null });
  // 50% on 40% of the grade; a 6 takes 59.5 overall, so 39.5 of the other 60
  const r = ibGrade([p(40, 40, 80), p(40, null, 80), p(20, null, 20)], b)!;
  expect([r.grade, r.covered, r.next]).toEqual([5, 40, 60]);
  expect(r.need).toBeCloseTo((39.5 / 60) * 100);
  expect(ibGrade([p(40, null, 80)], b)).toBeNull();
  expect(ibGrade([p(100, 1, 100)], b)!.grade).toBe(1);
});
