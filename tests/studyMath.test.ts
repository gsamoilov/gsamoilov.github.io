import { describe, expect, it } from 'vitest';
import { calc, compile, describe as sumUp, fitLine, fmt } from '../src/study/math';
import { pageText, parseMeta } from '../supabase/functions/steam/citeParse';

const v = (s: string, vars = {}, deg = false) => {
  const r = calc(s, vars, deg);
  return 'value' in r ? r.value : r.error;
};

describe('calculator', () => {
  it('precedence and associativity', () => {
    expect(v('2+3*4')).toBe(14);
    expect(v('-2^2')).toBe(-4);
    expect(v('2^3^2')).toBe(512);
    expect(v('(1+2)(3+4)')).toBe(21);
    expect(v('10 % 4')).toBe(2);
  });
  it('implicit multiplication, functions, constants', () => {
    expect(v('2pi')).toBeCloseTo(2 * Math.PI);
    expect(v('3x', { x: 2 })).toBe(6);
    expect(v('2sin(x)^2', { x: Math.PI / 2 })).toBeCloseTo(2);
    expect(v('sin 90', {}, true)).toBeCloseTo(1);
    expect(v('log(8, 2)')).toBeCloseTo(3);
    expect(v('5!')).toBe(120);
    expect(v('|-3|+√16')).toBe(7);
    expect(v('nCr(5,2)')).toBe(10);
    expect(v('1.5e3')).toBe(1500);
  });
  it('log bases, and sums without an answer', () => {
    expect(['log2(8)', 'log₂(8)', 'log2 8', 'log_(2)(8)', 'log10(1000)', 'log 1000'].map((x) => v(x))).toEqual([3, 3, 3, 3, 3, 3]);
    expect(v('log2')).toBeCloseTo(0.30103);
    for (const x of ['5/0', '0/0', '0^-1', 'tan(90)', 'tan(270)', 'tan(-90)', 'ln(0)', 'log(0)', 'sqrt(-1)', 'log(5, 1)']) expect([x, v(x, {}, true)]).toEqual([x, NaN]);
    expect([v('tan(pi/2)'), v('tan(101pi/2)')]).toEqual([NaN, NaN]);
    expect(v('tan(89.9999)', {}, true)).toBeGreaterThan(1e5);
    expect(v('tan(45)', {}, true)).toBeCloseTo(1);
  });
  it('errors', () => {
    expect(v('2+')).toBe('Incomplete expression');
    expect(v('(2')).toBe('Missing “)”');
    expect(v('y')).toBe('Unknown “y”');
    expect(v('2 $ 3')).toBe('Unexpected “$”');
  });
  it('compiles once for graphing', () => {
    const f = compile('x^2');
    expect([f({ x: 3 }), f({ x: -2 })]).toEqual([9, 4]);
  });
  it('formats', () => {
    expect(fmt(0.1 + 0.2)).toBe('0.3');
    expect(fmt(NaN)).toBe('undefined');
    expect(fmt(1e15)).toBe('1e+15');
  });
});

describe('statistics', () => {
  it('combinations, as a function and between numbers', () => {
    expect(['nCr(5,2)', '5 nCr 2', '5nCr2', '5 nCr (4-2)', 'ncr(5,2)'].map((x) => v(x))).toEqual([10, 10, 10, 10, 10]);
    expect([v('2nCr(5,2)'), v('3*5 nCr 2+1'), v('200 nCr 2'), v('5 nPr 2'), v('3 nCr 5'), v('3 nPr 5')]).toEqual([20, 31, 19900, 20, 0, 0]);
    expect(v('5 nCr 2.5')).toBeNaN();
  });
  it('averages, spread and distributions', () => {
    expect([v('mean(1,2,6)'), v('median(3,1,2,10)'), v('stdevp(2,4,4,4,5,5,7,9)'), v('sum(1,2,3)')]).toEqual([3, 2.5, 2, 6]);
    expect(v('stdev(2,4,4,4,5,5,7,9)')).toBeCloseTo(2.13809, 5);
    expect(v('normcdf(-1.96,1.96)')).toBeCloseTo(0.9500042097, 9);
    expect(v('normcdf(90,110,100,10)')).toBeCloseTo(0.6826894921, 9);
    expect(v('invnorm(0.975)')).toBeCloseTo(1.959963985, 8);
    expect(v('binompdf(10,0.5,5)')).toBeCloseTo(0.24609375, 12);
    expect(v('binomcdf(10,0.5,5)')).toBeCloseTo(0.623046875, 12);
    expect(sumUp([1, 2, 3, 4, 5, 6, 7])).toMatchObject({ q1: 2, q3: 6, median: 4, mode: [] });
    expect(sumUp([1, 1, 2, 2, 3])!.mode).toEqual([1, 2]);
    expect(fitLine([1, 2, 3], [3, 5, 7])).toEqual({ m: 2, b: 1, r: 1 });
    expect(fitLine([1, 1], [3, 5])).toBeNull();
  });
});

