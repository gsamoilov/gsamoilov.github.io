import { describe, expect, it, vi } from 'vitest';

const invoke = vi.fn();
vi.mock('../src/lib/supabase', () => ({ supabase: { functions: { invoke } } }));
const { callSteam } = await import('../src/platform/steamClient');

describe('callSteam', () => {
  it('sends actions asked for together as one batch, each answered on its own', async () => {
    invoke.mockResolvedValueOnce({ data: [{ status: 200, body: { a: 1 } }, { status: 404, body: { error: 'nope' } }], error: null });
    const one = callSteam('charts', { kind: 'popular' });
    const two = callSteam('news', { appid: 1 });
    await expect(one).resolves.toEqual({ a: 1 });
    await expect(two).rejects.toThrow('nope');
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(invoke.mock.calls[0][1].body).toEqual({ action: 'batch', calls: [{ action: 'charts', kind: 'popular' }, { action: 'news', appid: 1 }] });
  });
  it('sends a lone action as itself', async () => {
    invoke.mockResolvedValueOnce({ data: { ok: true }, error: null });
    await expect(callSteam('rates')).resolves.toEqual({ ok: true });
    expect(invoke.mock.lastCall![1].body).toEqual({ action: 'rates' });
  });
});
