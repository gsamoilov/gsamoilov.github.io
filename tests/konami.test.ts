import { describe, expect, it } from 'vitest';
import { step } from '../src/lib/konami';

const run = (keys: string[]) => keys.reduce(step, 0);
const CODE = ['up', 'up', 'down', 'down', 'left', 'right', 'left', 'right', 'b', 'a'];

describe('konami code', () => {
  it('completes on the exact sequence', () => expect(run(CODE)).toBe(10));
  it('resets on a wrong key', () => expect(run(['up', 'up', 'down', 'b'])).toBe(0));
  it('survives an extra up at the start', () => expect(run(['up', ...CODE])).toBe(10));
  it('restarts from a fresh up', () => expect(run(['up', 'up', 'down', 'up'])).toBe(1));
});
