import { describe, expect, it } from 'vitest';
import { FEATURED } from '../src/data/featured';
import { steamArt } from '../src/platform/steam';

describe('featured games', () => {
  it('has unique appids', () => {
    expect(new Set(FEATURED.map((g) => g.appid)).size).toBe(FEATURED.length);
  });
});

describe('steamArt', () => {
  it('builds CDN urls from the appid', () => {
    expect(steamArt(570).cover).toBe('https://cdn.akamai.steamstatic.com/steam/apps/570/library_600x900.jpg');
  });
});

describe('secrets', () => {
  it('frontend config never contains a Steam Web API key', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/config.ts', 'utf8');
    expect(src).not.toMatch(/[0-9A-F]{32}/); // Steam keys are 32 hex chars
  });
});

import { coast, easeOut, glideMs, nearestPoint } from '../src/lib/directionalSnap';
describe('slider glide', () => {
  it('eases out and ends exactly on target', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(0.5)).toBeCloseTo(0.5);
  });
  it('longer distances glide longer, within bounds', () => {
    expect(glideMs(10)).toBe(480);
    expect(glideMs(200)).toBeGreaterThan(glideMs(50));
    expect(glideMs(5000)).toBe(950);
    expect(glideMs(-200)).toBe(glideMs(200));
  });
  it('a flick coasts to the item edge nearest where it would have stopped', () => {
    const pts = [0, 170, 340, 510, 680];
    expect(coast(0, 1, pts).target).toBe(340); // 1 px/ms coasts ~325 px
    expect(coast(400, -0.5, pts).target).toBe(170); // backwards ~160 px
    expect(coast(100, 0, pts).target).toBe(170); // no speed: the nearest edge
    const { ms } = coast(0, 2, pts);
    expect(ms).toBeGreaterThanOrEqual(320);
    expect(ms).toBeLessThanOrEqual(1400);
  });
});

import { isStandIn, opaqueBounds } from '../src/lib/trimImage';
describe('logo trimming', () => {
  it('finds the visible box inside transparent padding', () => {
    const w = 10, h = 6, d = new Uint8ClampedArray(w * h * 4);
    for (const [x, y] of [[3, 2], [6, 3], [4, 4]]) d[(y * w + x) * 4 + 3] = 255;
    expect(opaqueBounds(d, w, h)).toEqual({ x: 3, y: 2, w: 4, h: 3 });
    expect(opaqueBounds(new Uint8ClampedArray(w * h * 4), w, h)).toBeNull();
  });
  it("spots Steam's grey stand-in box, not real logos", () => {
    const box = (f: (i: number) => [number, number, number, number]) => Uint8ClampedArray.from({ length: 40 * 4 }, (_, k) => f(k >> 2)[k & 3]);
    expect(isStandIn(box((i) => [72 + (i % 9), 75, 80, 255]))).toBe(true); // flat grey, fully opaque
    expect(isStandIn(box((i) => [i % 2 ? 250 : 20, 30, 30, 255]))).toBe(false); // opaque but has a picture
    expect(isStandIn(box((i) => [76, 76, 76, i % 3 ? 255 : 0]))).toBe(false); // see-through parts: a cut-out logo
  });
});

import { formatMoney } from '../src/lib/currency';
describe('prices in your currency', () => {
  it('keeps dollars exact and marks conversions as approximate', () => {
    expect(formatMoney(9.99, 'USD', 1)).toBe('$9.99');
    expect(formatMoney(0, 'EUR', 0.9)).toBe('Free');
    expect(formatMoney(10, 'EUR', 0.9, 'en-US')).toBe('≈ €9.00');
    expect(formatMoney(10, 'JPY', 159.5, 'en-US')).toBe('≈ ¥1,595');
    expect(formatMoney(10, 'EUR', undefined)).toBe('$10.00'); // rates not loaded yet
  });
});

import { groupPlatforms } from '../src/lib/platforms';
describe('platform badges', () => {
  it('groups Steam + IGDB names into families, newest first', () => {
    const g = groupPlatforms(['PC', 'Mac', 'PS4', 'PS5', 'XONE', 'Series X|S', 'Switch', 'Linux', 'PC']);
    expect(g.map((x) => [x.family, x.label])).toEqual([
      ['windows', 'PC'], ['mac', 'Mac'], ['linux', 'Linux'], ['playstation', 'PS5 · PS4'], ['xbox', 'Xbox Series X|S · One'], ['switch', 'Switch'],
    ]);
  });
});

describe('slider snap target', () => {
  it('is the nearest item edge, either side', () => {
    expect(nearestPoint([0, 130, 260, 390], 170)).toBe(130);
    expect(nearestPoint([0, 130, 260, 390], 210)).toBe(260);
  });
});

import { untilText } from '../src/lib/time';
describe('coming soon countdown', () => {
  it('reads naturally', () => {
    const now = Date.parse('2026-11-30T12:00:00Z'), d = 86400e3;
    expect(untilText(now + d * 0.5, now)).toBe('tomorrow');
    expect(untilText(now + d * 5, now)).toBe('in 5 days');
    expect(untilText(now + d * 30, now)).toBe('in 4 weeks');
    expect(untilText(now + d * 120, now)).toBe('in 4 months');
    expect(untilText(now - d, now)).toBe('out now');
  });
});

import { CURRENCIES, POPULAR } from '../src/lib/currency';
describe('currency list', () => {
  it('has AED and RUB, every popular one is in the full list, and they format', () => {
    expect(CURRENCIES).toContain('AED');
    expect(CURRENCIES).toContain('RUB');
    for (const c of POPULAR) expect(CURRENCIES as readonly string[]).toContain(c);
    const f = (...a: Parameters<typeof formatMoney>) => formatMoney(...a).replace(/\u00a0/g, ' '); // Intl uses a no-break space
    expect(f(10, 'AED', 3.6725, 'en-US')).toBe('≈ AED 36.73');
    expect(f(10, 'RUB', 82.36, 'en-US')).toBe('≈ RUB 823.60');
    expect(f(100, 'RUB', 82.36, 'en-US')).toBe('≈ RUB 8,236');
  });
});

import { rectLayout } from '../src/components/ThemeSwitcher';
describe('theme menu layout', () => {
  const rows = (n: number, max: number) => {
    const { cols, spans } = rectLayout(n, max);
    const out: number[] = [];
    let used = 0, k = 0;
    for (const s of spans) { k++; used += s; if (used === cols) { out.push(k); used = 0; k = 0; } }
    expect(used).toBe(0); // every row fills the width exactly
    return out;
  };
  it('splits evenly when it can', () => expect(rows(14, 7)).toEqual([7, 7]));
  it('balances when it cannot', () => expect(rows(13, 7)).toEqual([7, 6]));
  it('phones', () => expect(rows(13, 3)).toEqual([3, 3, 3, 2, 2]));
  it('few themes', () => expect(rows(2, 6)).toEqual([2]));
});