describe('page metadata for citations', () => {
  it('reads Open Graph, JSON-LD and scholarly tags', () => {
    const html = `<html><head><title>Ignored</title>
      <meta property="og:title" content="Why Bees Dance | The Science Site">
      <meta property="og:site_name" content="The Science Site">
      <meta name="author" content="By Jane Smith">
      <meta property="article:published_time" content="2024-03-09T10:00:00Z">
      <script type="application/ld+json">{"@type":"NewsArticle","author":[{"name":"Jane Smith"},{"name":"Raj Patel"}]}</script></head></html>`;
    expect(parseMeta(html, 'https://www.science.example/bees')).toMatchObject({ type: 'website', title: 'Why Bees Dance', container: 'The Science Site', year: '2024-03-09', authors: 'Jane Smith\nRaj Patel' });
    const paper = `<meta name="citation_title" content="Deep learning"><meta name="citation_author" content="LeCun, Yann"><meta name="citation_author" content="Bengio, Yoshua"><meta name="citation_journal_title" content="Nature"><meta name="citation_doi" content="10.1038/nature14539"><meta name="citation_firstpage" content="436"><meta name="citation_lastpage" content="444">`;
    expect(parseMeta(paper, 'https://nature.com/x')).toMatchObject({ type: 'article', authors: 'LeCun, Yann\nBengio, Yoshua', container: 'Nature', doi: '10.1038/nature14539', pages: '436–444' });
    expect(parseMeta('<meta property="og:type" content="video.other"><meta itemprop="datePublished" content="2017-10-05">', 'https://youtube.com/watch?v=1')).toMatchObject({ type: 'video', year: '2017-10-05', container: 'youtube.com' });
  });
});

import { merge } from '../src/study/store';
it('cloud merge keeps the newer value per key', () => {
  const a = { kv: { x: 1, y: 'old' }, at: { x: 5, y: 1 } };
  const b = { kv: { y: 'new', z: true, x: 0 }, at: { y: 9, z: 2, x: 3 } };
  expect(merge(a, b)).toEqual({ kv: { x: 1, y: 'new', z: true }, at: { x: 5, y: 9, z: 2 } });
});

it('page titles lose the site name; address-only titles are dropped', () => {
  expect(parseMeta('<title>Photosynthesis - Wikipedia</title><script type="application/ld+json">{"@type":"Article","publisher":{"name":"Wikimedia Foundation, Inc."}}</script>', 'https://en.wikipedia.org/wiki/Photosynthesis')).toMatchObject({ title: 'Photosynthesis', container: 'Wikipedia' });
  expect(parseMeta('<title>Jekyll - Hyde</title>', 'https://example.com/a').title).toBe('Jekyll - Hyde');
  expect(parseMeta('<title>https://www.youtube.com/watch?v=1</title>', 'https://www.youtube.com/watch?v=1').title).toBe('');
});

import { foldOldGrades, overall } from '../src/study/profile';
it('old grade rows fold into shared subjects', () => {
  const out = foldOldGrades([{ id: 'a', name: 'Biology' }], { ib: [{ name: 'biology', level: 'HL', grade: 6 }, { name: 'History', level: 'SL', grade: 5 }, { name: '', level: 'SL', grade: 0 }] }, 'ib');
  expect(out.map((s) => [s.name, s.level, s.grade])).toEqual([['Biology', 'HL', '6'], ['History', 'SL', '5']]);
  expect(out[0].id).toBe('a');
});
it('overall result from subjects', () => {
  const subs = [{ id: '1', name: 'A', grade: 'A', target: 'A', credits: 3 }, { id: '2', name: 'B', grade: 'B', target: 'A', credits: 1 }];
  expect(overall(subs, 'gpa', 'grade').value).toBe('3.75');
  expect(overall(subs, 'gpa', 'target').value).toBe('4.00');
  expect(overall([{ id: '1', name: 'A', grade: 'B' }], 'gpa', 'target').value).toBeNull();
  expect(overall([{ id: '1', name: 'M', level: 'A level', grade: 'A*' }], 'alevel', 'grade').value).toBe('56');
  expect(overall([], 'ib', 'grade').value).toBeNull();
});

