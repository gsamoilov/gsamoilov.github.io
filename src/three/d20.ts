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
const DAMPING = 0.965; // spin slowdown per 1/60 s when you just turn it
const ROLL_DAMPING = 0.982; // and during a roll: it tumbles about twice as long
const MIN_ROLL = 0.16; // a counted flick spins at least this fast (radians per 1/60 s)
const HANDOFF_SPEED = 0.04; // below this, gravity starts to matter (radians per 1/60 s)
const FRICTION = 0.0006; // ...and it loses speed steadily, so it comes to a real stop instead of creeping forever
const SPRING = 0.01; // gravity rocking it onto the nearest face: angular pull per radian off-flat, per 1/60 s
const ROCK_DAMP = 0.9; // the rocking dies down (a little overshoot, like a die rocking on its edge)
const STILL = 0.0015; // the number is read only once it's this still (about 1% of a roll's speed)...
const FLAT = 0.01; // ...and lying this flat (radians, ~0.6°)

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

/**
 * An icosahedron with rounded (chamfered) edges and corners, like a real resin die. Each face is inset; the strips
 * between neighbouring faces and the little pentagons at the corners blend the face normals, so light rolls round
 * the edges. Also returns the ridge lines along the middle of each rounded edge, for the glowing outline.
 */
function chamferedIco(radius: number, inset: number): { mesh: THREE.BufferGeometry; ridges: THREE.BufferGeometry } {
  const src = new THREE.IcosahedronGeometry(radius, 0).toNonIndexed().attributes.position;
  // the 12 corners, and each face as three corner indices
  const corners: THREE.Vector3[] = [];
  const cornerOf = (v: THREE.Vector3) => {
    let i = corners.findIndex((c) => c.distanceToSquared(v) < 1e-6);
    if (i < 0) i = corners.push(v.clone()) - 1;
    return i;
  };
  const faces: { ids: number[]; n: THREE.Vector3; ins: Map<number, THREE.Vector3> }[] = [];
  for (let i = 0; i < src.count; i += 3) {
    const vs = [0, 1, 2].map((j) => new THREE.Vector3().fromBufferAttribute(src, i + j));
    const centre = vs[0].clone().add(vs[1]).add(vs[2]).divideScalar(3);
    const n = new THREE.Vector3().subVectors(vs[1], vs[0]).cross(new THREE.Vector3().subVectors(vs[2], vs[0])).normalize();
    const ids = vs.map(cornerOf);
    faces.push({ ids, n, ins: new Map(ids.map((id, j) => [id, vs[j].clone().lerp(centre, inset)])) });
  }
  const pos: number[] = [], nor: number[] = [];
  // a triangle, wound to face outwards
  const tri = (a: THREE.Vector3, na: THREE.Vector3, b: THREE.Vector3, nb: THREE.Vector3, c: THREE.Vector3, nc: THREE.Vector3) => {
    const out = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).dot(a.clone().add(b).add(c)) < 0;
    for (const [v, n] of out ? [[a, na], [c, nc], [b, nb]] : [[a, na], [b, nb], [c, nc]]) (pos.push(v.x, v.y, v.z), nor.push(n.x, n.y, n.z));
  };
  for (const f of faces) tri(f.ins.get(f.ids[0])!, f.n, f.ins.get(f.ids[1])!, f.n, f.ins.get(f.ids[2])!, f.n);
  const ridge: number[] = [];
  for (let fi = 0; fi < faces.length; fi++) {
    for (let gi = fi + 1; gi < faces.length; gi++) {
      const f = faces[fi], g = faces[gi];
      const shared = f.ids.filter((id) => g.ids.includes(id));
      if (shared.length !== 2) continue;
      const [i, j] = shared;
      const fi_ = f.ins.get(i)!, fj = f.ins.get(j)!, gi_ = g.ins.get(i)!, gj = g.ins.get(j)!;
      tri(fi_, f.n, fj, f.n, gj, g.n);
      tri(fi_, f.n, gj, g.n, gi_, g.n);
      const a = fi_.clone().add(gi_).multiplyScalar(0.5), b = fj.clone().add(gj).multiplyScalar(0.5);
      // the ridge sits on the rounded edge's crown, a touch outside the chord
      const lift = (v: THREE.Vector3) => v.addScaledVector(f.n.clone().add(g.n).normalize(), 0.012);
      lift(a); lift(b);
      ridge.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
  }
  corners.forEach((c, ci) => {
    const around = faces.filter((f) => f.ids.includes(ci));
    const tip = c.clone().normalize();
    const mid = around.reduce((m, f) => m.add(f.ins.get(ci)!), new THREE.Vector3()).divideScalar(around.length);
    mid.addScaledVector(tip, 0.02); // a slight dome
    // order the five inset points round the corner
    const u = new THREE.Vector3().subVectors(around[0].ins.get(ci)!, mid).normalize();
    const w = new THREE.Vector3().crossVectors(tip, u);
    const ring = around.map((f) => ({ p: f.ins.get(ci)!, n: f.n, a: Math.atan2(new THREE.Vector3().subVectors(f.ins.get(ci)!, mid).dot(w), new THREE.Vector3().subVectors(f.ins.get(ci)!, mid).dot(u)) }))
      .sort((x, y) => x.a - y.a);
    ring.forEach((r, k) => {
      const q = ring[(k + 1) % ring.length];
      tri(mid, tip, r.p, r.n, q.p, q.n);
    });
  });
  const mesh = new THREE.BufferGeometry();
  mesh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  mesh.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  const ridges = new THREE.BufferGeometry();
  ridges.setAttribute('position', new THREE.Float32BufferAttribute(ridge, 3));
  return { mesh, ridges };
}

