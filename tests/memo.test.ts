import { describe, expect, it, vi } from 'vitest';
import { createMemo } from '../src/lib/memo';

describe('memo cache', () => {
  it('reuses a request until it expires, then refetches', async () => {
    let t = 0;
    const m = createMemo(() => t);
    const f = vi.fn(async () => t);
    expect(await m.once('k', 1000, f)).toBe(0);
    t = 999;
    expect(await m.once('k', 1000, f)).toBe(0);
    expect(f).toHaveBeenCalledTimes(1);
    t = 1000;
    expect(await m.once('k', 1000, f)).toBe(1000);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('forgets failures so the next call retries', async () => {
    const m = createMemo(() => 0);
    let n = 0;
    const f = () => (n++ === 0 ? Promise.reject(new Error('x')) : Promise.resolve('ok'));
    await expect(m.once('k', 1e9, f)).rejects.toThrow('x');
    expect(await m.once('k', 1e9, f)).toBe('ok');
  });
  it('a late failure does not evict a newer entry', async () => {
    let t = 0;
    const m = createMemo(() => t);
    let fail!: (e: Error) => void;
    const first = m.once('k', 10, () => new Promise((_, rej) => (fail = rej)));
    t = 20;
    const second = m.once('k', 10, async () => 'new');
    fail(new Error('old'));
    await expect(first).rejects.toThrow();
    expect(await m.once('k', 10, async () => 'newer')).toBe('new');
    expect(await second).toBe('new');
  });
  it('drop forces a refetch', async () => {
    const m = createMemo(() => 0);
    const f = vi.fn(async () => 1);
    await m.once('k', 1e9, f);
    m.drop('k');
    await m.once('k', 1e9, f);
    expect(f).toHaveBeenCalledTimes(2);
  });
});
