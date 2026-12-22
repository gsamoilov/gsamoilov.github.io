// Physics for the calculator's dump truck: a few hundred rolling spheres in a container that tips. No rendering here.
// Position-based with small substeps: overlaps are pushed apart, speeds are read back from the moves, then every contact
// gets friction, spin and a little bounce. Metres and seconds; x is the truck's forward, y up, z its near side.

export const R = 0.19;
/** the container's inside: length, height, half its width, and its wall thickness */
export const BED = { L: 6.2, H: 2.2, W: 1.2, T: 0.08 };
/** the corner it tips around, at the back of the truck */
export const PIVOT_Y = 1.12;
const G = 9.81, SUB = 8, H = 1 / 60 / SUB;
const RUB = 0.6, STEEL = 0.25, ROLL = 0.16; // friction on each other and the ground, on the container, and against rolling
const MARGIN = 0.12, CELL = 2 * R + MARGIN, BUCKETS = 4096;

type Slab = { c: [number, number, number]; h: [number, number, number] };
const { L, W, T } = BED, BH = BED.H;
// walls are thicker outwards than they look, so nothing squeezes through under a full load
const FLOOR: Slab = { c: [L / 2, -T, 0], h: [L / 2, T, W + T] };
const NEAR: Slab = { c: [L / 2, BH / 2, W + T], h: [L / 2, BH / 2 + T, T] };
const FAR: Slab = { c: [L / 2, BH / 2, -W - T], h: [L / 2, BH / 2 + T, T] };
const FRONT: Slab = { c: [L + T, BH / 2, 0], h: [T, BH / 2 + T, W + T] };
const GATE: Slab = { c: [-T, BH / 2, 0], h: [T, BH / 2 + T, W + T] };
// the truck under the container: chassis, back wheels, front wheels and cab
const BODY: Slab[] = [
  { c: [4.4, 0.8, 0], h: [4.3, 0.2, 0.5] },
  { c: [2, 0.52, 0], h: [1.15, 0.52, 1.15] },
  { c: [7.9, 1.8, 0], h: [1, 1.45, 1.2] },
];
/** An unseen wall: spheres stay on the side its normal points to. */
export type Plane = { n: [number, number, number]; d: number };

export class DumpWorld {
  /** how many there are now; pour() adds more, up to the most there's room for */
  n: number;
  readonly max: number;
  readonly p: Float64Array; // positions, xyz
  readonly v: Float64Array;
  readonly w: Float64Array; // spin
  /** how far the truck is from its stopping place, its speed and acceleration */
  truckX = 0;
  truckV = 0;
  tilt = 0;
  tiltV = 0;
  gate = true;
  planes: Plane[] = [];
  /** While it reverses in, everything is worked out as seen from the truck: braking then sloshes the load by itself. */
  riding = 0;
  rideA = 0;
  private prev: Float64Array;
  private pre: Float64Array;
  private pairs = new Int32Array(0);
  private pairCount = 0;
  private head = new Int32Array(BUCKETS);
  private next: Int32Array;
  // contacts of this substep: a, b (-1: something fixed), normal from b to a, push, the fixed thing's speed there (x, y), and the friction
  private count = 0;
  private cA: Int32Array;
  private cB: Int32Array;
  private cD: Float64Array;

  constructor(load = 730, rand: () => number = Math.random, more = 0) {
    const n = (this.max = load + more);
    this.n = load;
    this.p = new Float64Array(n * 3);
    this.v = new Float64Array(n * 3);
    this.w = new Float64Array(n * 3);
    this.prev = new Float64Array(n * 3);
    this.pre = new Float64Array(n * 3);
    this.next = new Int32Array(n);
    // a sphere touches at most 12 others (6 each, as they're shared) and a few walls
    this.cA = new Int32Array(n * 16);
    this.cB = new Int32Array(n * 16);
    this.cD = new Float64Array(n * 16 * 7);
    // loaded in loose layers; settle() lets them drop into place
    const s = 2 * R + 0.005, nx = Math.floor((L - 0.02) / s), nz = Math.floor((2 * W - 0.02) / s);
    for (let i = 0; i < load; i++) {
      const layer = Math.floor(i / (nx * nz)), j = i % (nx * nz);
      const jit = () => (rand() - 0.5) * 0.02;
      this.p[i * 3] = R + 0.03 + (j % nx) * ((L - 2 * R - 0.06) / (nx - 1)) + jit();
      this.p[i * 3 + 1] = PIVOT_Y + R + 0.02 + layer * s + jit();
      this.p[i * 3 + 2] = -W + R + 0.03 + Math.floor(j / nx) * ((2 * W - 2 * R - 0.06) / (nz - 1)) + jit();
    }
  }

