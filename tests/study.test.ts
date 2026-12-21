import { describe, expect, it } from 'vitest';
import { SAMPLE, applyFix, suggest, cite, emptySource, gpa, neededOnFinal, parseCards, segHtml, segText, textStats } from '../src/lib/study';

const article = { ...emptySource('article'), authors: 'Jane Q. Smith\nDoe, John', title: 'Sleep and memory', container: 'Journal of Sleep', year: '2020', volume: '12', issue: '3', pages: '45–67', doi: '10.1000/xyz' };
const book = { ...emptySource('book'), authors: 'Toni Morrison', title: 'Beloved', publisher: 'Knopf', year: '1987' };

describe('citations', () => {
  it('APA', () => {
    expect(segText(cite(article, 'apa'))).toBe('Smith, J. Q., & Doe, J. (2020). Sleep and memory. Journal of Sleep, 12(3), 45–67. https://doi.org/10.1000/xyz');
    expect(segText(cite(book, 'apa'))).toBe('Morrison, T. (1987). Beloved. Knopf.');
    expect(segHtml(cite(book, 'apa'))).toContain('<i>Beloved.</i>');
    expect(segText(cite({ ...book, authors: '', year: '' }, 'apa'))).toBe('Beloved. (n.d.). Knopf.');
  });
  it('MLA', () => {
    expect(segText(cite(article, 'mla'))).toBe('Smith, Jane Q., and John Doe. “Sleep and memory.” Journal of Sleep, vol. 12, no. 3, 2020, pp. 45–67, doi.org/10.1000/xyz.');
    expect(segText(cite(book, 'mla'))).toBe('Morrison, Toni. Beloved. Knopf, 1987.');
    const web = { ...emptySource('website'), title: 'How to cite', container: 'Purdue OWL', url: 'https://owl.purdue.edu/x', accessed: '2026-12-20' };
    expect(segText(cite(web, 'mla'))).toBe('“How to cite.” Purdue OWL, owl.purdue.edu/x. Accessed 20 Dec. 2026.');
  });
  it('Chicago', () => {
    expect(segText(cite(article, 'chicago'))).toBe('Smith, Jane Q., and John Doe. “Sleep and memory.” Journal of Sleep 12, no. 3 (2020): 45–67. https://doi.org/10.1000/xyz.');
    expect(segText(cite(book, 'chicago'))).toBe('Morrison, Toni. Beloved. Knopf, 1987.');
    const seven = { ...book, authors: 'A One\nB Two\nC Three\nD Four\nE Five\nF Six\nG Seven' };
    expect(segText(cite(seven, 'chicago'))).toBe('One, A, B Two, C Three, et al. Beloved. Knopf, 1987.');
  });
});

describe('text stats', () => {
  it('counts', () => {
    const s = textStats('The cat sat. The dog ran!\n\nA new paragraph here.');
    expect([s.words, s.sentences, s.paragraphs]).toEqual([10, 3, 2]);
    expect(textStats('').words).toBe(0);
    expect(textStats(SAMPLE).words).toBe(100);
    expect(textStats(SAMPLE, 200).readMin).toBe(0.5);
  });
});

describe('grades', () => {
  it('gpa skips blank rows', () => {
    expect(gpa([{ grade: 'A', credits: 3 }, { grade: 'B', credits: 1 }, { grade: '', credits: 4 }])).toBe(3.75);
    expect(gpa([])).toBeNull();
  });
  it('needed on final', () => {
    expect(neededOnFinal(80, 25, 85)).toBe(100);
    expect(neededOnFinal(80, 0, 85)).toBeNull();
  });
});

it('flashcards', () => {
  expect(parseCards('mitosis - cell division\nbad line\nH2O: water')).toEqual([{ front: 'mitosis', back: 'cell division' }, { front: 'H2O', back: 'water' }]);
});

import { answerMatches, corePoints, findIssues, ibResult, overlap, studyPlan, ucasPoints } from '../src/lib/study';

describe('citations: videos and full dates', () => {
  const vid = { ...emptySource('video'), authors: 'Crash Course', title: 'The Cell', container: 'YouTube', year: '2017-10-05', url: 'https://www.youtube.com/watch?v=x' };
  it('all styles', () => {
    expect(segText(cite(vid, 'apa'))).toBe('Crash Course. (2017, October 5). The Cell [Video]. YouTube. https://www.youtube.com/watch?v=x');
    expect(segText(cite(vid, 'mla'))).toBe('Crash Course. “The Cell.” YouTube, 5 Oct. 2017, www.youtube.com/watch?v=x.');
    expect(segText(cite(vid, 'chicago'))).toBe('Crash Course. “The Cell.” YouTube video, October 5, 2017. https://www.youtube.com/watch?v=x.');
  });
});

