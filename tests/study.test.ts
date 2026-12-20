import { describe, expect, it } from 'vitest';
import { SAMPLE, cite, emptySource, gpa, neededOnFinal, parseCards, segHtml, segText, textStats } from '../src/lib/study';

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
