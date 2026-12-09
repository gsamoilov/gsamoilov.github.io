/**
 * A small three.js stage: transparent canvas, dark-red lighting, drag-to-spin with inertia.
 * Pauses when off-screen or when the tab is hidden; honours prefers-reduced-motion.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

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
  /** how fast it's turning right now, in radians per second (dragging included) */
  spin: number;
  /** swap the model without a new WebGL context (theme changes) */
  rebuild(build: (s: Stage) => StageHooks, opts?: { rim?: number; z?: number; ascii?: boolean }): void;
  dispose(): void;
}

// ---------- ASCII mode: the scene is drawn to a texture, then each cell of the screen becomes a character ----------
const RAMP = " .,:;-=+*cox%#&@";

function glyphAtlas(): THREE.CanvasTexture {
  const cw = 24, ch = 40;
  const c = document.createElement('canvas');
  c.width = cw * RAMP.length;
  c.height = ch;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.font = `700 ${ch * 0.78}px ui-monospace, Menlo, Consolas, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  [...RAMP].forEach((k, i) => g.fillText(k, i * cw + cw / 2, ch / 2 + 1));
  const tex = new THREE.CanvasTexture(c);
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

function asciiPass(color: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthTest: false,
    uniforms: {
      tScene: { value: null },
      tGlyphs: { value: glyphAtlas() },
      res: { value: new THREE.Vector2(1, 1) },
      cell: { value: new THREE.Vector2(8, 13) },
      n: { value: RAMP.length },
      color: { value: new THREE.Color(color) },
      time: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tScene; uniform sampler2D tGlyphs;
      uniform vec2 res; uniform vec2 cell; uniform float n; uniform vec3 color; uniform float time;
      void main() {
        vec2 c = floor(gl_FragCoord.xy / cell);
        // average a few samples across the cell
        vec4 s = vec4(0.0);
        for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++)
          s += texture2D(tScene, (c * cell + cell * vec2(0.25 + 0.5 * float(i), 0.25 + 0.5 * float(j))) / res);
        s *= 0.25;
        if (s.a < 0.04) discard;
        vec3 rgb = s.rgb / max(s.a, 0.001);
        float l = pow(clamp(max(rgb.r, max(rgb.g, rgb.b)) * 1.3, 0.0, 1.0), 0.75);
        // a faint flicker, cell by cell, like an old terminal
        float fl = fract(sin(dot(c, vec2(12.9898, 78.233)) + floor(time * 8.0)) * 43758.5453);
        l = clamp(l + (fl - 0.5) * 0.06, 0.0, 1.0);
        float idx = floor(l * (n - 1.0) + 0.5);
        if (idx < 0.5) discard;
        vec2 f = fract(gl_FragCoord.xy / cell);
        float g = texture2D(tGlyphs, vec2((idx + f.x) / n, f.y)).a;
        float a = clamp(g * 1.4, 0.0, 1.0) * clamp(s.a * 1.6, 0.0, 1.0);
        vec3 col = color * (0.75 + 0.45 * l) + vec3(0.3) * l * l;
        gl_FragColor = vec4(col * a, a);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const target = new THREE.WebGLRenderTarget(1, 1);
  return {
    render(renderer: THREE.WebGLRenderer, src: THREE.Scene, camera: THREE.Camera, t: number) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      const pr = renderer.getPixelRatio();
      mat.uniforms.res.value.copy(size);
      mat.uniforms.cell.value.set(Math.round(7 * pr), Math.round(12 * pr));
      mat.uniforms.time.value = t;
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(src, camera);
      renderer.setRenderTarget(null);
      mat.uniforms.tScene.value = target.texture;
      renderer.render(scene, cam);
    },
    setColor(c: number) {
      mat.uniforms.color.value.set(c);
    },
    dispose() {
      target.dispose();
      mat.uniforms.tGlyphs.value.dispose();
      mat.dispose();
      quad.geometry.dispose();
    },
  };
}

export function createStage(
  el: HTMLElement,
  build: (s: Stage) => StageHooks,
  opts: { idleSpin?: number; damping?: number; fov?: number; z?: number; /** bigger area that starts a drag (defaults to el) */ dragEl?: HTMLElement; /** rim light colour */ rim?: number; /** draw it as ASCII characters (in the rim colour) */ ascii?: boolean; /** seconds after the last touch before easing back upright */ realignAfter?: number } = {},
): Stage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  // phones have 3× screens; 1.5× is sharp enough for a glowing gem and draws far fewer pixels
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(hover: none)').matches ? 1.5 : 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
  el.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // something for glossy surfaces to reflect: a soft studio room, blurred (made once, a few ms)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.environment = env;
  scene.environmentIntensity = 0.45;
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 35, 1, 0.1, 50);
  camera.position.set(0, 0, opts.z ?? 6);
  scene.add(new THREE.HemisphereLight(0xffe0e0, 0x1a0508, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(3, 4, 5);
  scene.add(key);
  const rim = new THREE.PointLight(opts.rim ?? EMBER, 30, 12);
  rim.position.set(-3, -1, -2);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);
  let ascii: ReturnType<typeof asciiPass> | null = null;
  const setAscii = (on: boolean, color: number) => {
    if (on && !ascii) ascii = asciiPass(color);
    if (!on && ascii) (ascii.dispose(), (ascii = null));
    ascii?.setColor(color);
  };
  setAscii(!!opts.ascii, opts.rim ?? EMBER);

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage: Stage = {
    scene, camera, root,
    vel: { x: 0, y: 0 },
    dragging: false,
    idleSpin: reducedMotion ? 0 : opts.idleSpin ?? 0.35,
    damping: opts.damping ?? 0.94,
    reducedMotion,
    spin: 0,
    rebuild: () => {},
    dispose: () => {},
  };
  const base = new Set(scene.children);
  let hooks = build(stage);
  const disposeTree = (o: THREE.Object3D) =>
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      m.geometry?.dispose?.();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      mats.forEach((mat) => {
        (mat as THREE.MeshBasicMaterial).map?.dispose();
        mat.dispose();
      });
    });
  stage.rebuild = (next, o = {}) => {
    for (const c of [...root.children]) {
      root.remove(c);
      disposeTree(c);
    }
    for (const c of [...scene.children]) {
      if (base.has(c)) continue;
      scene.remove(c);
      disposeTree(c);
    }
    if (o.rim !== undefined) rim.color.set(o.rim);
    if (o.z !== undefined) camera.position.z = o.z;
    setAscii(!!o.ascii, o.rim ?? rim.color.getHex());
    hooks = next(stage);
  };

  const q = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const rotate = (dx: number, dy: number) => {
    q.setFromEuler(euler.set(dy, dx, 0, 'XYZ'));
    root.quaternion.premultiply(q);
  };

  // Dragging: start on the drag area, then follow the pointer anywhere on the page until release.
  // Flick speed is averaged over the last ~100 ms, so a quick flick still counts when the final
  // pointer event before release is tiny.
  const dragEl = opts.dragEl ?? el;
  let last: [number, number] | null = null;
  let downAt = 0;
  let moved = 0;
  let samples: { t: number; dx: number; dy: number }[] = [];
  let lastTouch = -Infinity;
  const onMove = (e: PointerEvent) => {
    if (!stage.dragging || !last) return;
    const dx = (e.clientX - last[0]) * 0.012;
    const dy = (e.clientY - last[1]) * 0.012;
    moved += Math.abs(e.clientX - last[0]) + Math.abs(e.clientY - last[1]);
    last = [e.clientX, e.clientY];
    rotate(dx, dy);
    const now = performance.now();
    samples.push({ t: now, dx, dy });
    samples = samples.filter((x) => now - x.t < 100);
  };
  const onUp = () => {
    if (!stage.dragging) return;
    stage.dragging = false;
    lastTouch = performance.now();
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    const now = performance.now();
    const recent = samples.filter((x) => now - x.t < 100);
    if (recent.length) {
      // radians per frame (~16.7 ms) over the recent window
      const span = Math.max(16.7, now - recent[0].t);
      stage.vel.x = (recent.reduce((n, x) => n + x.dx, 0) / span) * 16.7;
      stage.vel.y = (recent.reduce((n, x) => n + x.dy, 0) / span) * 16.7;
    } else stage.vel.x = stage.vel.y = 0;
    if (moved < 6 && now - downAt < 400) {
      stage.vel.x = stage.vel.y = 0;
      hooks.onTap?.();
    } else hooks.onRelease?.(Math.hypot(stage.vel.x, stage.vel.y));
  };
  const onDown = (e: PointerEvent) => {
    if (e.button > 0) return;
    // let taps on buttons/links inside the drag area behave normally
    if ((e.target as HTMLElement).closest('a, button, input')) return;
    stage.dragging = true;
    last = [e.clientX, e.clientY];
    downAt = performance.now();
    moved = 0;
    samples = [];
    stage.vel.x = stage.vel.y = 0;
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    hooks.onGrab?.();
  };
  dragEl.addEventListener('pointerdown', onDown);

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
  const pinned = !!el.closest('.hero-pin');

  const upright = new THREE.Quaternion();
  const prevQ = new THREE.Quaternion();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!visible || document.hidden) return;
    // on the home page the hero stays pinned (so it still "intersects") after it has faded out under the page
    if (pinned && scrollY > innerHeight * 0.45) return;
    const t = clock.elapsedTime;
    if (!stage.dragging) {
      // vel is in radians per 1/60 s, so a flick spins and slows down the same on 30 Hz and 240 Hz screens
      const k = dt * 60;
      rotate(stage.vel.x * k, stage.vel.y * k);
      const damp = Math.pow(stage.damping, k);
      stage.vel.x *= damp;
      stage.vel.y *= damp;
      if (Math.hypot(stage.vel.x, stage.vel.y) < 0.0005) stage.vel.x = stage.vel.y = 0;
      if (stage.vel.x === 0 && stage.vel.y === 0 && stage.idleSpin) root.rotateY(dt * stage.idleSpin);
      // ease back upright (keeping the direction it faces) once it's been left alone for a bit
      if (opts.realignAfter && stage.vel.x === 0 && stage.vel.y === 0 && performance.now() - lastTouch > opts.realignAfter * 1000) {
        const e = new THREE.Euler().setFromQuaternion(root.quaternion, 'YXZ');
        upright.setFromEuler(new THREE.Euler(0, e.y, 0, 'YXZ'));
        root.quaternion.slerp(upright, Math.min(1, dt * 2.2));
      }
    }
    const turned = prevQ.angleTo(root.quaternion);
    prevQ.copy(root.quaternion);
    stage.spin = stage.spin * 0.8 + (turned / Math.max(dt, 0.001)) * 0.2;
    hooks.tick?.(t, dt, stage);
    if (ascii) ascii.render(renderer, scene, camera, t);
    else renderer.render(scene, camera);
  });

  stage.dispose = () => {
    renderer.setAnimationLoop(null);
    ro.disconnect();
    io.disconnect();
    dragEl.removeEventListener('pointerdown', onDown);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    disposeTree(scene);
    ascii?.dispose();
    env.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
  return stage;
}
