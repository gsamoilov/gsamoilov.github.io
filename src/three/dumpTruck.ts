// The calculator's Easter egg: a green container truck reverses in, opens its back doors, tips, and 😂 pour out of it.
// The spheres in dumpPhysics are what you see; each is drawn as Apple's own 😂 (a picture, so it's the same on every device).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BED, DumpWorld, PIVOT_Y, R, type Plane } from './dumpPhysics';

// seconds: parked, doors open, tipping, creeping forward to clear the pile, driving off, fading out, over
const PARK = 2.3, DOORS = 2.5, TIP = 3, CREEP = 5, GO = 10.4, FADE = 14, END = 14.8;
const START = 19; // how far off it starts, metres
const MAX_TILT = 0.74;
const { L, H, W, T } = BED;

const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
/** Distance from the stopping place while it reverses in: a steady run, then braking to a halt. */
const reverseX = (t: number) => {
  const brake = 0.9, v = START / (PARK - brake / 2), left = PARK - t;
  return left <= 0 ? 0 : left < brake ? (v * left * left) / (2 * brake) : v * (left - brake / 2);
};

type Part = [geo: THREE.BufferGeometry, color: number];
const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
/** Many little shapes as one mesh, each keeping its own colour. */
function weld(parts: Part[], rough = 0.65) {
  const geos = parts.map(([g, color]) => {
    const geo = g.index ? g.toNonIndexed() : g;
    geo.deleteAttribute('uv');
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    return geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  });
  const m = new THREE.Mesh(mergeGeometries(geos)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0.05 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

const GREEN = 0x1d7a3c, RIB = 0x166331, RIM = 0x23894a, INNER = 0x4f7a3f, CAB = 0x14613a, CAB_DARK = 0x0d4428, STEEL = 0x34302d, RUST = 0x5b4636, TYRE = 0x17171a;

function buildBed() {
  const parts: Part[] = [[box(L + T, T, 2 * W + 2 * T, L / 2, -T / 2, 0), RIB], [box(T, H, 2 * W, L + T / 2, H / 2, 0), GREEN]];
  for (const s of [1, -1]) {
    const z = s * (W + T / 2);
    parts.push([box(L + T, H, T, L / 2, H / 2, z), GREEN], [box(L - 0.2, H - 0.2, 0.012, L / 2, H / 2, s * (W - 0.004)), INNER]);
    // upright ribs, the rail they stand on and the rim
    for (let i = 0; i <= 7; i++) parts.push([box(0.11, H - 0.1, 0.11, 0.06 + (i * (L - 0.05)) / 7, H / 2, s * (W + T + 0.05)), RIB]);
    parts.push([box(L + 0.12, 0.16, 0.16, L / 2, 0.02, s * (W + T + 0.05)), RIB], [box(L + 0.16, 0.13, 0.19, L / 2, H, s * (W + T / 2 + 0.03)), RIM]);
  }
  parts.push([box(0.14, 0.13, 2 * W + 0.3, L + 0.05, H, 0), RIM]);
  for (const z of [-0.75, 0.75]) parts.push([box(L, 0.2, 0.16, L / 2, -0.17, z), STEEL]); // runners
  const bed = new THREE.Group();
  bed.add(weld(parts));
  // the rolled-up cover along the near rim, loosely tied, its end hanging over the back
  const pts = Array.from({ length: 15 }, (_, i) => new THREE.Vector3(-0.12 + (i * (L + 0.4)) / 14, H + 0.17 + Math.sin(i * 2.1) * 0.025, W + 0.12 + Math.cos(i * 1.7) * 0.03));
  const roll = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.13, 9);
  const cover: Part[] = [[roll, 0xe9ebea], [new THREE.CircleGeometry(0.13, 9).rotateY(-Math.PI / 2).translate(-0.12, H + 0.17, W + 0.15), 0xbfc4c3], [new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6).rotateZ(-1.1).translate(L + 0.45, H + 0.3, W + 0.12), 0x8d9391]];
  for (let i = 0; i < 5; i++) cover.push([new THREE.TorusGeometry(0.145, 0.014, 5, 12).rotateY(Math.PI / 2).translate(0.5 + i * 1.32, H + 0.17, W + 0.12), 0x8b9492]);
  bed.add(weld(cover, 0.9));
  return bed;
}

/** One back door, hinged at the edge of the container; s: 1 near side, -1 far side. */
function buildDoor(s: number) {
  const z = (-s * (W + T)) / 2;
  const door = weld([
    [box(0.07, H - 0.06, W + T - 0.02, -0.04, H / 2, z), GREEN],
    ...[0.25, H / 2, H - 0.25].map((y): Part => [box(0.07, 0.12, W - 0.06, -0.1, y, z), RIB]),
    [box(0.05, H - 0.2, 0.05, -0.12, H / 2, -s * (W - 0.12)), 0xb9bdba],
  ]);
  door.position.z = s * (W + T);
  return door;
}