  settle(frames = 70) {
    for (let i = 0; i < frames; i++) this.step();
  }

  /** Slips more spheres in at the deep end of the container, wherever the load has slid away from. */
  pour() {
    const { p, v } = this, co = Math.cos(this.tilt), si = Math.sin(this.tilt), gap = 2 * R + 0.01;
    for (let y = R + 0.02; y < BH - R; y += gap) for (let z = -W + R + 0.02; z < W - R; z += gap) {
      if (this.n >= this.max) return;
      const lx = L - R - 0.02, x = this.truckX + lx * co - y * si, up = PIVOT_Y + lx * si + y * co;
      let clear = true;
      for (let i = 0; clear && i < this.n * 3; i += 3) clear = Math.hypot(p[i] - x, p[i + 1] - up, p[i + 2] - z) > gap;
      if (!clear) continue;
      const a = this.n++ * 3;
      p[a] = x, p[a + 1] = up, p[a + 2] = z;
      v[a] = this.truckV - 2 * co, v[a + 1] = -2 * si; // already sliding, like the rest
    }
  }

  /** Nudges the ones on the ground from crowded parts of the screen to emptier ones; sx, sz: the way to its right, half: its half-width. */
  spread(sx: number, sz: number, mid: number, half: number, dt: number) {
    const { p, v } = this, BINS = 16, count = new Float64Array(BINS);
    const bin = (i: number) => Math.max(0, Math.min(BINS - 1, Math.floor(((p[i] * sx + p[i + 2] * sz - mid) / half + 1) * (BINS / 2))));
    const loose = (i: number) => p[i + 1] < PIVOT_Y || p[i] < this.truckX - R;
    for (let i = 0; i < this.n * 3; i += 3) if (loose(i)) count[bin(i)]++;
    const even = this.max / BINS;
    for (let i = 0; i < this.n * 3; i += 3) {
      if (!loose(i)) continue;
      const b = bin(i), slope = (count[Math.max(0, b - 1)] - count[Math.min(BINS - 1, b + 1)]) / even;
      const a = Math.max(-1, Math.min(1, slope)) * 7 * dt;
      v[i] += sx * a, v[i + 2] += sz * a;
    }
  }

  /** One 60th of a second. */
  step() {
    for (let s = 0; s < SUB; s++) {
      if (s % 4 === 0) this.findPairs();
      this.truckX += this.truckV * H;
      this.tilt += this.tiltV * H;
      this.substep();
    }
  }

