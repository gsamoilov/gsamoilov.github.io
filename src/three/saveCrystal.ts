/** The samoilov centrepiece: a floating save-point crystal, shaped and coloured by the theme. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStage, type Stage } from './stage';
import { FLOATER_COUNT, makeFloater, moveFloater, type FloaterKind } from './floaters';
import { debugState } from '../lib/debug';
import type { CrystalLook, ShardShape } from '../lib/theme';
import { EMBLEM, type Cmd } from '../lib/crystalIcon';

export interface CrystalControls {
  stage: Stage;
  /** faster, brighter pulse when you have a saved (Playing) game */
  setActive(on: boolean): void;
  /** switch theme look, keeping the same renderer */
  setLook(look: CrystalLook): void;
}

/** spinning faster than this (radians/second) makes the cyberpunk cube glitch */
export const GLITCH_SPIN = 20; // a really hard flick
/** the Glitched badge: keep it above this for BADGE_HOLD seconds without letting up (one flick dies away in well
 *  under a second, so it takes yanking it round again and again) */
export const BADGE_SPIN = 30;
export const BADGE_HOLD = 3;

/** Profiles for lathe-turned crystals: [radius, height] from bottom tip to top tip. */
const PROFILES: Record<'hex' | 'icicle', [number, number][]> = {
  hex: [[0, -1.75], [0.72, -0.85], [0.72, 0.85], [0, 1.75]], // hexagonal prism with pointed ends
  icicle: [[0, -2.0], [0.42, -1.15], [0.55, 0.55], [0, 2.0]], // slim ice spike
};

/**
 * A flat outline turned into a cut gem: a thin band round the edge (the girdle), and facets rising from it to a
 * point on the front and on the back, so the shape has real depth from every angle instead of being a slab.
 */
function gemFromOutline(outline: THREE.Vector2[], rise = 0.45, girdle = 0.07, apex = new THREE.Vector2(0, 0)): THREE.BufferGeometry {
  // make the outline anticlockwise, so the facets face outwards
  let area = 0;
  for (let i = 0; i < outline.length; i++) {
    const p = outline[i], q = outline[(i + 1) % outline.length];
    area += p.x * q.y - q.x * p.y;
  }
  const ring = area < 0 ? [...outline].reverse() : outline;
  const pos: number[] = [];
  const F = [apex.x, apex.y, girdle + rise], B = [apex.x, apex.y, -girdle - rise];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i], q = ring[(i + 1) % ring.length];
    pos.push(...F, p.x, p.y, girdle, q.x, q.y, girdle); // front facet
    pos.push(...B, q.x, q.y, -girdle, p.x, p.y, -girdle); // back facet
    pos.push(p.x, p.y, -girdle, q.x, q.y, -girdle, q.x, q.y, girdle); // girdle band
    pos.push(p.x, p.y, -girdle, q.x, q.y, girdle, p.x, p.y, girdle);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Runes cut into the Ragnarök Ω: little glyphs made of strokes, in (along the ring, across the ring) units. */
const RUNES: [number, number, number, number][][] = [
  [[-0.08, -0.15, -0.08, 0.15], [0.08, -0.15, 0.08, 0.15], [-0.08, -0.15, 0.08, 0.15], [-0.08, 0.15, 0.08, -0.15]], // two staves, crossed
  [[-0.1, -0.13, 0.1, 0.13], [-0.1, 0.13, 0.1, -0.13]], // X
  [[0, -0.13, 0.1, 0], [0.1, 0, 0, 0.13], [0, 0.13, -0.1, 0], [-0.1, 0, 0, -0.13]], // diamond
  [[0, -0.17, 0, 0.17], [0, 0.04, 0.09, 0.13]], // a stave with a twig
  [[-0.05, -0.16, -0.05, 0.16], [-0.05, 0.16, 0.08, 0.06], [-0.05, 0.03, 0.08, -0.07]], // F-like
];

