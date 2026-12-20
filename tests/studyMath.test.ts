import { describe, expect, it } from 'vitest';
import { calc, compile, fmt } from '../src/study/math';
import { parseMeta } from '../supabase/functions/steam/citeParse';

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
    expect(fmt(1 / 0)).toBe('∞');
    expect(fmt(1e15)).toBe('1e+15');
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
