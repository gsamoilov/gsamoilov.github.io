import { afterEach, describe, expect, it, vi } from 'vitest';
import { lookup, hideStops, dueCards, nextGap, parseNames, searchableSentences, SAMPLE, applyFix, suggest, cite, emptySource, gpa, neededOnFinal, parseCards, segHtml, segText, textStats } from '../src/lib/study';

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
  it('IB counts exactly six subjects, three or four at HL', () => {
    const seven = [...Array(7)].map((_, i) => ({ name: 's' + i, level: i < 3 ? 'HL' : 'SL', grade: 7 })) as any[];
    expect(ibResult(seven, 'A', 'A')).toMatchObject({ total: 45, passes: false });
    expect(ibResult(seven.slice(0, 6), 'A', 'A').passes).toBe(true);
    expect(ibResult(seven.slice(0, 6).map((x) => ({ ...x, level: 'HL' })), 'A', 'A').problems).toEqual(['Three or four subjects must be HL (you have 6).']);
    // the third HL stays in even though it's the lowest grade
    expect(ibResult(seven.map((x, i) => (i === 2 ? { ...x, grade: 4 } : x)), '', '').total).toBe(39);
    expect(ibResult([], '', '').total).toBe(0);
  });
  it('UCAS', () => expect(ucasPoints([{ kind: 'A level', grade: 'A*' }, { kind: 'A level', grade: 'B' }, { kind: 'EPQ', grade: 'A' }])).toBe(120));
});

it('study plan learns topics early, repeats them, and keeps a review day', () => {
  const plan = studyPlan(['a', 'b', 'c'], '2027-02-18', new Date(2026, 11, 20, 15)); // 60 days
  expect(plan.filter((p) => p.topics.length).map((p) => [p.date, ...p.topics])).toEqual([['2026-12-20', 'a'], ['2026-12-23', 'b'], ['2026-12-26', 'c']]);
  // a: 1, 3, 7, then 14 days apart, up to the last days
  expect(plan.filter((p) => p.again.includes('a')).map((p) => p.date)).toEqual(['2026-12-21', '2026-12-24', '2026-12-31', '2027-01-14', '2027-01-28', '2027-02-11']);
  expect(plan[plan.length - 1]).toEqual({ date: '2027-02-17', topics: [], again: ['Everything'] });
  // short on time: every topic is still in there
  expect(studyPlan(['a', 'b', 'c'], '2026-12-21', new Date(2026, 11, 20))).toEqual([{ date: '2026-12-20', topics: ['a', 'b', 'c'], again: [] }]);
  expect(studyPlan([...'abcdefgh'], '2026-12-25', new Date(2026, 11, 20)).flatMap((p) => p.topics).join('')).toBe('abcdefgh');
});

it('flashcards come back after longer and longer breaks', () => {
  let gap = 0;
  expect([5, 5, 5, 3, 1, 4, 4].map((c) => (gap = nextGap(gap, c)))).toEqual([4, 10, 25, 25, 1, 2, 4]);
  const cards = [{ front: 'a' }, { front: 'b' }, { front: 'c' }];
  expect(dueCards(cards, { a: { gap: 1, due: '2026-12-22' }, b: { gap: 4, due: '2026-12-26' } }, '2026-12-22')).toEqual({ due: [0], fresh: [2], next: '2026-12-26' });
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

describe('learning session', () => {
  it('brings unsure cards back sooner and retires a 5', async () => {
    const { relearn } = await import('../src/lib/study');
    expect(relearn([0, 1, 2, 3, 4], 1)).toEqual([1, 0, 2, 3, 4]);
    expect(relearn([0, 1, 2, 3, 4], 3)).toEqual([1, 2, 3, 4, 0]);
    expect(relearn([0, 1], 5)).toEqual([1]);
    expect(relearn([0], 2)).toEqual([0]);
  });
});

describe('calendar import', () => {
  it('reads weekly events, skips one-offs and ended ones', async () => {
    const { parseIcs } = await import('../src/lib/study');
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT', 'DTSTART;TZID=Europe/London:20260105T090000', 'DTEND;TZID=Europe/London:20260105T100000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE', 'SUMMARY:Biology', 'LOCATION:Lab 2\\, B block', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART:20260106T110000', 'DTEND:20260106T120000', 'RRULE:FREQ=WEEKLY', 'SUMMARY:Hist', ' ory [Room 4]', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART:20260107T110000', 'DTEND:20260107T120000', 'SUMMARY:Trip', 'END:VEVENT',
      'BEGIN:VEVENT', 'DTSTART:20200107T110000', 'DTEND:20200107T120000', 'RRULE:FREQ=WEEKLY;UNTIL=20200601T000000Z', 'SUMMARY:Old', 'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    expect(parseIcs(ics, new Date(2026, 11, 21))).toEqual([
      { day: 0, start: '09:00', end: '10:00', title: 'Biology', room: 'Lab 2, B block' },
      { day: 1, start: '11:00', end: '12:00', title: 'History', room: 'Room 4' },
      { day: 2, start: '09:00', end: '10:00', title: 'Biology', room: 'Lab 2, B block' },
    ]);
  });
});