function wheel(r: number, width: number) {
  const cyl = (rad: number, w: number, z = 0) => new THREE.CylinderGeometry(rad, rad, w, 22).rotateX(Math.PI / 2).translate(0, 0, z);
  const parts: Part[] = [[cyl(r, width), TYRE], [cyl(r * 0.6, width + 0.02), 0x77756f], [cyl(r * 0.46, width + 0.03), 0x2a2927], [cyl(r * 0.2, width + 0.1), 0x8b8881]];
  for (let i = 0; i < 8; i++) parts.push([box(0.05, 0.05, width + 0.06, Math.cos((i * Math.PI) / 4) * r * 0.33, Math.sin((i * Math.PI) / 4) * r * 0.33, 0), 0xa09d95]);
  return weld(parts, 0.85);
}

function buildTruck() {
  const truck = new THREE.Group();
  const parts: Part[] = [];
  for (const z of [-0.42, 0.42]) parts.push([box(8.6, 0.26, 0.12, 4.3, 0.84, z), STEEL]);
  for (let x = 0.3; x < 6.4; x += 0.85) parts.push([box(0.12, 0.16, 0.9, x, 0.84, 0), RUST]);
  parts.push([box(0.14, 0.3, 2.3, -0.02, 0.72, 0), STEEL]);
  for (const z of [-0.95, 0.95]) parts.push([box(0.06, 0.15, 0.4, -0.11, 0.72, z), 0xc8281e], [box(0.05, 0.1, 0.14, -0.12, 0.72, z * 0.68), 0xf0a030]);
  for (const s of [1, -1]) {
    parts.push([box(2.9, 0.05, 0.5, 2, 1.06, s * 0.95), STEEL]); // mudguard
    parts.push([box(1.3, 0.5, 0.5, 4.9, 0.66, s * 0.92), s > 0 ? 0x8d9296 : STEEL], [box(2, 0.08, 0.06, 4.6, 0.36, s * 1.15), 0x9a9d9c]); // tank, side guard
  }
  // cab: lower body, upper body leaning back, roof deflector, windows, bumper, mirrors
  parts.push([box(2, 0.95, 2.36, 7.95, 1.42, 0), CAB], [box(1.86, 1.2, 2.3, 7.86, 2.45, 0), CAB], [box(2.06, 0.1, 2.4, 7.93, 1.9, 0), CAB_DARK]);
  parts.push([box(1.5, 0.12, 2.2, 7.75, 3.1, 0), CAB_DARK], [box(0.9, 0.42, 2, 7.9, 3.32, 0), CAB]);
  parts.push([box(0.24, 0.55, 2.4, 8.95, 0.72, 0), CAB_DARK], [box(0.04, 0.85, 2.05, 8.8, 2.52, 0), 0x18262b]);
  parts.push([box(0.04, 0.55, 1.5, 6.92, 2.6, 0), 0x18262b]); // back window
  for (const s of [1, -1]) {
    parts.push([box(0.95, 0.72, 0.04, 8.15, 2.53, s * 1.15), 0x20343b], [box(0.05, 1.75, 0.02, 7.55, 1.95, s * 1.18), CAB_DARK], [box(0.2, 0.05, 0.05, 7.8, 1.98, s * 1.2), 0x2a2a2a]);
    parts.push([box(0.09, 0.62, 0.3, 8.85, 2.5, s * 1.42), 0x141414], [box(0.05, 0.05, 0.3, 8.8, 2.75, s * 1.25), 0x141414], [box(0.05, 0.16, 0.35, 9.07, 0.75, s * 0.9), 0xf4f1dc]);
  }
  parts.push([new THREE.CylinderGeometry(0.08, 0.08, 2.1, 10).translate(6.75, 2.1, -0.95), 0x9ea3a5]); // exhaust
  truck.add(weld(parts, 0.5));
  const wheels: THREE.Mesh[] = [];
  for (const x of [1.35, 2.65, 7.75]) for (const s of [1, -1]) {
    const w = wheel(0.52, x > 5 ? 0.34 : 0.58);
    w.position.set(x, 0.52, s * (x > 5 ? 1 : 0.92));
    wheels.push(w);
    truck.add(w);
  }
  // the rams that push the container up: an outer tube and a shiny rod, aimed every frame
  const tube = new THREE.MeshStandardMaterial({ color: 0x25211f, roughness: 0.6 }), rod = new THREE.MeshStandardMaterial({ color: 0xc9cdd0, roughness: 0.25, metalness: 0.6 });
  const rams = [-0.6, 0.6].map((z) => {
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1, 12).translate(0, 0.5, 0), tube);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 12).translate(0, 0.5, 0), rod);
    a.castShadow = b.castShadow = true;
    truck.add(a, b);
    return { a, b, z };
  });
  const bed = buildBed();
  bed.position.y = PIVOT_Y;
  const doors = [1, -1].map((s) => ({ s, m: buildDoor(s) }));
  bed.add(...doors.map((d) => d.m));
  truck.add(bed);
  const UP = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), dir = new THREE.Vector3();
  return {
    truck,
    pose(x: number, tilt: number, doorsOpen: number, bounce: number) {
      truck.position.set(x, bounce, 0);
      for (const w of wheels) (w.rotation.z = -x / 0.52), (w.position.y = 0.52 - bounce);
      bed.rotation.z = tilt;
      for (const d of doors) d.m.rotation.y = d.s * doorsOpen * 4.68; // right round, flat against the outside
      for (const { a, b, z } of rams) {
        from.set(1.7, 0.85, z);
        dir.set(4.1 * Math.cos(tilt) + 0.2 * Math.sin(tilt), PIVOT_Y + 4.1 * Math.sin(tilt) - 0.2 * Math.cos(tilt), z).sub(from);
        const len = dir.length();
        a.position.copy(from), b.position.copy(from);
        a.quaternion.setFromUnitVectors(UP, dir.normalize()), b.quaternion.copy(a.quaternion);
        (a.scale.y = Math.min(len, 2.1)), (b.scale.y = len);
      }
    },
  };
}

