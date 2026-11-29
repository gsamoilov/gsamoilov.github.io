/**
 * A small three.js stage: transparent canvas, dark-red lighting, drag-to-spin with inertia.
 * Pauses when off-screen or when the tab is hidden; honours prefers-reduced-motion.
 */
import * as THREE from 'three';

export const RED = 0xe2323f;
export const DEEP = 0x8e1124;
export const EMBER = 0xff5a4e;

export interface StageHooks {
  /** called every frame */
  tick?(t: number, dt: number, s: Stage): void;
  onGrab?(): void;
  /** speed = last drag velocity (radians/frame) */
  onRelease?(speed: number): void;
  /** a click/tap without dragging */
  onTap?(): void;
}

export interface Stage {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  root: THREE.Group;
  /** angular velocity applied each frame while not dragging */
  vel: { x: number; y: number };
  dragging: boolean;
  /** set false to stop the slow idle spin */
  idleSpin: number;
  damping: number;
  reducedMotion: boolean;
  dispose(): void;
}

export function createStage(el: HTMLElement, build: (s: Stage) => StageHooks, opts: { idleSpin?: number; damping?: number; fov?: number; z?: number } = {}): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 35, 1, 0.1, 50);
  camera.position.set(0, 0, opts.z ?? 6);
  scene.add(new THREE.HemisphereLight(0xffe0e0, 0x1a0508, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new THREE.PointLight(EMBER, 30, 12);
  rim.position.set(-3, -1, -2);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage: Stage = {
    scene, camera, root,
    vel: { x: 0, y: 0 },
    dragging: false,
    idleSpin: reducedMotion ? 0 : opts.idleSpin ?? 0.35,
    damping: opts.damping ?? 0.94,
    reducedMotion,
    dispose: () => {},
  };
  const hooks = build(stage);

  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const rotate = (dx: number, dy: number) => {
    q.setFromEuler(euler.set(dy, dx, 0, 'XYZ'));
    root.quaternion.premultiply(q);
  };

  let last: [number, number] | null = null;
  let downAt = 0;
  let moved = 0;
  const onDown = (e: PointerEvent) => {
    stage.dragging = true;
    last = [e.clientX, e.clientY];
    downAt = performance.now();
    moved = 0;
    stage.vel.x = stage.vel.y = 0;
    el.setPointerCapture(e.pointerId);
    hooks.onGrab?.();
  };
  const onMove = (e: PointerEvent) => {
    if (!stage.dragging || !last) return;
    const dx = (e.clientX - last[0]) * 0.012;
    const dy = (e.clientY - last[1]) * 0.012;
    moved += Math.abs(e.clientX - last[0]) + Math.abs(e.clientY - last[1]);
    last = [e.clientX, e.clientY];
    rotate(dx, dy);
    stage.vel.x = dx;
    stage.vel.y = dy;
  };
  const onUp = () => {
    if (!stage.dragging) return;
    stage.dragging = false;
    if (moved < 6 && performance.now() - downAt < 400) {
      stage.vel.x = stage.vel.y = 0;
      hooks.onTap?.();
    } else hooks.onRelease?.(Math.hypot(stage.vel.x, stage.vel.y));
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);

  const resize = () => {
    const w = el.clientWidth || 1, h = el.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(el);
  resize();

  // only render while visible
  let visible = true;
  const io = new IntersectionObserver(([e]) => (visible = e.isIntersecting));
  io.observe(el);

  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.hidden) return;
    const t = clock.elapsedTime;
    if (!stage.dragging) {
      rotate(stage.vel.x, stage.vel.y);
      stage.vel.x *= stage.damping;
      stage.vel.y *= stage.damping;
      if (Math.hypot(stage.vel.x, stage.vel.y) < 0.0005) stage.vel.x = stage.vel.y = 0;
      if (stage.vel.x === 0 && stage.vel.y === 0 && stage.idleSpin) root.rotateY(dt * stage.idleSpin);
    }
    hooks.tick?.(t, dt, stage);
    renderer.render(scene, camera);
  });

  stage.dispose = () => {
    renderer.setAnimationLoop(null);
    ro.disconnect();
    io.disconnect();
    el.removeEventListener('pointerdown', onDown);
    el.removeEventListener('pointermove', onMove);
    el.removeEventListener('pointerup', onUp);
    el.removeEventListener('pointercancel', onUp);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => {
        (mat as THREE.MeshBasicMaterial).map?.dispose();
        mat.dispose();
      });
    });
    renderer.dispose();
    renderer.domElement.remove();
  };
  return stage;
}