describe('timetable helpers', () => {
  it('reads the room from brackets at the end of a name', async () => {
    const { splitRoom } = await import('../src/lib/study');
    expect(splitRoom('Lesson (Classroom #3)')).toEqual({ title: 'Lesson', room: 'Classroom #3' });
    expect(splitRoom('Maths [B12]', 'ignored')).toEqual({ title: 'Maths', room: 'B12' });
    expect(splitRoom('Art {Studio}')).toEqual({ title: 'Art', room: 'Studio' });
    expect(splitRoom('Chemistry', 'Lab 1')).toEqual({ title: 'Chemistry', room: 'Lab 1' });
    expect(splitRoom('(Free)')).toEqual({ title: '(Free)', room: '' });
    expect(splitRoom('Bio ()')).toEqual({ title: 'Bio ()', room: '' });
  });
  it('finds free periods between lessons, not short breaks or overlaps', async () => {
    const { freePeriods } = await import('../src/lib/study');
    const l = (start: string, end: string) => ({ id: start, day: 0, title: 'x', room: '', start, end });
    expect(freePeriods([l('11:00', '12:00'), l('09:00', '10:00'), l('12:10', '13:00'), l('13:00', '15:00'), l('13:30', '14:00'), l('15:30', '16:00')])).toEqual([
      { start: '10:00', end: '11:00', min: 60 }, { start: '15:00', end: '15:30', min: 30 },
    ]);
    expect(freePeriods([])).toEqual([]);
  });
  const at = (title: string, start: string, end: string, day = 0, room = '') => ({ id: `${title}${day}${start}`, day, title, room, start, end });
  it('finds the usual lesson length, ignoring breaks', async () => {
    const { usualLength, addMins } = await import('../src/lib/study');
    expect(usualLength([at('A', '08:00', '09:00'), at('B', '09:00', '10:00'), at('C', '10:00', '11:35'), at('D', '12:00', '13:35'), at('Lunch', '11:35', '12:20', 0), at('Lunch', '11:35', '12:20', 1), at('Lunch', '11:35', '12:20', 2)])).toBe(60);
    expect(usualLength([])).toBe(60);
    expect([addMins('09:45', 95), addMins('23:30', 60)]).toEqual(['11:20', '23:59']);
  });
  it('saves a lesson, and the others with its name where they matched', async () => {
    const { saveLesson } = await import('../src/lib/study');
    const list = [at('Lunch', '12:40', '13:25', 0, 'Hall'), at('lunch', '12:40', '13:25', 1, 'Hall'), at('Lunch', '11:30', '12:00', 4, 'Gym'), at('Math', '12:40', '13:25', 2)];
    const edited = { ...list[0], title: 'Lunch Break', start: '12:45', end: '13:30', room: 'Café', day: 3 };
    expect(saveLesson(list, edited, true).map((l) => [l.day, l.title, l.start, l.end, l.room])).toEqual([
      [3, 'Lunch Break', '12:45', '13:30', 'Café'], [1, 'Lunch Break', '12:45', '13:30', 'Café'], [4, 'Lunch Break', '11:30', '12:00', 'Gym'], [2, 'Math', '12:40', '13:25', ''],
    ]);
    expect(saveLesson(list, edited, false).slice(1)).toEqual(list.slice(1));
  });
  it('puts overlapping lessons side by side, and a break inside its lesson', async () => {
    const { placeDay } = await import('../src/lib/study');
    const place = (...l: ReturnType<typeof at>[]) => placeDay(l).map((p) => [p.l.title, p.lane, p.lanes, p.inside, p.clear]);
    expect(place(at('Snack Break', '10:15', '10:35'), at('Physics', '09:45', '11:35'), at('Math', '11:35', '12:35'))).toEqual([['Physics', 0, 1, false, 30], ['Math', 0, 1, false, 60], ['Snack Break', 0, 1, true, 20]]);
    expect(place(at('A', '09:00', '10:00'), at('B', '09:30', '10:30'), at('C', '10:00', '11:00'), at('D', '11:00', '12:00'))).toEqual([['A', 0, 2, false, 60], ['B', 1, 2, false, 60], ['C', 0, 2, false, 60], ['D', 0, 1, false, 60]]);
  });
  it('leaves meals out of the hours', async () => {
    const { weekHours, isMeal } = await import('../src/lib/study');
    expect(weekHours([at('Economics', '11:40', '13:55'), at('Lunch', '12:40', '13:25'), at('Lunch', '12:40', '13:25', 1), at('Economics', '12:00', '13:00', 2)], (l) => l.title)).toEqual({ groups: [['Economics', 150]], total: 150 });
    expect(['Snack Break', 'LUNCH', 'Breakfast club', 'Break', 'Breakdance', 'Math'].map(isMeal)).toEqual([true, true, true, true, false, false]);
  });
  it('adds up minutes a week per group', async () => {
    const { weekHours, fmtMinutes } = await import('../src/lib/study');
    const l = (title: string, start: string, end: string) => ({ id: title + start, day: 0, title, room: '', start, end });
    const w = weekHours([l('Bio', '09:00', '10:00'), l('Maths', '10:00', '10:45'), l('Bio', '11:00', '12:30')], (x) => x.title);
    expect(w).toEqual({ groups: [['Bio', 150], ['Maths', 45]], total: 195 });
    expect([fmtMinutes(150), fmtMinutes(45), fmtMinutes(120)]).toEqual(['2 h 30 min', '45 min', '2 h']);
  });
});