import { termProgress } from '../src/study/tools/Home';
it('term progress', () => {
  const now = new Date(2026, 11, 20, 15);
  expect(termProgress('2026-12-01', '2027-02-28', now)).toEqual({ before: 0, week: 3, total: 13, left: 70 });
  expect(termProgress('2027-01-05', '2027-03-30', now)).toMatchObject({ before: 16, week: 0 });
  expect(termProgress('', '2027-01-01', now)).toBeNull();
});

describe('pageText', () => {
  it('keeps the article, drops scripts and menus', () => {
    const html = '<html><head><style>p{}</style><script>var x = "<p>no</p>";</script></head><body><nav><a>Home</a></nav><p>First &amp; best.</p><div>Second<br>line</div><footer>© me</footer></body></html>';
    expect(pageText(html)).toBe('First & best.\nSecond\nline');
  });
});

describe('focusSummary', () => {
  it('totals per day and counts the streak', async () => {
    const { focusSummary } = await import('../src/study/tools/Focus');
    const log = [{ date: '2026-12-19', min: 25, subject: '' }, { date: '2026-12-20', min: 25, subject: '' }, { date: '2026-12-20', min: 50, subject: 'a' }, { date: '2026-12-10', min: 25, subject: '' }];
    const s = focusSummary(log, new Date(2026, 11, 21, 15));
    expect(s.days.map((d) => d.min)).toEqual([0, 0, 0, 0, 25, 75, 0]);
    expect(s.streak).toBe(2); // nothing yet today: the run up to yesterday still counts
    expect(s.total).toBe(125);
    expect(focusSummary(log, new Date(2026, 11, 23)).streak).toBe(0);
  });
});