/** Twenty faces with numbers; opposite faces add up to 21 like a real die. */
export function buildD20(root: THREE.Object3D, look: { body: number; edge: number; num: string } = { body: 0x5c0f22, edge: 0xd9445f, num: '#ffd6de' }): Face[] {
  const geo = new THREE.IcosahedronGeometry(1.25, 0).toNonIndexed();
  // a glowing heart inside, seen through a glassy, lacquered shell
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.62, 0), new THREE.MeshBasicMaterial({ color: look.edge, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.name = 'core';
  core.renderOrder = 0;
  root.add(core);
  const round = chamferedIco(1.25, 0.09);
  const shell = new THREE.Mesh(round.mesh, new THREE.MeshPhysicalMaterial({
    color: look.body, emissive: look.body, emissiveIntensity: 0.3, roughness: 0.16, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.06,
    transparent: true, opacity: 0.86, envMapIntensity: 1.4,
  }));
  shell.renderOrder = 1;
  root.add(shell);
  const edges = new THREE.LineSegments(round.ridges, new THREE.LineBasicMaterial({ color: look.edge, transparent: true, opacity: 0.75 }));
  edges.name = 'edges';
  edges.renderOrder = 2;
  root.add(edges);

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
    // the 20 is gilded and the 1 is cursed; the rest glow softly in the theme's number colour
    const ink = num === 20 ? '#ffd54a' : num === 1 ? '#ff4a3d' : look.num;
    ctx.font = `700 ${num === 20 ? 70 : 64}px "Outfit", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = ink;
    ctx.shadowBlur = num === 20 || num === 1 ? 18 : 10;
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText(String(num), 64, 66);
    ctx.fillStyle = ink;
    ctx.fillText(String(num), 64, 66);
    ctx.shadowBlur = 0;
    if (num === 6 || num === 9) ctx.fillRect(42, 102, 44, 6); // tell 6 from 9
    if (num === 20) {
      // a little crown of rays over the 20
      ctx.beginPath();
      ctx.moveTo(40, 28); ctx.lineTo(48, 16); ctx.lineTo(56, 26); ctx.lineTo(64, 10); ctx.lineTo(72, 26); ctx.lineTo(80, 16); ctx.lineTo(88, 28);
      ctx.closePath();
      ctx.fill();
    }
    const label = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false }));
    label.renderOrder = 3;
    label.position.copy(f.centre).addScaledVector(f.normal, 0.01);
    // orient the label so its "up" points towards the face's top vertex area (consistent per face)
    label.up.set(0, 1, 0);
    if (Math.abs(f.normal.y) > 0.95) label.up.set(0, 0, -1);
    label.lookAt(label.position.clone().add(f.normal));
    root.add(label);
    return { num, normal: f.normal, label };
  });
}

/** Sparks: a small pool of glowing points. Thrown off the die while it spins fast, and in a burst when it lands. */
function makeSparks(scene: THREE.Scene, max = 140) {
  const pos = new Float32Array(max * 3);
  const col = new Float32Array(max * 3);
  const vel = new Float32Array(max * 3);
  const life = new Float32Array(max);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const dot = document.createElement('canvas');
  dot.width = dot.height = 32;
  const d = dot.getContext('2d')!;
  const g = d.createRadialGradient?.(16, 16, 0, 16, 16, 16);
  if (g) {
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.6)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    d.fillStyle = g;
    d.fillRect(0, 0, 32, 32);
  }
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.18, map: new THREE.CanvasTexture(dot), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  scene.add(pts);
  for (let i = 0; i < max; i++) pos[i * 3 + 2] = 99; // parked behind the camera
  let next = 0;
  const c = new THREE.Color();
  return {
    emit(p: THREE.Vector3, v: THREE.Vector3, color: number, l = 0.9) {
      const i = next++ % max;
      p.toArray(pos, i * 3);
      v.toArray(vel, i * 3);
      c.set(color).toArray(col, i * 3);
      life[i] = l;
    },
    step(dt: number) {
      for (let i = 0; i < max; i++) {
        if (life[i] <= 0) continue;
        life[i] -= dt;
        const k = i * 3;
        vel[k + 1] -= dt * 0.8; // a little gravity
        vel[k] *= 0.985; vel[k + 1] *= 0.985; vel[k + 2] *= 0.985;
        pos[k] += vel[k] * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += vel[k + 2] * dt;
        const fade = Math.max(0, Math.min(1, life[i] * 2.5));
        col[k] *= fade > 0.99 ? 1 : 0.94; col[k + 1] *= fade > 0.99 ? 1 : 0.94; col[k + 2] *= fade > 0.99 ? 1 : 0.94;
        if (life[i] <= 0) pos[k + 2] = 99;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
  };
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
  let settleFor = SETTLE_SECONDS;
  let from = new THREE.Quaternion();
  let target = new THREE.Quaternion();
  let face: Face | null = null;
  const rock = new THREE.Vector3(); // gravity's rocking, as a world-space angular velocity (radians per 1/60 s)
  const axis = new THREE.Vector3();
  const spin = new THREE.Quaternion();
  let landed: (n: number) => void = () => {};
  let kick: (amp: number) => void = () => {};
  let lastOff = 0;
  let shown: Face | null = null; // the face just rolled, lit up for a moment
  let glow = 0;

  let crit = 0; // > 0 for a moment after a natural 20 or 1
  let critKind: 'twenty' | 'one' | null = null;
  const build = (look?: { body: number; edge: number; num: string }) => (s: Stage): StageHooks => {
      faces = buildD20(s.root, look);
      const edgeColor = look?.edge ?? 0xd9445f;
      const core = s.root.getObjectByName('core') as THREE.Mesh;
      const sparks = makeSparks(s.scene);
      const flash = new THREE.PointLight(0xffd54a, 0, 8);
      flash.position.set(1.8, 2.2, 1.2);
      s.scene.add(flash);
      // a glint: a small bright light near the viewer, so highlights slide over the faces and round edges as it turns
      const glint = new THREE.PointLight(0xffffff, 22, 14);
      glint.position.set(-2.4, 2.8, 4.2);
      s.scene.add(glint);
      // a soft contact shadow under the die: loose and faint while it tumbles, tight and dark once it sits
      const sh = document.createElement('canvas');
      sh.width = 128;
      sh.height = 32;
      const shx = sh.getContext('2d')!;
      const sg = shx.createRadialGradient?.(64, 16, 0, 64, 16, 64);
      if (sg) {
        sg.addColorStop(0, 'rgba(0,0,0,0.75)');
        sg.addColorStop(0.45, 'rgba(0,0,0,0.35)');
        sg.addColorStop(1, 'rgba(0,0,0,0)');
        shx.setTransform(1, 0, 0, 0.25, 0, 12); // squash the circle into an ellipse
        shx.fillStyle = sg;
        shx.fillRect(0, -48, 128, 128);
      }
      const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sh), transparent: true, depthWrite: false, toneMapped: false }));
      shadow.position.set(0, -1.45, -0.8);
      shadow.renderOrder = -1;
      s.scene.add(shadow);
      // the clack: each time it rocks down flat it squashes a touch and a ring of light runs out from it
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 72), new THREE.MeshBasicMaterial({ color: edgeColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      ring.position.z = 0.3;
      s.scene.add(ring);
      let clack = 0, clackAmp = 0;
      kick = (amp) => {
        clack = 1;
        clackAmp = Math.max(0.25, Math.min(1, amp));
      };
      // a motion trail: fading copies of the outline where the die was a few frames ago, while it spins hard
      const outline = s.root.getObjectByName('edges') as THREE.LineSegments;
      const ghosts = [3, 6, 9].map((back) => {
        const g = new THREE.LineSegments(outline.geometry, new THREE.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
        g.renderOrder = 2;
        s.scene.add(g);
        return { g, back };
      });
      const past: THREE.Quaternion[] = [];
      const v = new THREE.Vector3(), p = new THREE.Vector3();
      const burst = (n: number, color: number, speed: number) => {
        for (let i = 0; i < n; i++) {
          p.randomDirection();
          v.copy(p).multiplyScalar(speed * (0.6 + Math.random() * 0.8));
          sparks.emit(p.multiplyScalar(1.1), v, color, 0.7 + Math.random() * 0.6);
        }
      };
      landed = (n) => {
        kick(1);
        shown = faces.find((f) => f.num === n) ?? null;
        glow = 1;
        if (n === 20) {
          crit = 1;
          critKind = 'twenty';
          burst(90, 0xffd54a, 3.2);
          burst(30, 0xffffff, 2.2);
        } else if (n === 1) {
          crit = 1;
          critKind = 'one';
          burst(40, 0xff3b2f, 1.4);
        } else burst(26, edgeColor, 1.8);
      };
      let tumble = 0;
      const tumbleAxis = new THREE.Vector3();
      let spinAcc = 0;
      return {
        onGrab() {
          phase = 'idle';
          rock.set(0, 0, 0);
          glow = 0;
          lastOff = 0;
          s.damping = DAMPING;
          s.idleSpin = 0;
        },
        onRelease(speed) {
          counted = speed > ROLL_MIN_SPEED;
          // a real throw doesn't roll in a straight line: add a tumble round a random axis that wanders as it slows
          if (counted) {
            // even a lazy flick rolls a good while: lift it to a minimum speed and let it slow down gently
            // (with some spread, so the same flick never rolls the same way twice)
            const lift = Math.max(1, MIN_ROLL / speed) * (0.85 + Math.random() * 0.3);
            s.vel.x *= lift;
            s.vel.y *= lift;
            s.damping = ROLL_DAMPING;
            tumbleAxis.randomDirection();
            tumble = speed * lift * (0.6 + Math.random() * 0.8);
          }
          phase = 'rolling';
          if (counted) onRolling();
        },
        tick(t, dt) {
          const sat = 1 - Math.min(1, s.spin / 6); // 1 = sitting still
          shadow.scale.setScalar(0.75 + 0.25 * sat + 0.06 * clack * clackAmp);
          (shadow.material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.55 * sat;
          // clack
          clack = Math.max(0, clack - dt / 0.4);
          const squash = Math.sin(clack * Math.PI) * clackAmp;
          if (crit === 0) s.root.scale.set(1 + 0.025 * squash, 1 - 0.045 * squash, 1 + 0.025 * squash);
          ring.scale.setScalar(1.25 + (1 - clack) * 0.9);
          (ring.material as THREE.MeshBasicMaterial).opacity = clack * clack * 0.55 * clackAmp;
          // trail
          past.unshift(s.root.quaternion.clone());
          if (past.length > 10) past.pop();
          const fast = Math.min(1, Math.max(0, (s.spin - 3) / 8));
          for (const { g, back } of ghosts) {
            g.quaternion.copy(past[Math.min(back, past.length - 1)]);
            g.position.copy(s.root.position);
            g.scale.copy(s.root.scale);
            (g.material as THREE.LineBasicMaterial).opacity = fast * 0.3 * (1 - back / 12);
            g.visible = fast > 0;
          }
          // the result: its number brightens and swells, the others dim, then all settle back
          glow = Math.max(0, glow - dt / 1.6);
          const lit = glow > 0.6 ? 1 : glow / 0.6;
          for (const f of faces) {
            const m = f.label.material as THREE.MeshBasicMaterial;
            const me = f === shown;
            f.label.scale.setScalar(me ? 1 + 0.28 * lit : 1);
            m.color.setScalar(me ? 1 + 0.9 * lit : 1);
            m.opacity = me ? 1 : 1 - 0.65 * lit;
          }
          // the heart inside turns the other way and breathes; it flares while the die is spinning hard
          core.rotation.x -= dt * 0.7;
          core.rotation.y -= dt * 1.1;
          const hard = Math.min(1, s.spin / 8);
          (core.material as THREE.MeshBasicMaterial).opacity = 0.4 + 0.15 * Math.sin(t * 2.4) + hard * 0.4;
          // throw sparks off the corners while it tumbles
          spinAcc += dt * Math.max(0, s.spin - 2.5) * 5;
          while (spinAcc > 1) {
            spinAcc -= 1;
            p.randomDirection().multiplyScalar(1.3);
            v.copy(p).multiplyScalar(0.6).add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3, 0));
            sparks.emit(p, v, edgeColor, 0.5 + Math.random() * 0.4);
          }
          sparks.step(dt);
          // crits: a natural 20 swells and blazes gold, a natural 1 shudders and dims
          if (crit > 0) {
            crit = Math.max(0, crit - dt / 1.4);
            if (critKind === 'twenty') {
              const k = Math.sin((1 - crit) * Math.PI);
              s.root.scale.setScalar(1 + k * 0.14);
              flash.intensity = k * 16;
              if (Math.random() < dt * 30) {
                p.randomDirection().multiplyScalar(1.4);
                sparks.emit(p, v.set(0, 0.8, 0), 0xffd54a, 0.8);
              }
            } else {
              s.root.position.x = Math.sin(crit * 70) * 0.07 * crit;
              flash.color.set(0xff2a1f);
              flash.intensity = crit * 10;
            }
            if (crit === 0) {
              s.root.scale.setScalar(1);
              s.root.position.x = 0;
              flash.intensity = 0;
              flash.color.set(0xffd54a);
            }
          }
          if (phase === 'rolling' && tumble > 0) {
            const k = dt * 60;
            tumbleAxis.x += (Math.random() - 0.5) * 0.15 * k;
            tumbleAxis.y += (Math.random() - 0.5) * 0.15 * k;
            tumbleAxis.normalize();
            s.root.rotateOnWorldAxis(tumbleAxis, tumble * k);
            tumble *= Math.pow(s.damping, k);
          }
          const w = Math.hypot(s.vel.x, s.vel.y) + tumble; // radians per 1/60 s
          if (phase === 'rolling' && counted && w < HANDOFF_SPEED) {
            // the last tip-over: it rocks toward whichever face is nearest *right now* (that can still change while it
            // moves), and the number is read only once it has stopped. Fair: every counted roll tumbles a good while
            // round a random, wandering axis, so where it comes to rest can't be aimed.
            const k = dt * 60;
            // friction: a steady loss of speed, so it stops for real
            tumble = Math.max(0, tumble - FRICTION * k);
            const v = Math.hypot(s.vel.x, s.vel.y);
            const keep = v > 0 ? Math.max(0, v - FRICTION * k) / v : 0;
            s.vel.x *= keep;
            s.vel.y *= keep;
            // gravity: a spring toward whichever face is nearest *now*, stronger as it slows; nothing is picked
            const near = frontFace(s.root.quaternion, faces);
            const goal = snapTarget(s.root.quaternion, near);
            const dq = goal.clone().multiply(s.root.quaternion.clone().invert());
            if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
            const off = 2 * Math.acos(Math.min(1, dq.w));
            // rocking down through flat makes a little clack, softer each time
            if (lastOff > 0.035 && off <= 0.035 && rock.length() > 0.004) kick(rock.length() / 0.03);
            lastOff = off;
            if (off > 1e-6) rock.addScaledVector(axis.set(dq.x, dq.y, dq.z).normalize(), off * SPRING * (1 - w / HANDOFF_SPEED) * k);
            rock.multiplyScalar(Math.pow(ROCK_DAMP, k));
            const r = rock.length();
            if (r > 1e-7) s.root.quaternion.premultiply(spin.setFromAxisAngle(axis.copy(rock).divideScalar(r), r * k));
            if (w + r < STILL && off < FLAT) {
              // it has stopped on this face: the last sub-degree is invisible
              s.root.quaternion.copy(goal);
              tumble = 0;
              rock.set(0, 0, 0);
              s.vel.x = s.vel.y = 0;
              s.damping = DAMPING;
              face = near;
              phase = 'rested';
              landed(face.num);
              onResult(face.num);
            }
          } else if (phase === 'rolling' && !counted && w < SETTLE_SPEED) {
            // a gentle turn (not a roll) just eases onto the nearest face
            face = frontFace(s.root.quaternion, faces);
            from = s.root.quaternion.clone();
            target = snapTarget(from, face);
            settleFor = SETTLE_SECONDS;
            tumble = 0;
            s.vel.x = s.vel.y = 0;
            s.damping = DAMPING;
            settleT = 0;
            phase = 'settling';
          }
          if (phase === 'settling') {
            settleT = Math.min(1, settleT + dt / settleFor);
            const e = 1 - Math.pow(1 - settleT, 3); // ease-out
            s.root.quaternion.slerpQuaternions(from, target, e);
            if (settleT >= 1) {
              phase = 'rested';
              if (counted && face) {
                landed(face.num);
                onResult(face.num);
              }
            }
          }
        },
      };
  };
  const stage = createStage(el, build(look), { idleSpin: 0.2, damping: DAMPING, z: 6, dragEl, rim: look?.edge });

  return {
    stage,
    roll() {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.28 + Math.random() * 0.12;
      stage.vel.x = Math.cos(angle) * speed;
      stage.vel.y = Math.sin(angle) * speed;
      stage.idleSpin = 0;
      rock.set(0, 0, 0);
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
