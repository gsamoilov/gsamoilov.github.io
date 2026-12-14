/**
 * A small three.js stage: transparent canvas, dark-red lighting, drag-to-spin with inertia.
 * Pauses when off-screen or when the tab is hidden; honours prefers-reduced-motion.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { artPixel } from '../backdrops/kit';
import { themeById } from '../lib/theme';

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
  rebuild(build: (s: Stage) => StageHooks, opts?: { rim?: number; z?: number; fx?: Fx }): void;
  dispose(): void;
}

// ---------- filters: the scene is drawn to a texture, then a full-screen shader redraws it in a theme's style ----------
/** ascii (terminal), pixel (pixel-art themes), bits (1-bit retro), vhs, glitch (RGB split + tears), sepia (old
 *  photo), halftone (screentone), cel (cel shading + ink outline), ink (pale wobbly outline), water (ripples +
 *  caustics), haze (heat shimmer), frost (cold grade, glowing runes, snow on the upper edges) */
export type Fx = 'ascii' | 'pixel' | 'bits' | 'vhs' | 'glitch' | 'sepia' | 'halftone' | 'cel' | 'ink' | 'water' | 'haze' | 'frost';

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

// Each body sets `col` (display colour) and `a` (coverage) for this pixel. Helpers: tap(px) samples the scene
// (premultiplied, linear) at a pixel position, un() unpremultiplies, disp() tone-maps to display colour.
// `pr` is the pixel ratio, so sizes are in CSS px.
const FX: Record<Fx, string> = {
  ascii: `
    vec2 c = floor(gl_FragCoord.xy / cell);
    vec4 s = vec4(0.0); // average a few samples across the cell
    for (int i = 0; i < 2; i++) for (int j = 0; j < 2; j++) s += tap(c * cell + cell * vec2(0.25 + 0.5 * float(i), 0.25 + 0.5 * float(j)));
    s *= 0.25;
    if (s.a < 0.04) discard;
    vec3 rgb = un(s);
    float l = pow(clamp(max(rgb.r, max(rgb.g, rgb.b)) * 1.3, 0.0, 1.0), 0.75);
    l = clamp(l + (hash(c + floor(time * 8.0)) - 0.5) * 0.06, 0.0, 1.0); // a faint per-cell flicker, like an old terminal
    float idx = floor(l * (n - 1.0) + 0.5);
    if (idx < 0.5) discard;
    vec2 f = fract(gl_FragCoord.xy / cell);
    a = clamp(texture2D(tGlyphs, vec2((idx + f.x) / n, f.y)).a * 1.4, 0.0, 1.0) * clamp(s.a * 1.6, 0.0, 1.0);
    col = color * (0.75 + 0.45 * l) + vec3(0.3) * l * l;`,
  // chunky pixels, a small palette and a dark outline: a sprite in a pixel-art world
  pixel: `
    float k = blk;
    vec2 c = cellAt();
    vec4 s = tap(c);
    a = s.a < 0.35 ? 0.0 : s.a > 0.72 ? 1.0 : 0.7; // solid, or see-through glass (the bulb), no in-between
    col = floor(disp(un(s)) * 6.0 + 0.5) / 6.0; // a small palette, no dithering (it read as a checkerboard)
    float nb = max(max(tap(c + vec2(k, 0.0)).a, tap(c - vec2(k, 0.0)).a), max(tap(c + vec2(0.0, k)).a, tap(c - vec2(0.0, k)).a));
    if (a < 0.5 && nb > 0.35) { col = vec3(0.06, 0.05, 0.09); a = 1.0; }`,
  // retro 2-tone: solid fills (yellow where it's colourful, else white), a darker tone for the shaded side,
  // and a black outline round the silhouette
  bits: `
    float k = blk;
    vec2 c = cellAt();
    vec4 s = tap(c);
    a = step(0.3, s.a);
    vec3 rgb = disp(un(s));
    float mx = max(rgb.r, max(rgb.g, rgb.b)), sat = mx - min(rgb.r, min(rgb.g, rgb.b));
    col = sat > 0.25 ? (mx > 0.55 ? vec3(1.0, 0.85, 0.2) : vec3(0.85, 0.55, 0.08)) : (mx > 0.55 ? vec3(1.0) : vec3(0.6));
    float nb = max(max(tap(c + vec2(k, 0.0)).a, tap(c - vec2(k, 0.0)).a), max(tap(c + vec2(0.0, k)).a, tap(c - vec2(0.0, k)).a));
    if (a < 0.5 && nb > 0.3) { col = vec3(0.0); a = 1.0; }`,
  // VHS: colour smeared sideways, a slow tracking wobble with the odd glitchy band, scanlines, noise
  vhs: `
    float y = gl_FragCoord.y / pr;
    float band = step(0.94, hash(vec2(floor(time * 3.0), 7.0))) * step(abs(y - mod(time * 90.0, res.y / pr)), 10.0);
    vec2 p = gl_FragCoord.xy + vec2((sin(y * 0.03 + time * 2.0) * 1.2 + band * 7.0) * pr, 0.0);
    vec4 r = tap(p + vec2(2.5 * pr, 0.0)), g = (tap(p) * 2.0 + tap(p + vec2(1.5 * pr, 0.0)) + tap(p - vec2(1.5 * pr, 0.0))) * 0.25, b = tap(p - vec2(2.5 * pr, 0.0));
    a = max(r.a, max(g.a, b.a));
    col = disp(vec3(r.r, g.g, b.b) / max(a, 0.001));
    col *= 0.84 + 0.16 * sin(y * 3.14159);
    col += (hash(gl_FragCoord.xy + time) - 0.5) * 0.07;`,
  // cyberpunk glitch: a constant slight RGB split; now and then bursts of torn rows and a wide split
  glitch: `
    float burst = step(0.88, hash(vec2(floor(time * 4.0), 3.0)));
    float row = floor(gl_FragCoord.y / (12.0 * pr)), ft = floor(time * 24.0);
    float shift = burst * step(0.6, hash(vec2(row, ft))) * (hash(vec2(row, ft + 1.0)) - 0.5) * 36.0 * pr;
    vec2 p = gl_FragCoord.xy + vec2(shift, 0.0);
    float sp = (1.2 + burst * 5.0) * pr;
    vec4 r = tap(p + vec2(sp, 0.0)), g = tap(p), b = tap(p - vec2(sp, 0.0));
    a = max(r.a, max(g.a, b.a));
    col = disp(vec3(r.r, g.g, b.b) / max(a, 0.001));
    col *= 0.9 + 0.1 * step(0.5, fract(gl_FragCoord.y / (3.0 * pr)));`,
  // an old photograph: a warm sepia wash, light grain, a flicker, a vignette, the odd scratch
  sepia: `
    vec4 s = tap(gl_FragCoord.xy);
    a = s.a;
    vec3 rgb = disp(un(s));
    float l = luma(rgb);
    // half old-photo tone, half its own colour (full sepia made the gold star dull and sandy)
    col = mix(rgb, mix(vec3(0.2, 0.12, 0.05), vec3(1.0, 0.9, 0.7), l), 0.4);
    col = (col - 0.5) * 1.15 + 0.55;
    col += (hash(floor(gl_FragCoord.xy / pr) + floor(time * 24.0)) - 0.5) * 0.05;
    col *= 0.95 + 0.05 * hash(vec2(floor(time * 12.0), 1.0));
    vec2 v = gl_FragCoord.xy / res - 0.5;
    col *= 1.0 - dot(v, v) * 0.9;
    float sx = hash(vec2(floor(time * 5.0), 2.0)) * res.x;
    if (hash(vec2(floor(time * 5.0), 9.0)) > 0.6 && abs(gl_FragCoord.x - sx) < pr) col = mix(col, vec3(1.0, 0.95, 0.85), 0.5);`,
  // screentone: mid-tones become a grid of dots (bigger where darker); real ink lines stay solid
  halftone: `
    vec4 s = tap(gl_FragCoord.xy);
    a = s.a;
    float l = luma(disp(un(s)));
    float k = 5.0 * pr;
    vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / k;
    float dist = length(fract(q) - 0.5);
    bool ink = l < 0.22 || dist < sqrt(max(0.0, 0.92 - l)) * 0.62;
    col = ink ? vec3(0.11, 0.1, 0.086) : vec3(0.953, 0.933, 0.894);`,
  // anime line art: the colours as they are, a dark plum ink line round the silhouette only (flat bands lit up every
  // facet of the low-poly sakura)
  cel: `
    vec2 p = gl_FragCoord.xy;
    vec4 s = tap(p);
    a = s.a;
    col = disp(un(s));
    float o = 1.6 * pr, amax = 0.0;
    for (int i = 0; i < 4; i++) amax = max(amax, tap(p + vec2(i == 0 ? o : i == 1 ? -o : 0.0, i == 2 ? o : i == 3 ? -o : 0.0)).a);
    if (s.a < 0.5 && amax > 0.5) { col = vec3(0.24, 0.06, 0.18); a = 1.0; }`,
  // one merged silhouette: coverage is blurred and cut off, so the orbiting bits flow into the main shape as they
  // pass (like ink drops joining); one shared see-through inside, with a pale outline that boils
  ink: `
    float bt = floor(time * 6.0);
    vec2 p = gl_FragCoord.xy + vec2(hash(floor(gl_FragCoord.xy / (6.0 * pr)) + bt) - 0.5, hash(floor(gl_FragCoord.yx / (6.0 * pr)) + bt) - 0.5) * 1.4 * pr;
    float r = 7.0 * pr, cov = 0.0;
    for (int i = 0; i < 12; i++) {
      float an = float(i) * 0.5236;
      cov += tap(p + vec2(cos(an), sin(an)) * r).a;
    }
    vec4 s = tap(p);
    cov = cov / 12.0 * 0.6 + s.a * 0.4;
    float m = smoothstep(0.3, 0.36, cov);
    // one shared inside: one even alpha over the whole silhouette (so the parts behind don't show through each
    // other), the emblem's own light and shade lifted towards pale blue-white (the gaps between it and the orbiting
    // bits get that pale fill, so it all reads as one shape), ink lines for its details, a pale boiling outline
    vec3 own = disp(un(s));
    float l = s.a > 0.02 ? luma(own) : 0.75;
    col = s.a > 0.02 ? mix(vec3(0.9, 0.95, 1.0), vec3(1.0), smoothstep(0.3, 0.75, l)) : vec3(0.94, 0.97, 1.0);
    // ink lines where the emblem's shading changes (its stripes, wing edges), like hand-drawn line art
    float o = 1.5 * pr, e = 0.0;
    for (int i = 0; i < 4; i++) {
      vec4 q = tap(p + vec2(i == 0 ? o : i == 1 ? -o : 0.0, i == 2 ? o : i == 3 ? -o : 0.0));
      e = max(e, abs(luma(disp(un(q))) * step(0.02, q.a) - l * step(0.02, s.a)));
    }
    if (s.a > 0.02) col = mix(col, vec3(0.32, 0.4, 0.58), smoothstep(0.06, 0.16, e));
    a = m * mix(0.9, 0.62, smoothstep(0.42, 0.6, cov)); // a brighter rim, a lighter see-through middle
    if (cov > 0.3 && cov < 0.42) { col = vec3(0.96, 0.98, 1.0); a = m; }`,
  // underwater: a slow ripple and moving caustic light
  water: `
    vec2 u = gl_FragCoord.xy / pr;
    vec4 s = tap(gl_FragCoord.xy + vec2(sin(u.y * 0.06 + time * 1.8), cos(u.x * 0.05 + time * 1.5)) * 2.5 * pr);
    a = s.a;
    float c = sin(u.x * 0.08 + time * 1.2) + sin(u.y * 0.1 - time * 1.4) + sin((u.x + u.y) * 0.06 + time * 0.9);
    col = disp(un(s)) * vec3(0.9, 1.0, 1.0) + vec3(0.7, 1.0, 0.95) * pow(clamp(1.0 - abs(c) * 0.7, 0.0, 1.0), 5.0) * 0.4;`,
  // heat haze: the air shimmers, more and more towards the top, with a faint warm glow just above
  haze: `
    vec2 u = gl_FragCoord.xy / pr;
    float k = 0.4 + 0.8 * gl_FragCoord.y / res.y;
    vec2 p = gl_FragCoord.xy + vec2(sin(u.y * 0.12 - time * 6.0 + sin(u.x * 0.05) * 2.0) * 1.8, cos(u.x * 0.1 + time * 4.0) * 0.8) * k * pr;
    vec4 s = tap(p);
    a = s.a;
    col = disp(un(s));
    float glow = (tap(p - vec2(0.0, 8.0 * pr)).a + tap(p - vec2(0.0, 16.0 * pr)).a) * 0.18 * (1.0 - s.a);
    col = mix(col, vec3(1.0, 0.45, 0.25), glow / max(a + glow, 0.001));
    a = max(a, glow);`,
  // frost: a cold, slightly crushed grade; teal light (the gem, the runes) bleeds out round itself; snow settles on
  // every upward edge; now and then a glint of ice
  frost: `
    vec2 p = gl_FragCoord.xy;
    vec4 s = tap(p);
    a = s.a;
    col = disp(un(s));
    float l = luma(col);
    col = mix(col, vec3(l) * vec3(0.85, 0.95, 1.06), 0.4);
    col = (col - 0.5) * 1.15 + 0.48;
    // a soft halo: two rings of taps (close and further out, staggered) so it falls off smoothly instead of
    // showing as offset copies; never laid over the glowing pixels themselves, which stay sharp
    float ga = 0.0;
    for (int i = 0; i < 16; i++) {
      float an = float(i) * 0.7854 + (i < 8 ? 0.0 : 0.39);
      vec4 q = tap(p + vec2(cos(an), sin(an)) * (i < 8 ? 2.0 : 4.5) * pr);
      vec3 c = un(q);
      ga += smoothstep(0.45, 0.75, (c.g - c.r) / max(c.g, 0.01)) * smoothstep(0.04, 0.2, c.g) * q.a * (i < 8 ? 1.0 : 0.6);
    }
    ga /= 12.8;
    vec3 own = un(s);
    float lit = smoothstep(0.45, 0.75, (own.g - own.r) / max(own.g, 0.01)) * smoothstep(0.04, 0.2, own.g);
    vec3 teal = vec3(0.4, 1.0, 0.8);
    col = s.a > 0.02 ? col + teal * ga * 0.3 * (1.0 - lit) : teal;
    a = max(a, ga * 0.4);
    float up = tap(p + vec2(0.0, (1.5 + 2.5 * hash(vec2(floor(p.x / (4.0 * pr)), 4.0))) * pr)).a;
    if (s.a > 0.5 && up < 0.4) col = mix(col, vec3(0.93, 0.97, 1.0), 0.9);
    vec2 cl = floor(p / (3.0 * pr));
    float h = hash(cl);
    if (s.a > 0.5 && h > 0.992) col += vec3(0.8, 0.95, 1.0) * pow(max(0.0, sin(time * 2.0 + h * 900.0)), 8.0);`,
};

