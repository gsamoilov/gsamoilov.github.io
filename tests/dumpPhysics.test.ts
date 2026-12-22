import { describe, expect, it } from 'vitest';
import { BED, DumpWorld, PIVOT_Y, R } from '../src/three/dumpPhysics';

const seeded = () => {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};
/** spheres inside the container, in its own tilted frame */
const inside = (w: DumpWorld) => {
  let n = 0;
  for (let i = 0; i < w.n; i++) {
    const x = w.p[i * 3] - w.truckX, y = w.p[i * 3 + 1] - PIVOT_Y, c = Math.cos(w.tilt), s = Math.sin(w.tilt);
    const bx = x * c + y * s, by = -x * s + y * c;
    if (bx > 0 && bx < BED.L && by > 0 && by < BED.H + 1.5 && Math.abs(w.p[i * 3 + 2]) < BED.W) n++;
  }
  return n;
};

describe('dump truck physics', () => {
  it('carries the load with the doors shut, empties when it tips, and leaves a heap', () => {
    const w = new DumpWorld(730, seeded());
    w.settle();
    expect(inside(w)).toBe(730);
    w.gate = false;
    for (let f = 0; f < 60 * 6; f++) {
      w.tiltV = w.tilt < 0.74 ? 0.35 : 0;
      w.truckV = f > 200 ? 0.8 : 0;
      w.step();
    }
    expect(inside(w)).toBeLessThan(15);
    let deepest = 0, top = 0, low = Infinity;
    for (let i = 0; i < w.n; i++) {
      const [x, y, z] = w.p.subarray(i * 3, i * 3 + 3);
      top = Math.max(top, y);
      low = Math.min(low, y);
      for (let j = 0; j < i; j++) deepest = Math.max(deepest, 2 * R - Math.hypot(x - w.p[j * 3], y - w.p[j * 3 + 1], z - w.p[j * 3 + 2]));
    }
    expect(low).toBeGreaterThan(R * 0.9); // nobody through the ground (NaN fails this too)
    expect(top).toBeGreaterThan(R * 5); // piled at least three high
    expect(deepest).toBeLessThan(R * 0.2); // nobody inside anybody else
  }, 30000);
  it('keeps pouring from a tipped container and levels the heap from one side to the other', () => {
    const w = new DumpWorld(200, seeded(), 300);
    w.settle(20);
    w.gate = false;
    w.planes = [{ n: [1, 0, 0], d: -5 }, { n: [-1, 0, 0], d: -5 }]; // the screen's edges
    for (let f = 0; f < 60 * 8; f++) {
      w.tiltV = w.tilt < 0.74 ? 0.35 : 0;
      w.truckV = f > 330 ? 6 : 0;
      if (w.tilt > 0.4) w.pour();
      w.spread(1, 0, 0, 5, 1 / 60);
      w.step();
    }
    expect(w.n).toBe(500);
    const side = Array.from({ length: w.n }, (_, i) => w.p[i * 3]).filter((x) => x > 0).length;
    expect(side).toBeGreaterThan(150); // the truck tips on the left; the right gets its share
  }, 30000);
});