describe('graph rows', () => {
  it('reads the left side, limits, named functions and subscript bases', async () => {
    const { plotRows } = await import('../src/study/graph');
    const parseRow = (r: { l: string; r: string }) => plotRows([r])[0];
    const p = parseRow({ l: 'h(t)', r: 't^2 {0 < t < 3}' }) as any;
    expect([p.across, p.v, p.name, p.lo, p.hi, p.fn({ t: 2 })]).toEqual(['x', 't', 'h', 0, 3, 4]);
    expect((parseRow({ l: 'x', r: '2y {y > 1}' }) as any)).toMatchObject({ across: 'y', v: 'y', lo: 1, hi: Infinity });
    expect(parseRow({ l: 'y', r: '' })).toBeNull();
    expect(parseRow({ l: 'z+1', r: 'x' })).toHaveProperty('error');
    expect(parseRow({ l: 'y', r: 'x {x < a}' })).toHaveProperty('error');
    expect((parseRow({ l: '', r: 'log_(2)(8)' }) as any).fn({ x: 0 })).toBeCloseTo(3);
    const [, g, loop] = plotRows([{ l: 'f(x)', r: 'x+1' }, { l: 'y', r: '2f(x)' }, { l: 'g(x)', r: 'g(x)' }]) as any[];
    expect(g.fn({ x: 3 })).toBe(8);
    expect(() => loop.fn({ x: 1 })).toThrow('uses itself');
  });
  it('shows powers and subscripts as sup and sub', async () => {
    const { toHtml } = await import('../src/study/graph');
    expect(toHtml('x^2+x^(a+1)<3')).toBe('x<sup>2</sup>+x<sup>a+1</sup>&lt;3');
    expect(toHtml('log_(2)(x)^')).toBe('log<sub>2</sub>(x)^');
  });
  it('traces the logo with equations that join up into closed letters', async () => {
    const { LOGO, outlines, plotRows } = await import('../src/study/graph');
    const plots = plotRows(LOGO) as any[];
    expect(plots.every((p) => p && 'fn' in p)).toBe(true);
    const lines = outlines(plots);
    expect(lines.length).toBe(8); // seven characters, and the hole in the d
    for (const l of lines) expect(Math.hypot(l[0][0] - l.at(-1)![0], l[0][1] - l.at(-1)![1])).toBeLessThan(0.01);
  });
  it('variables work from any row, in limits too, and unknown ones are offered as sliders', async () => {
    const { plotRows } = await import('../src/study/graph');
    const [line, a, b] = plotRows([{ l: 'y', r: 'ax+b {0<x<a}' }, { l: 'a', r: '2b' }, { l: 'b', r: '3' }]) as any[];
    expect([line.fn({ x: 1 }), line.lo, line.hi, a.value, b.value]).toEqual([9, 0, 6, 6, 3]);
    expect(plotRows([{ l: 'y', r: 'mx+c' }])[0]).toMatchObject({ missing: ['m', 'c'] });
    expect(plotRows([{ l: 'y', r: 'y+m' }])[0]).not.toHaveProperty('missing'); // a slider for y makes no sense
    expect((plotRows([{ l: 'f(a)', r: 'a^2' }, { l: 'a', r: '5' }])[0] as any).fn({ a: 3 })).toBe(9);
    expect((plotRows([{ l: 'a', r: 'f(2)' }, { l: 'f(x)', r: 'cx' }, { l: 'c', r: '4' }])[0] as any).value).toBe(8);
    const bad = plotRows([{ l: 'a', r: 'b' }, { l: 'b', r: 'a' }, { l: 'e', r: '1' }, { l: 'k', r: '1' }, { l: 'k', r: '2' }, { l: 'q', r: 'x' }]) as any[];
    expect(bad.map((p) => !!p.error)).toEqual([true, true, true, false, true, true]);
  });
  it('hides the logo when something new is typed and brings it back when the graph is empty', async () => {
    const { firstGraph, minded, LOGO_ID } = await import('../src/study/graph');
    const type = (s: any, r: string) => minded(s, { ...s, rows: s.rows.map((x: any) => (x.id === 'r0' ? { ...x, r } : x)) });
    const logo = (s: any) => s.groups.find((g: any) => g.id === LOGO_ID).hidden;
    const s0 = firstGraph([]), s1 = type(s0, 'x');
    const shown = { ...s1, groups: s1.groups.map((g: any) => ({ ...g, hidden: false })) }; // the eye was pressed
    expect([logo(s0), logo(s1), logo(type(shown, 'x+1')), logo(type(s1, ''))]).toEqual([false, true, false, false]);
    expect(logo(firstGraph([{ l: 'y', r: 'x' }]))).toBe(true);
  });
  it('finds roots and intersections, and only real ones', async () => {
    const { keyPoints, plotRows } = await import('../src/study/graph');
    const at = (...rows: [string, string][]) => keyPoints(plotRows(rows.map(([l, r]) => ({ l, r }))) as any, [-10.03, 9.98], [-6, 6]).map((p) => [+p.x.toFixed(4) + 0, +p.y.toFixed(4) + 0, p.root]).sort((a: any, b: any) => a[0] - b[0]);
    expect(at(['y', 'x^2-4'])).toEqual([[-2, 0, true], [2, 0, true]]);
    expect(at(['y', '(x-1)^2'])).toEqual([[1, 0, true]]);
    expect(at(['y', 'sqrt(9-x^2)'])).toEqual([[-3, 0, true], [3, 0, true]]);
    expect(at(['y', '1/x'], ['y', 'floor(x)+0.5'])).toEqual([]);
    expect(at(['y', 'tan(x)']).map((p) => p[0])).toEqual([-9.4248, -6.2832, -3.1416, 0, 3.1416, 6.2832, 9.4248]);
    expect(at(['y', 'x'], ['y', 'x^2'])).toEqual([[0, 0, true], [1, 1, false]]);
    expect(at(['y', 'x+1'], ['x', '2'])).toEqual([[-1, 0, true], [2, 0, true], [2, 3, false]]);
    expect(at(['y', '2'], ['y', '2'])).toEqual([]);
    expect(at(['y', 'x {1<x<3}'])).toEqual([]);
  });
});