export function crystalGeometry(shape: CrystalLook['shape']): THREE.BufferGeometry {
  if (shape === 'pylon') {
    // a pylon's crystal: a long double point whose waist zigzags up and down, so its facets alternate short and tall
    const N = 8, T = new THREE.Vector3(0, 1.75, 0), Bt = new THREE.Vector3(0, -1.35, 0);
    const ring = Array.from({ length: N }, (_, i) => {
      const a = (i / N) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * 0.82, i % 2 ? -0.35 : 0.35, Math.sin(a) * 0.82);
    });
    const pos: number[] = [];
    const e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), mid = new THREE.Vector3();
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      // wind it outwards whichever way round it came
      e1.subVectors(b, a);
      e2.subVectors(c, a);
      mid.copy(a).add(b).add(c).divideScalar(3);
      const out = e1.cross(e2).dot(mid) >= 0;
      for (const v of out ? [a, b, c] : [a, c, b]) pos.push(v.x, v.y, v.z);
    };
    for (let i = 0; i < N; i++) {
      tri(ring[i], ring[(i + 1) % N], T);
      tri(ring[i], ring[(i + 1) % N], Bt);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  if (shape === 'hex' || shape === 'icicle') {
    return new THREE.LatheGeometry(PROFILES[shape].map(([r, h]) => new THREE.Vector2(r, h)), 6);
  }
  if (shape === 'cube') {
    // a data cube balanced on its corner
    const g = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    // turn 45° around Z, then tip forward so one corner points straight up (order matters)
    g.rotateZ(Math.PI / 4);
    g.rotateX(Math.atan(Math.SQRT1_2));
    return g;
  }
  if (shape === 'star') {
    // a four-point save star cut like a gem: a ridge along every arm, meeting at a raised centre
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 4;
      const r = i % 2 ? 0.4 : 1.2;
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return gemFromOutline(pts, 0.42, 0.06);
  }
  const extrude = (shapes: THREE.Shape | THREE.Shape[], depth = 0.22, bevel = 0.08, segments = 2, curves = 10) => {
    const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: segments, curveSegments: curves });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  };
  if (shape === 'stone') {
    // a standing stone: a rough tapered monolith, a big glowing gem set through it, glowing runes cut down both faces,
    // snow on its crown
    const o = new THREE.Shape();
    const rough: [number, number][] = [[-0.62, -1.7], [0.6, -1.7], [0.56, -0.6], [0.5, 0.6], [0.4, 1.25], [0.18, 1.62], [-0.08, 1.72], [-0.34, 1.5], [-0.48, 1.0], [-0.55, 0.0]];
    // the edges chipped: each side split in three, the new points nudged in or out a little
    const outline: [number, number][] = [];
    rough.forEach(([x0, y0], i) => {
      const [x1, y1] = rough[(i + 1) % rough.length];
      for (let k = 0; k < 3; k++) {
        const u = k / 3, j = k && i ? Math.sin(i * 12.9 + k * 7.3) * 0.045 : 0;
        outline.push([x0 + (x1 - x0) * u + j, y0 + (y1 - y0) * u + j * 0.6]);
      }
    });
    o.moveTo(...outline[0]);
    for (const p of outline.slice(1)) o.lineTo(...p);
    o.closePath();
    const depth = 0.44, bevel = 0.07;
    const slab = new THREE.ExtrudeGeometry(o, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 }).toNonIndexed();
    slab.deleteAttribute('uv');
    slab.deleteAttribute('normal');
    slab.translate(0, 0, -depth / 2);
    const face = depth / 2 + bevel + 0.004;
    // the gem: a cut stone bulging out of both faces
    const gem = new THREE.OctahedronGeometry(0.36, 0).toNonIndexed();
    gem.deleteAttribute('uv');
    gem.deleteAttribute('normal');
    gem.scale(1.05, 1.4, 1.6);
    gem.translate(0, 0.72, 0);
    const strokes: THREE.BufferGeometry[] = [];
    const glyph = (cx: number, cy: number, gl: [number, number, number, number][], k = 0.8) => {
      for (const [u0, v0, u1, v1] of gl) {
        const len = Math.hypot(u1 - u0, v1 - v0) * k;
        for (const side of [1, -1]) {
          const b = new THREE.BoxGeometry(len + 0.03, 0.035, 0.008).toNonIndexed();
          b.deleteAttribute('uv');
          b.deleteAttribute('normal');
          b.rotateZ(Math.atan2(v1 - v0, u1 - u0));
          b.translate(((u0 + u1) / 2) * k + cx, ((v0 + v1) / 2) * k + cy, side * face);
          strokes.push(b);
        }
      }
    };
    // a ring of cuts round the gem, then a column of runes below it
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const b = new THREE.BoxGeometry(0.09, 0.03, 0.008).toNonIndexed();
      b.deleteAttribute('uv');
      b.deleteAttribute('normal');
      b.rotateZ(a + Math.PI / 2);
      for (const side of [1, -1]) strokes.push(b.clone().translate(Math.cos(a) * 0.46, 0.72 + Math.sin(a) * 0.64, side * face));
    }
    [RUNES[3], RUNES[0], RUNES[4], RUNES[2], RUNES[1]].forEach((gl, i) => glyph(0, -0.14 - i * 0.33, gl));
    const paint = (geo: THREE.BufferGeometry, c: THREE.Color) => {
      const col = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < geo.attributes.position.count; i++) c.toArray(col, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    };
    // snow: two lumpy drifts, one on the crown, one on the left shoulder
    const snow = [[0.03, 1.66, 0.34, -0.25], [-0.4, 1.3, 0.2, 0.5]].map(([x, y, r, tilt], n) => {
      const d = new THREE.IcosahedronGeometry(r, 1).toNonIndexed();
      d.deleteAttribute('uv');
      d.deleteAttribute('normal');
      const pos = d.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const k = 1 + Math.sin(pos.getX(i) * 31 + pos.getZ(i) * 17 + n) * 0.08;
        pos.setXYZ(i, pos.getX(i) * k, Math.max(pos.getY(i), -r * 0.3) * 0.45, pos.getZ(i) * k * (0.62 / (r * 2)) * 1.1);
      }
      d.rotateZ(tilt);
      d.translate(x, y, 0);
      return d;
    });
    const g = mergeGeometries([paint(slab, new THREE.Color(0x5d6866)), paint(gem, new THREE.Color(0x6ff0c4)), ...snow.map((d) => paint(d, new THREE.Color(0xeef4f8))), ...strokes.map((st) => paint(st, new THREE.Color(0x5ee0b4)))])!;
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(0, -(bb.min.y + bb.max.y) / 2, 0);
    return g;
  }
  if (shape === 'omega') {
    // Ω, closed: a ring that runs down into one bar across the bottom (the bar joins both feet through the
    // ring, so there's no gap in the middle). Gem-cut edges; dark runes cut into the ring on both faces.
    const cyR = 0.15, RO = 1.05, RI = 0.64, barTop = -0.72, barBot = -1.02, barX = 1.38;
    const xo = Math.sqrt(RO * RO - (barTop - cyR) ** 2);
    const om = new THREE.Shape();
    om.moveTo(-barX, barBot);
    om.lineTo(barX, barBot);
    om.lineTo(barX, barTop);
    om.lineTo(xo, barTop);
    om.absarc(0, cyR, RO, Math.atan2(barTop - cyR, xo), Math.atan2(barTop - cyR, -xo) + Math.PI * 2, false);
    om.lineTo(-barX, barTop);
    om.closePath();
    const hole = new THREE.Path();
    hole.absarc(0, cyR, RI, 0, Math.PI * 2, true);
    om.holes.push(hole);
    const depth = 0.16, bevel = 0.16;
    const body = new THREE.ExtrudeGeometry(om, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 1, curveSegments: 9 }).toNonIndexed();
    body.deleteAttribute('uv');
    body.deleteAttribute('normal');
    body.translate(0, 0, -depth / 2);
    const front = depth / 2 + bevel + 0.004;
    // runes: thin dark slabs lying on each face, around the ring and on the bar
    const strokes: THREE.BufferGeometry[] = [];
    const place = (cx: number, cy: number, ang: number, glyph: [number, number, number, number][]) => {
      for (const [u0, v0, u1, v1] of glyph) {
        const len = Math.hypot(u1 - u0, v1 - v0);
        for (const side of [1, -1]) {
          const b = new THREE.BoxGeometry(len + 0.03, 0.035, 0.008).toNonIndexed();
          b.deleteAttribute('uv');
          b.deleteAttribute('normal');
          b.rotateZ(Math.atan2(v1 - v0, u1 - u0));
          b.translate((u0 + u1) / 2, (v0 + v1) / 2, 0);
          // glyph space: u along the ring, v outwards; then onto the face
          b.rotateZ(ang - Math.PI / 2);
          b.translate(cx, cy, side * front);
          strokes.push(b);
        }
      }
    };
    const mid = (RO + RI) / 2;
    [[90, 0], [150, 1], [210, 3], [20, 4], [-25, 2], [180, 1], [45, 3]].forEach(([deg, gi]) => {
      const a = (deg * Math.PI) / 180;
      place(Math.cos(a) * mid, cyR + Math.sin(a) * mid, a, RUNES[gi]);
    });
    place(0, (barTop + barBot) / 2 - 0.02, Math.PI / 2, RUNES[0]);
    place(-0.95, (barTop + barBot) / 2, Math.PI / 2, RUNES[1]);
    place(0.95, (barTop + barBot) / 2, Math.PI / 2, RUNES[2]);
    const paint = (geo: THREE.BufferGeometry, c: THREE.Color) => {
      const col = new Float32Array(geo.attributes.position.count * 3);
      for (let i = 0; i < geo.attributes.position.count; i++) c.toArray(col, i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      return geo;
    };
    const red = new THREE.Color(0x9c1a16), ink = new THREE.Color(0x1a0302);
    const g = mergeGeometries([paint(body, red), ...strokes.map((st) => paint(st, ink))])!;
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, 0);
    return g;
  }
  if (shape === 'emblem') {
    // the Undercity emblem, built from the same outline as its icon (64-grid → about ±1.45)
    const X = (x: number) => (x - 32) / 21, Y = (y: number) => (32 - y) / 21;
    const shapes = EMBLEM.parts.map((cmds: Cmd[]) => {
      const sh = new THREE.Shape();
      for (const c of cmds) {
        if (c[0] === 'M') sh.moveTo(X(c[1]), Y(c[2]));
        else if (c[0] === 'L') sh.lineTo(X(c[1]), Y(c[2]));
        else sh.quadraticCurveTo(X(c[1]), Y(c[2]), X(c[3]!), Y(c[4]!));
      }
      sh.closePath();
      return sh;
    });
    const { body: b, head: hd } = EMBLEM;
    const body = new THREE.Shape();
    body.absellipse(X(b.cx), Y(b.cy), b.rx / 21, b.ry / 21, 0, Math.PI * 2, false, 0);
    for (const y of EMBLEM.stripes) {
      const slit = new THREE.Path();
      slit.absellipse(X(b.cx), Y(y), 6.6 / 21, 0.9 / 21, 0, Math.PI * 2, true, 0);
      body.holes.push(slit);
    }
    const head = new THREE.Shape();
    head.absarc(X(hd.cx), Y(hd.cy), hd.r / 21, 0, Math.PI * 2, false);
    // the body sits a touch in front so it reads as the centre piece
    // thick, rounded bevels: the wings and body swell out like carved shell, not flat cut-outs
    const parts = new THREE.ExtrudeGeometry(shapes, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.13, bevelSize: 0.05, bevelSegments: 4, curveSegments: 10 });
    const front = new THREE.ExtrudeGeometry([body, head], { depth: 0.16, bevelEnabled: true, bevelThickness: 0.22, bevelSize: 0.07, bevelSegments: 5, curveSegments: 16 });
    front.translate(0, 0, -0.04); // the body stands a touch proud of the wings
    const g = mergeGeometries([parts.toNonIndexed(), front.toNonIndexed()])!;
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  }
  if (shape === 'wanted') {
    // a five-point wanted star cut like a gem: every arm is a ridge, every face a flat facet
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? 0.55 : 1.4;
      ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const front = new THREE.Vector3(0, 0, 0.55), back = new THREE.Vector3(0, 0, -0.55);
    const pos: number[] = [];
    for (let i = 0; i < 10; i++) {
      const p = ring[i], q = ring[(i + 1) % 10];
      pos.push(...front.toArray(), ...p.toArray(), ...q.toArray()); // front facet
      pos.push(...back.toArray(), ...q.toArray(), ...p.toArray()); // back facet
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  if (shape === 'sheriff') {
    // a sheriff's badge: six-point star cut like a gem, with a little ball on every tip
    const ring: THREE.Vector3[] = [];
    for (let i = 0; i < 12; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 6;
      const r = i % 2 ? 0.72 : 1.3;
      ring.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
    }
    const front = new THREE.Vector3(0, 0, 0.42), back = new THREE.Vector3(0, 0, -0.42);
    const pos: number[] = [];
    for (let i = 0; i < 12; i++) {
      const p = ring[i], q = ring[(i + 1) % 12];
      pos.push(...front.toArray(), ...p.toArray(), ...q.toArray());
      pos.push(...back.toArray(), ...q.toArray(), ...p.toArray());
    }
    const star = new THREE.BufferGeometry();
    star.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const parts: THREE.BufferGeometry[] = [star];
    for (let i = 0; i < 12; i += 2) {
      const ball = new THREE.IcosahedronGeometry(0.17, 1).toNonIndexed();
      ball.deleteAttribute('normal');
      ball.deleteAttribute('uv');
      ball.translate(ring[i].x * 1.08, ring[i].y * 1.08, 0);
      parts.push(ball);
    }
    const g = mergeGeometries(parts)!;
    g.computeVertexNormals();
    return g;
  }
  if (shape === 'heart') {
    // a crystal heart cut like a gem: the outline is the girdle, and facets rise from it to a point on
    // each face (so it's never a flat slab, and it reads as a heart from any angle it spins to)
    const h = new THREE.Shape();
    h.moveTo(0, -1.3);
    h.bezierCurveTo(-0.55, -0.72, -1.38, -0.25, -1.32, 0.4);
    h.bezierCurveTo(-1.26, 1.04, -0.55, 1.25, 0, 0.7);
    h.bezierCurveTo(0.55, 1.25, 1.26, 1.04, 1.32, 0.4);
    h.bezierCurveTo(1.38, -0.25, 0.55, -0.72, 0, -1.3);
    // reversed: the outline runs clockwise, and the facets need it anticlockwise to face outwards
    const ring = h.getPoints(4).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0)).reverse();
    // two lobes: a ridge point over each, plus the cleft
    const tips = [new THREE.Vector3(-0.62, 0.32, 0.62), new THREE.Vector3(0.62, 0.32, 0.62), new THREE.Vector3(0, -0.35, 0.55)];
    const nearest = (p: THREE.Vector3) => tips.reduce((a, b) => (a.distanceToSquared(new THREE.Vector3(p.x, p.y, a.z)) < b.distanceToSquared(new THREE.Vector3(p.x, p.y, b.z)) ? a : b));
    const pos: number[] = [];
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => pos.push(...a.toArray(), ...b.toArray(), ...c.toArray());
    for (const side of [1, -1]) {
      const T = tips.map((t) => new THREE.Vector3(t.x, t.y, t.z * side));
      const near = (p: THREE.Vector3) => T[tips.indexOf(nearest(p))];
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i], q = ring[(i + 1) % ring.length], tp = near(p), tq = near(q);
        if (side > 0) tri(tp, p, q);
        else tri(tp, q, p);
        if (tp !== tq) side > 0 ? tri(tp, q, tq) : tri(tp, tq, q);
      }
      // close the gaps between the three ridge points
      side > 0 ? tri(T[0], T[2], T[1]) : tri(T[0], T[1], T[2]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    return g;
  }
  if (shape === 'ring') {
    // a loading spinner: an open ring (spins round its own centre)
    return new THREE.TorusGeometry(1.0, 0.24, 6, 28, Math.PI * 1.55);
  }
  if (shape === 'cluster') {
    // a cluster of glowing crystals growing from one base
    const one = (r: number, len: number, rx: number, rz: number, y: number) => {
      const g = new THREE.LatheGeometry([[0, -len * 0.5], [r, -len * 0.38], [r, len * 0.3], [0, len * 0.5]].map(([a, b]) => new THREE.Vector2(a, b)), 6);
      g.rotateX(rx);
      g.rotateZ(rz);
      g.translate(Math.sin(-rz) * len * 0.35, y + Math.cos(rz) * len * 0.35, Math.sin(rx) * len * 0.35);
      return g;
    };
    const g = mergeGeometries([one(0.4, 2.5, 0, 0, -0.5), one(0.3, 1.75, 0.25, 0.72, -0.6), one(0.28, 1.65, -0.3, -0.7, -0.6), one(0.22, 1.2, 0.65, -0.25, -0.7), one(0.21, 1.1, -0.55, 0.32, -0.75)])!;
    // centred on its own middle (so it spins in place and sits in the middle of the frame), a bit bigger
    g.center();
    g.scale(1.2, 1.2, 1.2);
    return g;
  }
  if (shape === 'bulb') {
    // a round light bulb, tilted: big globe, short neck, ridged screw base
    // the screw: three wide crests with deep, short-sloped grooves between them, so they survive big pixels
    const pts: [number, number][] = [[0, -1.72], [0.2, -1.7], [0.3, -1.62], [0.31, -1.58], [0.42, -1.56], [0.42, -1.46], [0.31, -1.44], [0.31, -1.4],
      [0.42, -1.38], [0.42, -1.28], [0.31, -1.26], [0.31, -1.22], [0.42, -1.2], [0.42, -1.1], [0.44, -1.04], [0.48, -0.95]];
    for (let i = 0; i <= 14; i++) {
      // globe: circle of radius 1.05 around (0, 0.1), from just above the neck to the top
      const a = -Math.PI / 2 + 0.47 + (i / 14) * (Math.PI - 0.47);
      pts.push([Math.max(0, Math.cos(a) * 1.05), 0.1 + Math.sin(a) * 1.05]);
    }
    // non-indexed so every face gets one flat colour: a warm glowing globe, a purple screw base with light crests
    // and dark grooves (the material is white for this shape)
    const g = new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 16).toNonIndexed();
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    const glass = new THREE.Color(0xffe27a), crest = new THREE.Color(0x8a52d8), groove = new THREE.Color(0x12052a);
    for (let f = 0; f < pos.count; f += 3) {
      let y = 0, r = 0;
      for (let k = f; k < f + 3; k++) (y += pos.getY(k) / 3), (r += Math.hypot(pos.getX(k), pos.getZ(k)) / 3);
      const c = y > -0.98 ? glass : r > 0.405 ? crest : groove;
      for (let k = f; k < f + 3; k++) c.toArray(col, k * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.rotateZ(-0.45);
    return g;
  }
  if (shape === 'leaf') {
    const l = new THREE.Shape();
    l.moveTo(0, -1.6); // stem tip
    l.lineTo(0.06, -1.15);
    l.quadraticCurveTo(1.05, -0.85, 0.95, 0.15);
    l.quadraticCurveTo(0.8, 1.0, 0, 1.55);
    l.quadraticCurveTo(-0.8, 1.0, -0.95, 0.15);
    l.quadraticCurveTo(-1.05, -0.85, -0.06, -1.15);
    l.closePath();
    return extrude(l, 0.12, 0.08);
  }
  if (shape === 'sakura') {
    // five notched petals, drawn from a polar curve, then cut like a gem so the flower domes up to its centre
    const pts: THREE.Vector2[] = [];
    const N = 90;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / 2;
      const k = ((a - Math.PI / 2) * 5) / (Math.PI * 2);
      const p = k - Math.floor(k); // 0..1 across each petal
      let r = 0.55 + 0.75 * Math.sin(Math.PI * p) ** 0.7;
      r -= 0.28 * Math.exp(-(((p - 0.5) / 0.06) ** 2)); // the notch at the tip
      pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
    }
    return gemFromOutline(pts, 0.38, 0.08);
  }
  if (shape === 'diamond') {
    // a brilliant-cut diamond: flat table, crown, girdle, pointed pavilion
    return new THREE.LatheGeometry([[0, -1.45], [1.1, 0.15], [1.12, 0.25], [0.7, 0.72], [0, 0.72]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  }
  if (shape === 'dodeca') return new THREE.DodecahedronGeometry(1.25, 0);
  if (shape === 'pillar') {
    // a broken stone column: square plinth, round shaft, a jagged snapped-off top, leaning a little
    const g = new THREE.LatheGeometry([[0, -1.45], [0.9, -1.45], [0.9, -1.2], [0.62, -1.1], [0.55, -0.95], [0.5, 1.15], [0, 0.85]].map(([a, b]) => new THREE.Vector2(a, b)), 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), x = p.getX(i), z = p.getZ(i);
      if (y > 1.1) p.setY(i, 1.15 - 0.45 * Math.abs(Math.sin(Math.atan2(z, x) * 2.5 + 1)));
    }
    g.computeVertexNormals();
    g.rotateZ(0.12);
    return g;
  }
  if (shape === 'geode') {
    const g = new THREE.IcosahedronGeometry(1.15, 0);
    g.scale(1, 1.35, 1);
    return g;
  }
  const g = new THREE.OctahedronGeometry(1, 0);
  g.scale(0.85, 1.55, 0.85);
  return g;
}