describe('reading pace', () => {
  it('pages a day since starting, and the finish date', async () => {
    const { readingPace } = await import('../src/lib/study');
    const now = new Date(2026, 11, 21);
    const b = { pages: 300, page: 100, started: '2026-12-12', sessions: [{ date: '2026-12-12', from: 0, to: 60 }, { date: '2026-12-20', from: 60, to: 100 }] };
    const p = readingPace(b, now)!;
    expect(p.perDay).toBe(10); // 100 pages over 10 days
    expect(p.finish).toEqual(new Date(2026, 11, 41)); // 200 pages left: 20 more days
    expect(readingPace({ ...b, sessions: [] }, now)).toBeNull();
    expect(readingPace({ ...b, page: 300 }, now)!.finish).toBeNull();
  });
});

describe('names', () => {
  const apa = (authors: string) => segText(cite({ ...emptySource('website'), authors, title: 'T', year: '2020' }, 'apa')).split(' (')[0];
  it('keeps organisations whole', () => {
    for (const org of ['Contributors to Wikimedia projects', 'World Health Organization', 'Centers for Disease Control', 'NASA', 'Marks & Spencer']) expect(apa(org)).toBe(`${org}.`);
    expect(apa('"Doctors Without Borders"')).toBe('Doctors Without Borders.');
    expect(apa('Jane Smith\nLudwig van Beethoven')).toBe('Smith, J., & Beethoven, L. v.'.replace('L. v.', 'L. V.'));
  });
  it('turns capitals into normal names, and leaves initials', () => {
    expect(parseNames("WATSON, J. D.\nJAMES O'BRIEN\nMCDONALD, ANN-MARIE\nVAN DER BERG, JD\nJane Smith")).toEqual([
      { family: 'Watson', given: 'J. D.' }, { family: "O'Brien", given: 'James' }, { family: 'McDonald', given: 'Ann-Marie' }, { family: 'van der Berg', given: 'JD' }, { family: 'Smith', given: 'Jane' },
    ]);
    expect([apa('WATSON, J. D.'), apa('WATSON, J.D.'), apa('Watson, JD')]).toEqual(Array(3).fill('Watson, J. D.'));
  });
});