describe('writing checks', () => {
  const kinds = (t: string) => findIssues(t).map((i) => `${i.kind}:${i.text}`);
  it('flags words, contractions and passive voice', () => {
    expect(kinds("It's very good stuff.")).toEqual(['contraction:It\'s', 'filler:very', 'vague:good', 'vague:stuff']);
    expect(kinds('The cake was eaten by John’s dog.')).toEqual(['passive:was eaten']);
    expect(kinds('Several thinkers believed it.')).toEqual([]);
    expect(kinds('It was late. There are reasons it is true.')).toEqual(['opener:It was', 'opener:There are']);
  });
  it('repeats and long sentences', () => {
    expect(kinds('Energy matters. Energy costs. Energy wins.').filter((k) => k.startsWith('repeat'))).toHaveLength(3);
    expect(kinds(`${'word '.repeat(36)}end.`)).toContain(`long:${'word '.repeat(36)}end.`);
  });
});

it('overlap finds copied runs', () => {
  const src = 'The mitochondria is the powerhouse of the cell and makes energy for it.';
  const r = overlap('As we know, the mitochondria is the powerhouse of the cell, says everyone.', src);
  expect(r.spans).toHaveLength(1);
  expect(r.share).toBeCloseTo(8 / 13);
  expect(overlap('Nothing in common here at all today', src).spans).toEqual([]);
});

describe('IB and A level', () => {
  it('core matrix', () => {
    expect(corePoints('A', 'A')).toBe(3);
    expect(corePoints('D', 'C')).toBe(0);
    expect(corePoints('E', 'A')).toBeNull();
  });
  it('diploma rules', () => {
    const six = (g: number[]) => g.map((grade, i) => ({ name: `S${i}`, level: (i < 3 ? 'HL' : 'SL') as 'HL' | 'SL', grade }));
    expect(ibResult(six([7, 7, 7, 7, 7, 7]), 'A', 'A')).toMatchObject({ total: 45, passes: true });
    expect(ibResult(six([4, 4, 4, 4, 4, 4]), 'C', 'C')).toMatchObject({ total: 25, passes: true });
    expect(ibResult(six([7, 7, 1, 7, 7, 7]), 'A', 'A').passes).toBe(false);
    expect(ibResult(six([3, 3, 4, 7, 7, 7]), 'A', 'A').problems).toContain('Your HL subjects need at least 12 points.');
  });
  it('UCAS', () => expect(ucasPoints([{ kind: 'A level', grade: 'A*' }, { kind: 'A level', grade: 'B' }, { kind: 'EPQ', grade: 'A' }])).toBe(120));
});

it('study plan spreads topics and keeps a review day', () => {
  const plan = studyPlan(['a', 'b', 'c', 'd'], '2026-12-25', new Date(2026, 11, 20, 15));
  expect(plan.map((p) => p.date)).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24']);
  expect(plan[4].topics).toEqual(['Review everything']);
  expect(studyPlan(['a', 'b', 'c'], '2026-12-21', new Date(2026, 11, 20))).toEqual([{ date: '2026-12-20', topics: ['a', 'b', 'c'] }]);
});

it('answers match loosely', () => {
  expect(answerMatches('The Mitochondria', 'mitochondria')).toBe(true);
  expect(answerMatches('photosynthesys', 'photosynthesis')).toBe(true);
  expect(answerMatches('osmosis', 'diffusion')).toBe(false);
  expect(answerMatches('', 'x')).toBe(false);
});

describe('fixes for flagged words', () => {
  const issue = (text: string, word: string) => findIssues(text).find((i) => i.text.toLowerCase() === word)!;
  it('offers swaps, removal and advice', () => {
    const t = 'Very good results. It was a lot of things.';
    expect(suggest(issue(t, 'very')).options).toEqual(['', 'Highly', 'Extremely']);
    expect(suggest(issue(t, 'a lot')).advice).toMatch(/exact quantity/);
    expect(suggest(issue(t, 'things'))).toEqual({ options: [], advice: expect.stringMatching(/specific/) });
    expect(suggest(issue("They don't know", "don't")).options).toEqual(['do not']);
    expect(suggest(issue("It's late", "it's")).options).toEqual(['It is']);
  });
  it('removes a word cleanly', () => {
    const t = 'Very good results. It is very good.';
    expect(applyFix(t, issue(t, 'very'), '')).toBe('Good results. It is very good.');
    const t2 = 'It is very good.';
    expect(applyFix(t2, issue(t2, 'very'), '')).toBe('It is good.');
    expect(applyFix(t2, issue(t2, 'very'), 'highly')).toBe('It is highly good.');
  });
});