export async function mountDumpTruck(canvas: HTMLCanvasElement, onDone: () => void): Promise<() => void> {
  const joy = await new THREE.TextureLoader().loadAsync('/images/study/joy.png');
  const wide = innerWidth, high = innerHeight, aspect = wide / high;
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setSize(wide, high, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();

  // seen from behind and to the side, low down, like someone filming it on their phone
  const camera = new THREE.PerspectiveCamera(30, aspect, 0.5, 90);
  const az = 0.78, dist = 17.5 * Math.max(1, 1.25 / aspect);
  const back = new THREE.Vector3(-Math.sin(az), 0, Math.cos(az)); // from the truck towards the camera, along the ground
  const target = new THREE.Vector3(0.4, 0, 0);
  camera.position.copy(target).addScaledVector(back, dist).setY(3.1);
  // aim so the ground a little in front of the pile sits on the bottom edge of the screen
  const FRONT = 4.6;
  camera.rotation.order = 'YXZ'; // before lookAt: changing it afterwards tips the view, and the pile runs off the bottom
  camera.lookAt(target);
  camera.rotation.x = Math.atan2(-camera.position.y, dist - FRONT) + THREE.MathUtils.degToRad(15);
  camera.updateMatrixWorld();

  scene.add(new THREE.HemisphereLight(0xffffff, 0x8f8a80, 2.1));
  const sun = new THREE.DirectionalLight(0xfff4e2, 2.6);
  sun.position.copy(target).addScaledVector(back, 7).add(new THREE.Vector3(-7, 14, 0));
  sun.target.position.copy(target);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 45 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.22 }));
  ground.receiveShadow = true;
  ground.renderOrder = -1; // under the faces' soft edges, or they'd show a pale outline
  scene.add(ground);

  const rig = buildTruck();
  scene.add(rig.truck);

  // enough to cover the ground from one side of the screen to the other, most of it slipped in while the truck is tipping
  const across = 2 * Math.tan(THREE.MathUtils.degToRad(15)) * aspect * dist;
  const world = new DumpWorld(730, Math.random, 870);
  // the screen's edges are walls, so nothing rolls out of sight: left, right, and the glass at the front
  const edge = Math.atan(Math.tan(THREE.MathUtils.degToRad(15)) * aspect);
  const flat = new THREE.Vector3().copy(back).negate(), side = new THREE.Vector3(-flat.z, 0, flat.x); // into the screen, to its right
  const planes: Plane[] = [1, -1].map((s) => {
    const n = side.clone().multiplyScalar(s * Math.cos(edge)).addScaledVector(flat, Math.sin(edge));
    return { n: [n.x, 0, n.z], d: n.x * camera.position.x + n.z * camera.position.z };
  });
  planes.push({ n: [flat.x, 0, flat.z], d: flat.dot(target) - FRONT });

  joy.colorSpace = THREE.SRGBColorSpace;
  joy.anisotropy = 4;
  // drawn far to near (see draw), so their soft edges blend over whatever is behind them
  const faces = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.16 * R, 2.16 * R), new THREE.MeshBasicMaterial({ map: joy, transparent: true, alphaTest: 0.03 }), world.max);
  // shadows come from round balls you never see, not from the flat pictures
  const balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(R, 1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), world.max);
  balls.castShadow = true;
  faces.frustumCulled = balls.frustumCulled = false;
  scene.add(faces, balls);
  const lean = Float32Array.from({ length: world.max }, () => (Math.random() - 0.5) * 0.7), roll = lean.slice();
  const depth = new Float32Array(world.max), order: number[] = [];
  const eye = new THREE.Vector3();
  camera.getWorldDirection(eye);
  const q = new THREE.Quaternion(), turn = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), m = new THREE.Matrix4(), pos = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);

  let t = 0;
  const DT = 1 / 60;
  let rideX = START;
  function tick() {
    t += DT;
    // reversing in
    if (t < PARK) {
      const a = reverseX(t - DT), b = reverseX(t), c = reverseX(t + DT);
      rideX = b;
      world.riding = (c - a) / (2 * DT);
      world.rideA = (c - 2 * b + a) / (DT * DT);
    } else {
      if (!world.planes.length) world.planes = planes;
      rideX = world.riding = world.rideA = 0;
      world.truckV = t < CREEP ? 0 : t < GO ? 0.75 * smooth((t - CREEP) / 0.6) : 0.75 + (t - GO) * 5.5;
      if (t > DOORS + 0.12) world.gate = false;
      const aim = MAX_TILT * (t < GO ? smooth((t - TIP) / 2.6) : 1 - smooth((t - GO) / 2));
      world.tiltV = (aim - world.tilt) / DT;
    }
    if (world.tilt > 0.4 && t < GO - 0.5) world.pour();
    if (t > TIP + 1 && t < FADE - 1) world.spread(side.x, side.z, side.dot(target), across / 2, DT);
    world.step();
    for (let i = 0; i < world.n; i++) {
      const spin = world.w[i * 3] * eye.x + world.w[i * 3 + 1] * eye.y + world.w[i * 3 + 2] * eye.z;
      roll[i] -= spin * DT;
      // once one lies still it eases upright, give or take, so a settled pile is a pile of faces
      const off = Math.atan2(Math.sin(roll[i] - lean[i]), Math.cos(roll[i] - lean[i]));
      roll[i] -= off * DT * 3 * Math.max(0, 1 - Math.abs(spin) / 2);
    }
  }
  function draw() {
    const parked = t >= PARK;
    const shake = (parked ? Math.max(0, 1 - (t - PARK) * 2.5) : 0.4) * 0.018 * Math.sin(t * 34);
    rig.pose(rideX + world.truckX, world.tilt, smooth((t - DOORS) / 0.55), shake);
    canvas.style.opacity = String(Math.min(1, (END - t) / (END - FADE)));
    for (let i = order.length; i < world.n; i++) order.push(i);
    faces.count = balls.count = world.n;
    for (let i = 0; i < world.n; i++) depth[i] = (world.p[i * 3] + rideX) * eye.x + world.p[i * 3 + 1] * eye.y + world.p[i * 3 + 2] * eye.z;
    order.sort((a, b) => depth[b] - depth[a]);
    for (let k = 0; k < world.n; k++) {
      const i = order[k];
      pos.set(world.p[i * 3] + rideX, world.p[i * 3 + 1], world.p[i * 3 + 2]);
      turn.setFromAxisAngle(Z, roll[i]);
      q.copy(camera.quaternion).multiply(turn);
      faces.setMatrixAt(k, m.compose(pos, q, ONE));
      balls.setMatrixAt(k, m.makeTranslation(pos));
    }
    faces.instanceMatrix.needsUpdate = balls.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
  }

  let raf = 0, last = 0, owed = 0;
  const dispose = () => {
    cancelAnimationFrame(raf);
    scene.traverse((o) => {
      const x = o as THREE.Mesh;
      x.geometry?.dispose();
      (x.material as THREE.Material | undefined)?.dispose();
    });
    joy.dispose();
    renderer.dispose();
  };
  const frame = (now: number) => {
    // a slow device plays it in slow motion rather than skipping
    owed = last ? Math.min(2 * DT, owed + (now - last) / 1000) : DT;
    last = now;
    for (; owed >= DT * 0.999; owed -= DT) tick();
    draw();
    if (t >= END) return onDone();
    raf = requestAnimationFrame(frame);
  };
  world.settle(24); // the rest of the settling happens while it's still out of sight
  raf = requestAnimationFrame(frame);
  return dispose;
}
