// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildD20, frontFace, snapTarget } from '../src/three/d20';

// jsdom has no canvas 2D context; give the label code a harmless stub
HTMLCanvasElement.prototype.getContext = (() => ({ fillText() {}, fillRect() {}, set fillStyle(_v: string) {}, set font(_v: string) {}, set textAlign(_v: string) {}, set textBaseline(_v: string) {} })) as any;

describe('D20', () => {
  const root = new THREE.Group();
  const faces = buildD20(root);

  it('has 20 faces numbered 1-20, opposite faces summing to 21', () => {
    expect(faces.map((f) => f.num).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    for (const f of faces) {
      const opp = faces.find((g) => g.normal.dot(f.normal) < -0.99)!;
      expect(f.num + opp.num).toBe(21);
    }
  });

  it('snaps any orientation so the front face points straight at the camera, number upright', () => {
    for (let trial = 0; trial < 50; trial++) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.random() * 6.3, Math.random() * 6.3, Math.random() * 6.3));
      const face = frontFace(q, faces);
      const t = snapTarget(q, face);
      // face normal now points at the camera (+Z)
      const n = face.normal.clone().applyQuaternion(t);
      expect(n.z).toBeGreaterThan(0.9999);
      // the label's up vector now points up on screen
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(face.label.quaternion).applyQuaternion(t);
      expect(up.y).toBeGreaterThan(0.999);
      // and the snapped face is still the front one (no jump to another number)
      expect(frontFace(t, faces).num).toBe(face.num);
    }
  });

  it('the snap is a small correction, not a big flip', () => {
    const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.4, 1.1, 0.2));
    const t = snapTarget(q, frontFace(q, faces));
    expect(q.angleTo(t)).toBeLessThan(Math.PI / 2);
  });
});

import { crystalGeometry } from '../src/three/saveCrystal';
describe('cyberpunk cube', () => {
  it('stands on a corner, with the top corner straight above the centre', () => {
    const p = crystalGeometry('cube').attributes.position;
    let top = { x: 0, y: -Infinity, z: 0 };
    for (let i = 0; i < p.count; i++) if (p.getY(i) > top.y) top = { x: p.getX(i), y: p.getY(i), z: p.getZ(i) };
    expect(Math.abs(top.x)).toBeLessThan(1e-6);
    expect(Math.abs(top.z)).toBeLessThan(1e-6);
  });
});