/** Three flat tones (shadow, mid, lit) for the sketched, cel-shaded look. */
function toonRamp(): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array([55, 140, 235]), 3, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}

/** Pencil hatching on paper, used as the sketched gem's texture. */
function hatchTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(40,36,30,0.55)';
  g.lineCap = 'round';
  // loose diagonal strokes of uneven length and weight, like quick pencil shading
  for (let i = -256; i < 256; i += 9) {
    g.lineWidth = 0.8 + Math.random() * 1.2;
    const off = Math.random() * 30;
    g.beginPath();
    g.moveTo(i + off, off);
    g.lineTo(i + 256 - off * 0.5 + (Math.random() - 0.5) * 8, 256 - off * 0.3);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1.5, 1.5);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function shardGeometry(kind: ShardShape): THREE.BufferGeometry {
  if (kind === 'cube') return new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const g = new THREE.OctahedronGeometry(0.12, 0);
  g.scale(1, 1.6, 1);
  return g;
}

/** The pylon's stand: stone tiers, a glowing ring under the crystal, two stone claws, vines. It never spins. */
function pylonBase(look: CrystalLook): { group: THREE.Group; ring: THREE.Mesh; motes: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.position.y = -2.05;
  if (look.astral) return astralBase(look);
  const stone = new THREE.MeshStandardMaterial({ color: 0x6d7480, roughness: 0.9, flatShading: true });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x4a505c, roughness: 0.95, flatShading: true });
  const tier = (rTop: number, rBot: number, h: number, y: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 8), mat);
    m.position.y = y;
    m.rotation.y = Math.PI / 8;
    group.add(m);
  };
  tier(1.35, 1.5, 0.32, 0, stoneDark);
  tier(1.05, 1.2, 0.36, 0.34, stone);
  tier(0.78, 0.92, 0.3, 0.67, stoneDark);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 24), new THREE.MeshBasicMaterial({ color: look.light }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.83;
  group.add(ring);
  for (const side of [-1, 1]) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.95, 0.4, 0), new THREE.Vector3(side * 1.25, 1.1, 0), new THREE.Vector3(side * 1.2, 1.9, 0), new THREE.Vector3(side * 0.95, 2.4, 0),
    ]);
    group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.11, 5), stone));
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.35, 5), stone);
    tip.position.set(side * 0.88, 2.55, 0);
    tip.rotation.z = side * 0.5;
    group.add(tip);
  }
  const vineMat = new THREE.MeshStandardMaterial({ color: 0x3f9a2a, roughness: 0.7, flatShading: true });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x5fcf3a, roughness: 0.6, flatShading: true });
  const leafGeo = new THREE.OctahedronGeometry(0.09);
  leafGeo.scale(1.6, 0.5, 1);
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const vine = (pts: [number, number, number][], leaves: number) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 40, 0.035, 5), vineMat));
    for (let i = 1; i <= leaves; i++) {
      const l = new THREE.Mesh(leafGeo, leafMat);
      l.position.copy(c.getPoint(i / (leaves + 1)));
      l.rotation.set(rnd() * 2, rnd() * 6, rnd() * 2);
      group.add(l);
    }
  };
  const spiral = (r0: number, r1: number, y0: number, y1: number, a0: number, turns: number): [number, number, number][] =>
    Array.from({ length: 16 }, (_, i) => {
      const k = i / 15, a = a0 + k * turns * Math.PI * 2, r = r0 + (r1 - r0) * k;
      return [Math.cos(a) * r, y0 + (y1 - y0) * k, Math.sin(a) * r];
    });
  vine(spiral(1.52, 0.95, -0.12, 0.78, 0.4, 0.9), 7);
  vine(spiral(1.4, 1.0, -0.05, 0.6, 2.9, 0.6), 5);
  vine([[-1.22, 0.5, 0.12], [-1.32, 1.0, 0.1], [-1.27, 1.5, 0.08], [-1.15, 1.9, 0.06]], 4);
  vine([[1.2, 0.45, -0.1], [1.3, 0.85, -0.12], [1.28, 1.25, -0.1]], 3);
  // little lights drifting up from the ring
  const motes: THREE.Mesh[] = [];
  const moteGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Mesh(moteGeo, new THREE.MeshBasicMaterial({ color: look.core, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData = { a: (i / 12) * Math.PI * 2, r: 0.25 + ((i * 37) % 10) / 20, t: (i * 0.73) % 3 };
    group.add(m);
    motes.push(m);
  }
  return { group, ring, motes };
}

/** The pylon's base once the Astral Infection takes it: a cracked slab of dark astral rock glowing orange from
 *  inside, cyan crystals breaking out of it, and the two arms grown into pale, gnarled astral branches. */
function astralBase(look: CrystalLook): { group: THREE.Group; ring: THREE.Mesh; motes: THREE.Mesh[] } {
  const group = new THREE.Group();
  group.position.y = -2.05;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rock = new THREE.MeshStandardMaterial({ color: 0x2e2448, roughness: 0.85, flatShading: true });
  const rockLight = new THREE.MeshStandardMaterial({ color: 0x4c3f6e, roughness: 0.8, flatShading: true });
  const ember = new THREE.MeshBasicMaterial({ color: 0xff8a32 });
  const crystal = new THREE.MeshStandardMaterial({ color: 0x5fe8ff, emissive: 0x1aa6c8, emissiveIntensity: 0.9, roughness: 0.15, metalness: 0.1, flatShading: true, transparent: true, opacity: 0.92 });
  const bark = new THREE.MeshStandardMaterial({ color: 0x9a94b4, roughness: 0.75, flatShading: true });
  // the slab: a squat six-sided plinth, chipped, on a bed of broken rock
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 1.15, 0.86, 6), rockLight);
  plinth.position.y = 0.4;
  group.add(plinth);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + rnd() * 0.4, r = 1.05 + rnd() * 0.35, s = 0.32 + rnd() * 0.3;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), i % 3 ? rock : rockLight);
    chunk.position.set(Math.cos(a) * r, s * 0.35, Math.sin(a) * r);
    chunk.scale.set(1, 0.62 + rnd() * 0.3, 1);
    chunk.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    group.add(chunk);
  }
  // orange cracks running up the plinth's faces (zigzags of thin glowing bars)
  for (let f = 0; f < 6; f++) {
    const a = (f / 6) * Math.PI * 2 + Math.PI / 6;
    let y = 0.02, x = (rnd() - 0.5) * 0.3;
    while (y < 0.78) {
      const len = 0.12 + rnd() * 0.12, tilt = (rnd() - 0.5) * 1.1;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.035, len, 0.02), ember);
      const r = 1.13 - (y / 0.86) * 0.32 + 0.012; // just outside the sloping face
      bar.position.set(Math.cos(a) * r - Math.sin(a) * x, y + len / 2, Math.sin(a) * r + Math.cos(a) * x);
      bar.rotation.y = -a + Math.PI / 2;
      bar.rotation.z = tilt;
      group.add(bar);
      y += len * 0.9;
      x += Math.sin(tilt) * len * 0.6;
    }
  }
  // cyan crystals breaking out between the rocks, leaning outward
  const shard = new THREE.OctahedronGeometry(0.16, 0);
  shard.scale(0.55, 2.2, 0.55);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    for (let k = 0; k < 3; k++) {
      const s = k === 0 ? 1.2 : 0.55 + rnd() * 0.35;
      const m = new THREE.Mesh(shard, crystal);
      m.scale.setScalar(s);
      m.position.set(Math.cos(a + (k - 1) * 0.16) * (1.05 + k * 0.06), 0.22 + s * 0.16, Math.sin(a + (k - 1) * 0.16) * (1.05 + k * 0.06));
      m.rotation.set(Math.sin(a) * 0.5 + (rnd() - 0.5) * 0.4, rnd(), -Math.cos(a) * 0.5 + (rnd() - 0.5) * 0.4);
      group.add(m);
    }
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 6, 24), new THREE.MeshBasicMaterial({ color: look.light }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.85;
  group.add(ring);
  // the arms: pale astral branches, gnarled, forking near the top, cyan crystal buds at their tips
  const branch = (pts: [number, number, number][], r: number) => {
    const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    group.add(new THREE.Mesh(new THREE.TubeGeometry(c, 14, r, 5), bark));
    const bud = new THREE.Mesh(shard, crystal);
    bud.scale.setScalar(r * 6);
    const end = c.getPoint(1), dir = c.getTangent(1);
    bud.position.copy(end);
    bud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(bud);
    return c;
  };
  for (const side of [-1, 1]) {
    const arm = branch([[side * 0.8, 0.7, 0], [side * 1.22, 1.15, 0.05], [side * 1.12, 1.7, -0.05], [side * 1.25, 2.15, 0.04], [side * 0.98, 2.6, 0]], 0.1);
    for (const [k, dx, dy] of [[0.45, 0.42, 0.3], [0.72, -0.08, 0.45], [0.86, 0.36, 0.22]] as const) {
      const p = arm.getPoint(k);
      branch([[p.x, p.y, p.z], [p.x + side * dx * 0.5, p.y + dy * 0.6, p.z + 0.05], [p.x + side * dx, p.y + dy, p.z]], 0.045);
    }
    // glowing orange knots in the bark
    for (const k of [0.25, 0.55]) {
      const p = arm.getPoint(k);
      const knot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.06), ember);
      knot.position.set(p.x, p.y, p.z + 0.09);
      group.add(knot);
    }
  }
  // cyan and orange motes drifting up from the ring
  const motes: THREE.Mesh[] = [];
  const moteGeo = new THREE.BoxGeometry(0.05, 0.05, 0.05);
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(moteGeo, new THREE.MeshBasicMaterial({ color: i % 2 ? 0x6ff3ff : 0xffa24a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.userData = { a: (i / 14) * Math.PI * 2, r: 0.25 + ((i * 37) % 10) / 20, t: (i * 0.73) % 3 };
    group.add(m);
    motes.push(m);
  }
  return { group, ring, motes };
}

export function mountSaveCrystal(el: HTMLElement, onTap: () => void, look: CrystalLook): CrystalControls {
  let active = false;
  let flash = 0;
  /** Matte rock (not the gems' glossy coat); whatever is painted teal (the gem, the runes) glows. */
  const stoneMaterial = () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true });
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * smoothstep(0.3, 0.6, vColor.g - vColor.r) * 0.9;');
    };
    return m;
  };
  const zFor = (l: CrystalLook) => (l.shape === 'pylon' ? 8.6 : l.shape === 'stone' ? 7.8 : l.shape === 'icicle' ? 7 : 6.4);

  const build = (look: CrystalLook) => (s: Stage) => {
    const coreColor = new THREE.Color(look.core);
    const coreHsl = { h: 0, s: 0, l: 0 };
    coreColor.getHSL(coreHsl);
    const geo = crystalGeometry(look.shape);
    geo.computeVertexNormals();
    const gem = new THREE.Mesh(
      geo,
      look.sketch
        ? new THREE.MeshToonMaterial({ color: look.body, gradientMap: toonRamp(), map: hatchTexture(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
        : look.shape === 'stone'
          ? stoneMaterial()
          : new THREE.MeshPhysicalMaterial({
            color: geo.attributes.color ? 0xffffff : look.body, vertexColors: !!geo.attributes.color, emissive: look.emissive, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05,
            flatShading: true, transparent: true, opacity: look.opacity,
          }),
    );
    s.root.add(gem);
    const edgeMat = new THREE.LineBasicMaterial({ color: look.edge, transparent: true, opacity: look.wire ? 1 : 0.35 });
    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), edgeMat);
    s.root.add(edges);
    // sketched look: an ink silhouette (back faces, slightly bigger) and pencil lines that wobble ("boil")
    const sketchLines: { line: THREE.LineSegments; base: Float32Array }[] = [];
    let nextBoil = 0;
    if (look.sketch) {
      edges.visible = false;
      const hull = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: look.edge, side: THREE.BackSide }));
      hull.scale.setScalar(1.035);
      s.root.add(hull);
      const base = new THREE.EdgesGeometry(geo, 10).attributes.position.array as Float32Array;
      for (let k = 0; k < 3; k++) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(base), 3));
        const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: look.edge, transparent: true, opacity: [0.95, 0.6, 0.4][k] }));
        s.root.add(line);
        sketchLines.push({ line, base });
      }
    }
    const boil = () => {
      for (const { line, base } of sketchLines) {
        const pos = line.geometry.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        // each stroke overshoots/undershoots a little, like a quick pencil line
        for (let i = 0; i < base.length; i++) arr[i] = base[i] * (1 + (Math.random() - 0.5) * 0.05) + (Math.random() - 0.5) * 0.03;
        pos.needsUpdate = true;
      }
    };
    boil();

    const coreMat = new THREE.MeshBasicMaterial({ color: coreColor.clone(), transparent: !!look.wire, opacity: look.wire ? 0.8 : 1, wireframe: !!look.wire });
    // the bulb's core is a curly filament; everything else has a little diamond
    const core = new THREE.Mesh(look.shape === 'bulb' ? new THREE.TorusKnotGeometry(0.24, 0.035, 64, 6, 2, 5) : new THREE.OctahedronGeometry(0.32, 0), coreMat);
    if (look.shape === 'bulb') { core.renderOrder = 10; coreMat.depthTest = false; } // the filament always shows through the glass
    core.scale.y = look.shape === 'icicle' ? 2 : look.shape === 'bulb' ? 1 : 1.5;
    s.root.add(core);
    core.visible = look.shape !== 'emblem' && look.shape !== 'omega' && look.shape !== 'stone'; // the emblem's body is its own centre; the Ω is open
    const glow = new THREE.PointLight(look.light, 6, 5);
    s.root.add(glow);
    // the pylon: the crystal floats over a stand that stays put while the crystal turns
    const pylon = look.shape === 'pylon' ? pylonBase(look) : null;
    if (pylon) s.scene.add(pylon.group);
    const lift = pylon ? 0.45 : 0;

    // cyberpunk: two colour-split "ghost" outlines that tear sideways while it glitches
    const canGlitch = look.shape === 'cube';
    const ghosts: THREE.LineSegments[] = [];
    if (canGlitch) {
      for (const c of [0x00f0ff, 0xf5e400]) {
        const gh = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0 }));
        s.root.add(gh);
        ghosts.push(gh);
      }
    }
    let glitch = 0;
    let held = 0; // seconds spent above BADGE_SPIN in a row (it drains fast when you let up)
    let burst = 0;

    // orbiting pieces live outside root so they keep circling while you spin the crystal
    const shardMat = look.sketch
      ? new THREE.MeshToonMaterial({ color: look.body, gradientMap: toonRamp(), map: hatchTexture() })
      : new THREE.MeshStandardMaterial({ color: look.body, emissive: look.emissive, flatShading: true, wireframe: !!look.wire });
    const shards: THREE.Object3D[] = [];
    const kind = look.shards in FLOATER_COUNT ? (look.shards as FloaterKind) : null;
    const count = pylon ? 0 : kind ? FLOATER_COUNT[kind] : 3;
    for (let i = 0; i < count; i++) {
      if (kind) {
        const f = makeFloater(kind, i);
        s.scene.add(f);
        shards.push(f);
        continue;
      }
      const shard = new THREE.Mesh(shardGeometry(look.shards), shardMat);
      if (look.sketch) {
        // the same inked outline as the main gem (back faces, slightly bigger, flat ink)
        const outline = new THREE.Mesh(shard.geometry, new THREE.MeshBasicMaterial({ color: look.edge, side: THREE.BackSide }));
        outline.scale.setScalar(1.18);
        shard.add(outline);
        shard.add(new THREE.LineSegments(new THREE.EdgesGeometry(shard.geometry), new THREE.LineBasicMaterial({ color: look.edge })));
      }
      s.scene.add(shard);
      shards.push(shard);
    }

    return {
      onTap() {
        flash = 1;
        onTap();
      },
      tick(t: number, dt: number) {
        const motion = s.reducedMotion ? 0 : 1;
        s.root.position.y = lift + Math.sin(t * 1.6) * 0.08 * motion;
        s.root.position.x = 0;
        const speed = active ? 4.5 : 2.6;
        const pulse = Math.sin(t * speed) * (active ? 0.14 : 0.07);
        flash = Math.max(0, flash - dt * 2.5);
        if (look.shape === 'ring') {
          gem.rotation.z = -t * 2.4; // like a loading spinner
          edges.rotation.z = gem.rotation.z;
        }
        if (look.shape === 'heart') {
          // heartbeat: two quick beats, then a rest
          const ph = (t * 1.1) % 1;
          const beat = Math.exp(-(((ph - 0.08) / 0.05) ** 2)) * 0.1 + Math.exp(-(((ph - 0.26) / 0.05) ** 2)) * 0.07;
          gem.scale.setScalar(1 + beat * motion);
          edges.scale.setScalar(1 + beat * motion);
        }
        if (look.shape === 'star') {
          // twinkle: a little pulse in size and brightness
          const tw = 1 + Math.max(0, Math.sin(t * 3.1)) ** 8 * 0.12 + Math.sin(t * 2) * 0.02;
          gem.scale.setScalar(tw);
          edges.scale.setScalar(tw);
        }
        if (pylon) {
          (pylon.ring.material as THREE.MeshBasicMaterial).color.set(look.light).offsetHSL(0, 0, Math.sin(t * 2.2) * 0.08 + flash * 0.2);
          for (const m of pylon.motes) {
            const d = m.userData as { a: number; r: number; t: number };
            d.t += dt * motion;
            const k = (d.t % 3) / 3;
            m.position.set(Math.cos(d.a + k * 2) * d.r, 0.85 + k * 3, Math.sin(d.a + k * 2) * d.r);
            (m.material as THREE.MeshBasicMaterial).opacity = Math.sin(k * Math.PI) * 0.9;
            m.rotation.set(t, t * 1.3, 0);
          }
        }
        if (sketchLines.length && t > nextBoil) {
          boil();
          nextBoil = t + 0.12;
        }
        coreMat.color.setHSL(coreHsl.h, coreHsl.s, Math.min(0.97, coreHsl.l + pulse * 0.6 + flash * 0.15));
        glow.intensity = ((active ? 9 : 5) + pulse * 14 + flash * 10) * (look.sketch ? 0.12 : 1);

        debugState.spin = s.spin;
        debugState.glitchAt = GLITCH_SPIN;
        debugState.canGlitch = canGlitch;
        if (canGlitch) {
          // ramps up quickly past the threshold and fades out a moment after it slows
          const over = Math.max(0, (s.spin - GLITCH_SPIN) / GLITCH_SPIN);
          glitch = over > 0 ? Math.min(1, glitch + dt * (3 + over * 6)) : Math.max(0, glitch - dt * 2.2);
          burst -= dt;
          const tearing = glitch > 0 && (burst > 0 || Math.random() < glitch * 0.1);
          if (burst <= 0 && tearing) burst = 0.03 + Math.random() * 0.05;
          const jx = tearing ? (Math.random() - 0.5) * 0.16 * glitch : 0;
          s.root.position.x = jx * 0.5;
          ghosts.forEach((gh, i) => {
            (gh.material as THREE.LineBasicMaterial).opacity = glitch * (tearing ? 0.6 : 0.2);
            gh.position.set((i ? -1 : 1) * (0.06 + Math.abs(jx)) * glitch, tearing ? (Math.random() - 0.5) * 0.08 : 0, 0);
          });
          gem.visible = !(tearing && Math.random() < 0.08 * glitch);
          edgeMat.opacity = 0.35 + glitch * 0.5;
          el.classList.toggle('is-glitching', glitch > 0.5);
          held = s.spin > BADGE_SPIN ? held + dt : Math.max(0, held - dt * 3);
          // the longer you keep it up, the harder it tears, so you can feel it getting close
          if (held > 0) glitch = Math.min(1, Math.max(glitch, 0.5 + (held / BADGE_HOLD) * 0.5));
          if (held >= BADGE_HOLD) dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'glitched' }));
        }

        shards.forEach((sh, i) => {
          if (kind) return moveFloater(kind, sh, i, count, t * motion, s.root.position.y);
          const a = t * 0.9 * motion + (i * Math.PI * 2) / 3;
          sh.position.set(Math.cos(a) * 1.6, Math.sin(a * 1.3) * 0.5 + s.root.position.y, Math.sin(a) * 1.6);
          sh.rotation.y = t * 2 * motion;
          sh.rotation.x = t * motion;
        });
      },
    };
  };

  const stage = createStage(el, build(look), { idleSpin: 0.35, z: zFor(look), rim: look.light, realignAfter: 2.5, fx: look.fx });
  return {
    stage,
    setActive: (on) => (active = on),
    setLook(l) {
      el.classList.remove('is-glitching');
      stage.rebuild(build(l), { rim: l.light, z: zFor(l), fx: l.fx });
    },
  };
}
