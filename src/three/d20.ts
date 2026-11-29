/**
 * "I'm feeling lucky" D20. Flick it (or call roll()); when it slows down it snaps so the face
 * nearest the camera points straight at you with its number upright, then reports that number.
 */
import * as THREE from 'three';
import { createStage, type Stage, type StageHooks } from './stage';

export interface D20Controls {
  stage: Stage;
  roll(): void;
  setLook(look: { body: number; edge: number; num: string }): void;
}

interface Face {
  num: number;
  normal: THREE.Vector3; // local space
  label: THREE.Mesh;
}

const ROLL_MIN_SPEED = 0.035; // a flick faster than this counts as a roll
const SETTLE_SPEED = 0.025; // start snapping when it has slowed to this
const SETTLE_SECONDS = 0.5;

/** Rotation that brings `face` to point at the camera (+Z) with its number upright. Exported for tests. */
export function snapTarget(current: THREE.Quaternion, face: Face): THREE.Quaternion {
  const zAxis = new THREE.Vector3(0, 0, 1);
  const nWorld = face.normal.clone().applyQuaternion(current);
  const toCamera = new THREE.Quaternion().setFromUnitVectors(nWorld, zAxis);
  // the label's "up" after facing the camera; spin around Z so it reads upright
  const labelUpLocal = new THREE.Vector3(0, 1, 0).applyQuaternion(face.label.quaternion);
  const up = labelUpLocal.applyQuaternion(current).applyQuaternion(toCamera);
  const roll = new THREE.Quaternion().setFromAxisAngle(zAxis, Math.atan2(up.x, up.y));
  return roll.multiply(toCamera).multiply(current.clone());
}

/** The face currently pointing most towards the camera. */
export function frontFace(current: THREE.Quaternion, faces: Face[]): Face {
  let best = faces[0];
  let bestZ = -Infinity;
  for (const f of faces) {
    const z = f.normal.clone().applyQuaternion(current).z;
    if (z > bestZ) {
      bestZ = z;
      best = f;
    }
  }
  return best;
}

/** Twenty faces with numbers; opposite faces add up to 21 like a real die. */
export function buildD20(root: THREE.Object3D, look: { body: number; edge: number; num: string } = { body: 0x5c0f22, edge: 0xd9445f, num: '#ffd6de' }): Face[] {
  const geo = new THREE.IcosahedronGeometry(1.25, 0).toNonIndexed();
  root.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: look.body, emissive: look.body, emissiveIntensity: 0.25, roughness: 0.35, metalness: 0.25, flatShading: true })));
  root.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: look.edge, transparent: true, opacity: 0.85 })));

  const pos = geo.attributes.position;
  const raw: { centre: THREE.Vector3; normal: THREE.Vector3 }[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i);
    b.fromBufferAttribute(pos, i + 1);
    c.fromBufferAttribute(pos, i + 2);
    raw.push({
      centre: a.clone().add(b).add(c).divideScalar(3),
      normal: new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize(),
    });
  }
  // pair each face with its opposite so numbers sum to 21
  const nums = new Array<number>(raw.length).fill(0);
  let next = 1;
  for (let i = 0; i < raw.length; i++) {
    if (nums[i]) continue;
    const opp = raw.findIndex((r, j) => j !== i && !nums[j] && r.normal.dot(raw[i].normal) < -0.99);
    nums[i] = next;
    if (opp >= 0) nums[opp] = 21 - next;
    next++;
  }

  return raw.map((f, i) => {
    const num = nums[i];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = look.num;
    ctx.font = '700 64px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), 64, 66);
    if (num === 6 || num === 9) ctx.fillRect(42, 102, 44, 6); // tell 6 from 9
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true }));
    label.position.copy(f.centre).addScaledVector(f.normal, 0.01);
    // orient the label so its "up" points towards the face's top vertex area (consistent per face)
    label.up.set(0, 1, 0);
    if (Math.abs(f.normal.y) > 0.95) label.up.set(0, 0, -1);
    label.lookAt(label.position.clone().add(f.normal));
    root.add(label);
    return { num, normal: f.normal, label };
  });
}

export function mountD20(
  el: HTMLElement,
  onResult: (n: number) => void,
  onRolling: () => void,
  dragEl?: HTMLElement,
  look?: { body: number; edge: number; num: string },
): D20Controls {
  let faces: Face[] = [];
  let phase: 'idle' | 'rolling' | 'settling' | 'rested' = 'idle';
  let counted = false;
  let settleT = 0;
  let from = new THREE.Quaternion();
  let target = new THREE.Quaternion();
  let face: Face | null = null;

  const build = (look?: { body: number; edge: number; num: string }) => (s: Stage): StageHooks => {
      faces = buildD20(s.root, look);
      return {
        onGrab() {
          phase = 'idle';
          s.idleSpin = 0;
        },
        onRelease(speed) {
          counted = speed > ROLL_MIN_SPEED;
          phase = 'rolling';
          if (counted) onRolling();
        },
        tick(_t, dt) {
          if (phase === 'rolling' && Math.hypot(s.vel.x, s.vel.y) < SETTLE_SPEED) {
            s.vel.x = s.vel.y = 0;
            face = frontFace(s.root.quaternion, faces);
            from = s.root.quaternion.clone();
            target = snapTarget(from, face);
            settleT = 0;
            phase = 'settling';
          }
          if (phase === 'settling') {
            settleT = Math.min(1, settleT + dt / SETTLE_SECONDS);
            const e = 1 - Math.pow(1 - settleT, 3); // ease-out
            s.root.quaternion.slerpQuaternions(from, target, e);
            if (settleT >= 1) {
              phase = 'rested';
              if (counted && face) onResult(face.num);
            }
          }
        },
      };
  };
  const stage = createStage(el, build(look), { idleSpin: 0.2, damping: 0.965, z: 6, dragEl, rim: look?.edge });

  return {
    stage,
    roll() {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.28 + Math.random() * 0.12;
      stage.vel.x = Math.cos(angle) * speed;
      stage.vel.y = Math.sin(angle) * speed;
      stage.idleSpin = 0;
      counted = true;
      phase = 'rolling';
      onRolling();
    },
    setLook(l) {
      // keep the die's current orientation; only the materials/labels change
      const q = stage.root.quaternion.clone();
      stage.rebuild(build(l), { rim: l.edge });
      stage.root.quaternion.copy(q);
    },
  };
}