  private findPairs() {
    const { p, n, head, next } = this;
    const hash = (x: number, y: number, z: number) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & (BUCKETS - 1);
    const cell = (v: number) => Math.floor(v / CELL);
    if (this.pairs.length < n * 24) this.pairs = new Int32Array(n * 24);
    head.fill(-1);
    let k = 0;
    const reach = CELL * CELL;
    for (let i = 0; i < n; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      const cx = cell(x), cy = cell(y), cz = cell(z);
      // each sphere looks at the ones already filed, so every pair comes up once
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        for (let j = head[hash(cx + a, cy + b, cz + c)]; j >= 0; j = next[j]) {
          // two cells can share a bucket: only take the sphere when it's really in this one
          if (cell(p[j * 3]) !== cx + a || cell(p[j * 3 + 1]) !== cy + b || cell(p[j * 3 + 2]) !== cz + c) continue;
          const dx = x - p[j * 3], dy = y - p[j * 3 + 1], dz = z - p[j * 3 + 2];
          if (dx * dx + dy * dy + dz * dz < reach && k + 1 < this.pairs.length) (this.pairs[k++] = i), (this.pairs[k++] = j);
        }
      }
      const h = hash(cx, cy, cz);
      next[i] = head[h];
      head[h] = i;
    }
    this.pairCount = k;
  }

  private hit(i: number, b: number, nx: number, ny: number, nz: number, push: number, vx = 0, vy = 0, rub = RUB) {
    const c = this.count, D = c * 7, { cD } = this;
    if (c >= this.cA.length) return;
    this.count++;
    this.cA[c] = i;
    this.cB[c] = b;
    cD[D] = nx, cD[D + 1] = ny, cD[D + 2] = nz, cD[D + 3] = push, cD[D + 4] = vx, cD[D + 5] = vy, cD[D + 6] = rub;
  }

  /** Sphere i (centre at x, y, z in the slab's own frame) against a slab; returns the push in that frame, or null. */
  private slab(s: Slab, x: number, y: number, z: number): [number, number, number, number] | null {
    const dx = x - s.c[0], dy = y - s.c[1], dz = z - s.c[2];
    const [hx, hy, hz] = s.h;
    if (Math.abs(dx) > hx + R || Math.abs(dy) > hy + R || Math.abs(dz) > hz + R) return null;
    const qx = Math.max(-hx, Math.min(hx, dx)), qy = Math.max(-hy, Math.min(hy, dy)), qz = Math.max(-hz, Math.min(hz, dz));
    const ex = dx - qx, ey = dy - qy, ez = dz - qz;
    const d = Math.hypot(ex, ey, ez);
    if (d >= R) return null;
    if (d > 1e-9) return [ex / d, ey / d, ez / d, R - d];
    // centre inside: out through the nearest face
    const ox = hx - Math.abs(dx), oy = hy - Math.abs(dy), oz = hz - Math.abs(dz);
    if (ox <= oy && ox <= oz) return [Math.sign(dx) || 1, 0, 0, ox + R];
    if (oy <= oz) return [0, Math.sign(dy) || 1, 0, oy + R];
    return [0, 0, Math.sign(dz) || 1, oz + R];
  }

  private substep() {
    const { p, v, w, prev, pre, n } = this;
    this.count = 0;
    for (let i = 0; i < n * 3; i += 3) {
      v[i] -= this.rideA * H;
      v[i + 1] -= G * H;
      for (let k = i; k < i + 3; k++) {
        pre[k] = v[k];
        prev[k] = p[k];
        p[k] += v[k] * H;
      }
    }
    // spheres against each other
    for (let k = 0; k < this.pairCount; k += 2) {
      const i = this.pairs[k], j = this.pairs[k + 1], a = i * 3, b = j * 3;
      const dx = p[a] - p[b], dy = p[a + 1] - p[b + 1], dz = p[a + 2] - p[b + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= 4 * R * R || d2 < 1e-12) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, nz = dz / d, c = (2 * R - d) / 2;
      p[a] += nx * c, p[a + 1] += ny * c, p[a + 2] += nz * c;
      p[b] -= nx * c, p[b + 1] -= ny * c, p[b + 2] -= nz * c;
      this.hit(i, j, nx, ny, nz, c);
    }
    // spheres against the truck, the ground and the unseen walls
    const co = Math.cos(this.tilt), si = Math.sin(this.tilt);
    const walls = this.gate ? [FLOOR, NEAR, FAR, FRONT, GATE] : [FLOOR, NEAR, FAR, FRONT];
    for (let i = 0; i < n; i++) {
      const a = i * 3;
      const rx = p[a] - this.truckX;
      const up = p[a + 1] - PIVOT_Y, lx = rx * co + up * si, ly = up * co - rx * si, lz = Math.abs(p[a + 2]);
      // most spheres are in the middle of the load, touching nothing but each other
      const clear = lx > R && lx < L - R && ly > R && lz < W - R;
      if (!clear && rx > -0.5 && rx < 10) {
        for (const s of walls) {
          const ry = p[a + 1] - PIVOT_Y, x = p[a] - this.truckX;
          const h = this.slab(s, x * co + ry * si, -x * si + ry * co, p[a + 2]);
          if (!h) continue;
          const nx = h[0] * co - h[1] * si, ny = h[0] * si + h[1] * co;
          p[a] += nx * h[3], p[a + 1] += ny * h[3], p[a + 2] += h[2] * h[3];
          this.hit(i, -1, nx, ny, h[2], h[3], this.truckV - this.tiltV * ry, this.tiltV * x, STEEL);
        }
        for (const s of BODY) {
          const h = this.slab(s, p[a] - this.truckX, p[a + 1], p[a + 2]);
          if (!h) continue;
          p[a] += h[0] * h[3], p[a + 1] += h[1] * h[3], p[a + 2] += h[2] * h[3];
          this.hit(i, -1, h[0], h[1], h[2], h[3], this.truckV);
        }
      }
      if (p[a + 1] < R) {
        const c = R - p[a + 1];
        p[a + 1] = R;
        this.hit(i, -1, 0, 1, 0, c, -this.riding);
      }
      for (const { n: m, d } of this.planes) {
        const c = R - (p[a] * m[0] + p[a + 1] * m[1] + p[a + 2] * m[2] - d);
        if (c <= 0) continue;
        p[a] += m[0] * c, p[a + 1] += m[1] * c, p[a + 2] += m[2] * c;
        this.hit(i, -1, m[0], m[1], m[2], c);
      }
    }
    for (let k = 0; k < n * 3; k++) v[k] = (p[k] - prev[k]) / H;
    // each contact: take out the speed the push added, bounce a little, then rub (which is what makes them roll)
    for (let c = 0; c < this.count; c++) {
      const a = this.cA[c] * 3, b = this.cB[c] * 3, D = c * 7;
      const nx = this.cD[D], ny = this.cD[D + 1], nz = this.cD[D + 2], push = this.cD[D + 3];
      const fixed = b < 0;
      const bx = fixed ? this.cD[D + 4] : v[b], by = fixed ? this.cD[D + 5] : v[b + 1], bz = fixed ? 0 : v[b + 2];
      const ox = fixed ? bx : pre[b], oy = fixed ? by : pre[b + 1], oz = fixed ? bz : pre[b + 2];
      let dx = v[a] - bx, dy = v[a + 1] - by, dz = v[a + 2] - bz;
      const vn = dx * nx + dy * ny + dz * nz;
      const was = (pre[a] - ox) * nx + (pre[a + 1] - oy) * ny + (pre[a + 2] - oz) * nz;
      const share = fixed ? 1 : 0.5;
      const dn = (-vn + (was < -0.6 ? -0.32 * was : 0)) * share;
      v[a] += nx * dn, v[a + 1] += ny * dn, v[a + 2] += nz * dn;
      if (!fixed) (v[b] -= nx * dn), (v[b + 1] -= ny * dn), (v[b + 2] -= nz * dn);
      // speed of one surface over the other, spin included
      const wx = w[a] + (fixed ? 0 : w[b]), wy = w[a + 1] + (fixed ? 0 : w[b + 1]), wz = w[a + 2] + (fixed ? 0 : w[b + 2]);
      dx -= vn * nx + R * (wy * nz - wz * ny);
      dy -= vn * ny + R * (wz * nx - wx * nz);
      dz -= vn * nz + R * (wx * ny - wy * nx);
      const vt = Math.hypot(dx, dy, dz);
      if (vt > 1e-6) {
        // a solid ball's surface gives way 3.5 times as easily as its centre; two of them, 7 times
        const f = -Math.min((this.cD[D + 6] * push) / H, vt / (fixed ? 3.5 : 7)) / vt;
        const fx = dx * f, fy = dy * f, fz = dz * f, k = 2.5 / R;
        v[a] += fx, v[a + 1] += fy, v[a + 2] += fz;
        const tx = -k * (ny * fz - nz * fy), ty = -k * (nz * fx - nx * fz), tz = -k * (nx * fy - ny * fx);
        w[a] += tx, w[a + 1] += ty, w[a + 2] += tz;
        if (!fixed) (v[b] -= fx), (v[b + 1] -= fy), (v[b + 2] -= fz), (w[b] += tx), (w[b + 1] += ty), (w[b + 2] += tz);
      }
      // rolling resistance grows with the weight on a contact: a lone ball rolls on, a loaded one holds, so the load heaps up
      this.spinDown(a, push);
      if (!fixed) this.spinDown(b, push);
    }
  }

  private spinDown(a: number, push: number) {
    const { w } = this;
    const spin = Math.hypot(w[a], w[a + 1], w[a + 2]);
    if (spin < 1e-9) return;
    const k = Math.max(0, 1 - (ROLL * push * 2.5) / (R * H) / spin);
    w[a] *= k, w[a + 1] *= k, w[a + 2] *= k;
  }
}