function fxPass(kind: Fx, color: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    // the shader writes premultiplied colour (col * a): blend it as such, or alpha gets applied twice (darker, thinner)
    premultipliedAlpha: true,
    depthTest: false,
    uniforms: {
      tScene: { value: null },
      tGlyphs: { value: kind === 'ascii' ? glyphAtlas() : null },
      res: { value: new THREE.Vector2(1, 1) },
      pr: { value: 1 },
      cell: { value: new THREE.Vector2(8, 13) },
      n: { value: RAMP.length },
      color: { value: new THREE.Color(color) },
      time: { value: 0 },
      blk: { value: 4 },
      org: { value: new THREE.Vector2() },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tScene; uniform sampler2D tGlyphs;
      uniform vec2 res; uniform float pr; uniform vec2 cell; uniform float n; uniform vec3 color; uniform float time;
      uniform float blk; uniform vec2 org;
      // centre of this fragment's art pixel, on the background's grid (org: where the viewport's top-left corner
      // is, in this canvas's device px, y up)
      vec2 cellAt() { vec2 q = floor((vec2(gl_FragCoord.x - org.x, org.y - gl_FragCoord.y)) / blk) * blk + blk * 0.5; return vec2(q.x + org.x, org.y - q.y); }
      vec4 tap(vec2 px) { return texture2D(tScene, px / res); }
      vec3 un(vec4 s) { return s.rgb / max(s.a, 0.001); }
      float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // the scene texture skipped tone mapping and colour conversion (three only does those on screen), so do them here
      vec3 disp(vec3 c) {
        #ifdef TONE_MAPPING
          c = toneMapping(c);
        #endif
        return linearToOutputTexel(vec4(c, 1.0)).rgb;
      }
      void main() {
        vec3 col = vec3(0.0); float a = 0.0;
        ${FX[kind]}
        a = clamp(a, 0.0, 1.0);
        if (a < 0.003) discard;
        gl_FragColor = vec4(clamp(col, 0.0, 1.0) * a, a);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const target = new THREE.WebGLRenderTarget(1, 1);
  return {
    kind,
    render(renderer: THREE.WebGLRenderer, src: THREE.Scene, camera: THREE.Camera, t: number) {
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      // the pixel filters read one sample per big pixel and ink blurs anyway: a half-size copy is plenty (4× fewer pixels)
      const div = kind === 'pixel' || kind === 'bits' || kind === 'ink' ? 2 : 1;
      const tw = Math.ceil(size.x / div), th = Math.ceil(size.y / div);
      if (target.width !== tw || target.height !== th) target.setSize(tw, th);
      const pr = renderer.getPixelRatio();
      mat.uniforms.res.value.copy(size);
      mat.uniforms.pr.value = pr;
      mat.uniforms.cell.value.set(Math.round(7 * pr), Math.round(12 * pr));
      mat.uniforms.time.value = t;
      if (kind === 'pixel' || kind === 'bits') {
        // the same pixel size as the background, on the same grid (it scrolls with the page, the grid doesn't)
        const bk = themeById(document.documentElement.dataset.theme ?? null).backdrop.kind;
        const css = artPixel(bk, innerWidth, innerHeight);
        const r = renderer.domElement.getBoundingClientRect();
        mat.uniforms.blk.value = Math.max(1, css * pr);
        mat.uniforms.org.value.set(-r.left * pr, r.bottom * pr);
      }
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
      mat.uniforms.tGlyphs.value?.dispose();
      mat.dispose();
      quad.geometry.dispose();
    },
  };
}

export function createStage(
  el: HTMLElement,
  build: (s: Stage) => StageHooks,
  opts: { idleSpin?: number; damping?: number; fov?: number; z?: number; /** bigger area that starts a drag (defaults to el) */ dragEl?: HTMLElement; /** rim light colour */ rim?: number; /** redraw it through a style filter (ascii uses the rim colour) */ fx?: Fx; /** seconds after the last touch before easing back upright */ realignAfter?: number } = {},
): Stage {
  // a style filter redraws the whole image from its own copy, so smoothing the edges here would be wasted work
  const renderer = new THREE.WebGLRenderer({ antialias: !opts.fx, alpha: true, powerPreference: 'low-power' });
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
  let filter: ReturnType<typeof fxPass> | null = null;
  const setFx = (kind: Fx | undefined, color: number) => {
    if (filter && filter.kind !== kind) (filter.dispose(), (filter = null));
    if (kind && !filter) filter = fxPass(kind, color);
    filter?.setColor(color);
  };
  setFx(opts.fx, opts.rim ?? EMBER);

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
    setFx(o.fx, o.rim ?? rim.color.getHex());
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
  let frame = 0;
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    // just turning slowly on its own: 30 frames a second looks the same and halves the work (full rate while touched or spinning)
    if (!stage.dragging && stage.vel.x === 0 && stage.vel.y === 0 && performance.now() - lastTouch > 10000 && frame++ % 2) return;
    const dt = Math.min(clock.getDelta(), 0.05);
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
    if (filter) filter.render(renderer, scene, camera, t);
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
    filter?.dispose();
    env.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
  return stage;
}