describe('lookups', () => {
  const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
  const mock = (...replies: (() => Response)[]) => {
    const calls: string[] = [];
    vi.useFakeTimers();
    vi.stubGlobal('fetch', async (u: string) => (calls.push(u), (replies[calls.length - 1] ?? replies[replies.length - 1])()));
    return calls;
  };
  const run = async (q: string) => {
    const p = lookup(q).then((s) => s, (e: Error) => e.message);
    await vi.runAllTimersAsync();
    return p;
  };
  afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));
  const down = () => { throw new TypeError('Failed to fetch'); };
  it('tries again when the service is busy or unreachable', async () => {
    const calls = mock(down, () => answer({}, 503), () => answer({ message: { type: 'journal-article', title: ['DNA'], author: [{ family: 'WATSON', given: 'J. D.' }, { name: 'Doctors Without Borders' }] } }));
    expect(await run('10.1038/171737a0')).toMatchObject({ title: 'DNA', authors: 'Watson, J. D.\n"Doctors Without Borders"' });
    expect(calls.length).toBe(3);
  });
  it('falls back to doi.org and to Open Library search', async () => {
    mock(() => answer({}, 404), () => answer({ type: 'article', title: 'Attention', author: [{ family: 'Vaswani', given: 'Ashish' }] }));
    expect(await run('10.48550/arXiv.1706.03762')).toMatchObject({ title: 'Attention', authors: 'Vaswani, Ashish' });
    mock(() => answer({}), () => answer({ docs: [{ title: 'Emma', author_name: ['Jane Austen'] }] }));
    expect(await run('ISBN 978-0-14-143958-7')).toMatchObject({ type: 'book', title: 'Emma', authors: 'Jane Austen' });
  });
  it('says so when nothing answers or nothing is found', async () => {
    mock(down);
    expect(await run('9780141439587')).toMatch(/isn’t answering/);
    mock(() => answer({ docs: [] }));
    expect(await run('9780141439587')).toMatch(/No book found/);
  });
});

describe('abbreviations', () => {
  const kinds = (t: string, k: string) => findIssues(t).filter((i) => i.kind === k).map((i) => i.text);
  it('do not end sentences', () => {
    const t = 'Birds fly south (Lee, p. 5). E.g. Swallows leave in autumn. Dr. J. K. Smith et al. (2017) agree, i.e. they saw it. It rose 3.5 percent, etc. in May. It ended at 5 p.m. Then it rained.';
    expect(textStats(t).sentences).toBe(6);
    expect(hideStops(t).length).toBe(t.length);
    expect(searchableSentences('Doctors such as Dr. Smith said that all of the birds had left.')).toEqual(['Doctors such as Dr. Smith said that all of the birds had left.']);
    expect(textStats('The answer was no. Then we left. He said “stop.” She did.').sentences).toBe(4);
    expect(textStats('It cost 1,000.50 dollars, e.g. a lot - really').words).toBe(8);
  });
  it('are not pronouns', () => {
    expect(kinds('Mammals, i.e. whales, (i) in the US.', 'person')).toEqual([]);
    expect(kinds('I think i do, and it helped us.', 'person')).toEqual(['I', 'i', 'us']);
  });
  it('feelings are not passive', () => {
    expect(kinds('They were tired. He was very excited. She is indeed interested in it.', 'passive')).toEqual([]);
    expect(kinds('It was built in May. They were surprised by it.', 'passive')).toEqual(['was built', 'were surprised']);
  });
});
