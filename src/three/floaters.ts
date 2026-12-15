/** The little things circling the save point, one kind per theme (the gem itself is in saveCrystal.ts). */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type FloaterKind =
  | 'bubble' | 'asteroid' | 'bullet' | 'petal' | 'inkstar' | 'sparkle' | 'iceshard' | 'glowbug'
  | 'moneybag' | 'pixel' | 'leaf' | 'feather' | 'runestone' | 'bits';

export const FLOATER_COUNT: Record<FloaterKind, number> = {
  bubble: 3, asteroid: 3, bullet: 3, petal: 4, inkstar: 3, sparkle: 6, iceshard: 4, glowbug: 4,
  moneybag: 3, pixel: 5, leaf: 4, feather: 3, runestone: 3, bits: 5,
};

const flat = (shape: THREE.Shape, depth: number) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
  g.center();
  return g;
};
function star(n: number, r: number, ri: number, depth = 0.04) {
  const s = new THREE.Shape();
  for (let k = 0; k <= n * 2; k++) {
    const a = (k / (n * 2)) * Math.PI * 2 + Math.PI / 2, rr = k % 2 ? ri : r;
    k ? s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  return flat(s, depth);
}
/** a blade from -r to +r along y; w is its half-width, notch cuts a sakura-style V into the tip */
function blade(r: number, w: number, notch = 0, depth = 0.012) {
  const s = new THREE.Shape();
  s.moveTo(0, -r);
  s.bezierCurveTo(w * 1.2, -r * 0.4, w, r * 0.6, w * 0.35, r);
  if (notch) { s.lineTo(0, r - notch); s.lineTo(-w * 0.35, r); } else s.quadraticCurveTo(0, r * 1.12, -w * 0.35, r);
  s.bezierCurveTo(-w, r * 0.6, -w * 1.2, -r * 0.4, 0, -r);
  return flat(s, depth);
}
function glyphTexture(ch: string, color: string, font = 'bold 52px monospace', outline?: string) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.fillStyle = color;
  x.font = font;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  if (outline) {
    x.strokeStyle = outline;
    x.lineWidth = 8;
    x.lineJoin = 'round';
    x.strokeText(ch, 32, 35);
  }
  x.fillText(ch, 32, 35);
  return new THREE.CanvasTexture(c);
}
/** runes drawn as strokes (not a font: plenty of systems have no runic glyphs): fehu, algiz, raido */
const RUNES: [number, number, number, number][][] = [
  [[22, 8, 22, 56], [22, 24, 42, 12], [22, 36, 42, 24]],
  [[32, 8, 32, 56], [32, 28, 16, 10], [32, 28, 48, 10]],
  [[22, 8, 22, 56], [22, 8, 40, 20], [40, 20, 22, 32], [22, 32, 42, 56]],
];
function runeTexture(k: number) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  x.strokeStyle = '#6ff0c4';
  x.lineWidth = 6;
  x.lineCap = 'round';
  x.shadowColor = '#6ff0c4';
  x.shadowBlur = 8;
  for (const [a, b, cc, d] of RUNES[k]) { x.beginPath(); x.moveTo(a, b); x.lineTo(cc, d); x.stroke(); }
  return new THREE.CanvasTexture(c);
}

let glowTex: THREE.CanvasTexture | null = null;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.2, 'rgba(255,255,255,.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 64);
  return (glowTex = new THREE.CanvasTexture(c));
}
const halo = (color: number, size: number, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size);
  return s;
};
/** a rough rock: a low-poly ball with its corners pushed in and out (same seed, same rock) */
function rock(r: number, seed: number) {
  const g = new THREE.DodecahedronGeometry(r, 0);
  const p = g.attributes.position;
  const bump = new Map<string, number>();
  for (let k = 0; k < p.count; k++) {
    const key = `${p.getX(k).toFixed(3)},${p.getY(k).toFixed(3)},${p.getZ(k).toFixed(3)}`;
    if (!bump.has(key)) bump.set(key, 0.75 + (Math.sin(seed * 12.9 + bump.size * 78.2) * 0.5 + 0.5) * 0.5);
    const f = bump.get(key)!;
    p.setXYZ(k, p.getX(k) * f, p.getY(k) * f, p.getZ(k) * f);
  }
  g.computeVertexNormals();
  return g;
}

/** pixel art as little cubes: one row per string, '.' is empty, other letters pick a colour */
function voxels(rows: string[], px: number) {
  const byColour = new Map<string, THREE.BufferGeometry[]>();
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.') return;
    const b = new THREE.BoxGeometry(px, px, px).translate((x - row.length / 2) * px, (rows.length / 2 - y) * px, 0);
    byColour.set(ch, [...(byColour.get(ch) ?? []), b]);
  }));
  const g = new THREE.Group();
  for (const [ch, parts] of byColour) g.add(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshBasicMaterial({ color: PALETTE[ch] })));
  return g;
}
const PALETTE: Record<string, number> = { d: 0x8a3510, o: 0xf07a1a, y: 0xffc04a };
// the feather, after the sprite: a crescent plume curving up to the right
const FEATHER = [
  '.......dddd.',
  '.....ddyyyyd',
  '...ddyyoooyd',
  '..dyyooood..',
  '.dyooodd....',
  'dyoodd......',
  'dodd........',
  '.d..........',
];

/** a size bump for the fine-detailed ones, which vanish at the gem's scale */
const SIZE: Partial<Record<FloaterKind, number>> = { iceshard: 1.5, bullet: 1.5, pixel: 1.4, feather: 1.3, runestone: 1.4, inkstar: 1.2, glowbug: 1.2 };

export function makeFloater(kind: FloaterKind, i: number): THREE.Object3D {
  const o = build(kind, i);
  o.scale.multiplyScalar(SIZE[kind] ?? 1);
  o.userData.size = o.scale.x;
  return o;
}

function build(kind: FloaterKind, i: number): THREE.Object3D {
  const std = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...extra });
  switch (kind) {
    case 'bubble': {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 16), new THREE.MeshPhysicalMaterial({ color: 0xbffcf4, transparent: true, opacity: 0.45, roughness: 0, clearcoat: 1 }));
      m.scale.setScalar([1.3, 0.7, 1.8][i % 3]);
      return m;
    }
    case 'asteroid':
      return new THREE.Mesh(rock([0.15, 0.11, 0.19][i % 3], i + 1), std(0x6a5a8a, { flatShading: true, roughness: 0.95 }));
    case 'bullet': {
      // a revolver cartridge: brass case with a rim, a copper round-nosed bullet; slim, about 3:1
      const g = new THREE.Group();
      const brass = std(0xd6a648, { metalness: 0.85, roughness: 0.3 });
      const copper = std(0xb8673a, { metalness: 0.8, roughness: 0.35 });
      const caseM = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.15, 16), brass);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.012, 16), brass);
      rim.position.y = -0.081;
      const nose = new THREE.Mesh(new THREE.LatheGeometry([0, 0.3, 0.55, 0.75, 0.9, 1].map((t) => new THREE.Vector2(0.031 * Math.sqrt(1 - t * t * 0.98) + 0.0005, t * 0.085)).reverse(), 16), copper);
      nose.position.y = 0.075;
      g.add(caseM, rim, nose);
      return g;
    }
    case 'petal': {
      // sakura petals aren't all alike: notched, round, slim, small
      const shapes = [() => blade(0.14, 0.1, 0.035), () => blade(0.12, 0.11, 0.02), () => blade(0.15, 0.07, 0.03), () => blade(0.1, 0.08, 0.025)];
      return new THREE.Mesh(shapes[i % 4](), std([0xffb7d0, 0xffc8db, 0xff9fc2, 0xffd6e4][i % 4], { side: THREE.DoubleSide, emissive: 0x3a0a22 }));
    }
    case 'inkstar': {
      // paper star inked like the gem: flat ink outline behind it and inked edges
      const geo = star(5, 0.17, 0.075, 0.05);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf3eee4 }));
      const outline = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1d1a16, side: THREE.BackSide }));
      outline.scale.setScalar(1.16);
      m.add(outline, new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x1d1a16 })));
      return m;
    }
    case 'sparkle': {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(star(4, 0.09, 0.02, 0.01), new THREE.MeshBasicMaterial({ color: i % 3 ? 0xffe98a : 0xffffff })), halo(0xffd84a, 0.32, 0.7));
      return g;
    }
    case 'iceshard': {
      // a long clear splinter of ice with a faint cold glow
      const g = new THREE.Group();
      const geo = new THREE.OctahedronGeometry(0.1, 0).scale(0.45, [1.9, 1.4, 2.2, 1.6][i % 4], 0.45);
      g.add(new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0x6fc4f2, emissive: 0x1d5f8f, emissiveIntensity: 0.6, transparent: true, opacity: 0.93, roughness: 0.05, clearcoat: 1, flatShading: true })), halo(0x9fdcff, 0.4, 0.3));
      return g;
    }
    case 'glowbug': {
      // a lumafly-ish glow bug: a pale body, two faint wings, and a big soft glow round it
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 10).scale(1, 0.8, 1.4), new THREE.MeshBasicMaterial({ color: 0xf2fbff })));
      for (const side of [-1, 1]) {
        const w = new THREE.Mesh(new THREE.CircleGeometry(0.04, 10).scale(1.5, 0.7, 1), new THREE.MeshBasicMaterial({ color: 0xcfe9ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide }));
        w.position.set(side * 0.05, 0.02, 0);
        w.rotation.z = side * 0.4;
        w.name = 'wing';
        g.add(w);
      }
      g.add(halo(0x7fc8ff, 0.7, 0.45), halo(0xdff3ff, 0.2, 0.8));
      return g;
    }
    case 'moneybag': {
      // a tied sack with a $ on it
      const g = new THREE.Group();
      const prof = [[0.001, -0.12], [0.08, -0.11], [0.12, -0.06], [0.12, 0.0], [0.09, 0.05], [0.035, 0.08], [0.03, 0.09], [0.06, 0.13], [0.001, 0.12]].map(([x, y]) => new THREE.Vector2(x, y));
      g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 18), std(0xd8b46a, { roughness: 0.9 })));
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.01, 8, 18), std(0xff4f9a));
      tie.rotation.x = Math.PI / 2;
      tie.position.y = 0.083;
      g.add(tie);
      const tex = glyphTexture('$', '#3dff6e', 'bold 60px sans-serif', '#0b3d18');
      for (const side of [1, -1]) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.19), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
        sign.position.set(0, -0.035, side * 0.124);
        if (side < 0) sign.rotation.y = Math.PI;
        g.add(sign);
      }
      return g;
    }
    case 'pixel': {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.03), new THREE.MeshBasicMaterial({ color: [0xffd77a, 0xfff0b8, 0xffc04d][i % 3] })), halo(0xffd77a, 0.35, 0.45));
      return g;
    }
    case 'leaf': {
      const m = new THREE.Mesh(blade(0.15, 0.075), std([0x7fc77a, 0x5fae5a, 0x9ad66f, 0x6fbf5f][i % 4], { side: THREE.DoubleSide }));
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.28, 0.02), std(0x3f7d3a));
      rib.position.y = -0.01;
      m.add(rib);
      return m;
    }
    case 'feather': {
      // the summit's golden feather as chunky pixels: a curved plume, light on top, dark rim underneath
      return voxels(FEATHER, 0.026);
    }
    case 'runestone': {
      // chips of the word wall: rough flat stone with a rune glowing on both faces
      const g = new THREE.Group();
      g.add(new THREE.Mesh(rock(0.13, i + 3).scale(1, 1.25, 0.4), std(0x5d6866, { flatShading: true, roughness: 1 })));
      const tex = runeTexture(i % 3);
      for (const side of [1, -1]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.13), new THREE.MeshBasicMaterial({ map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        p.position.z = side * 0.058;
        if (side < 0) p.rotation.y = Math.PI;
        g.add(p);
      }
      return g;
    }
    case 'bits': {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTexture(i % 2 ? '1' : '0', '#47ff86'), transparent: true }));
      s.scale.setScalar(0.34);
      return s;
    }
  }
}

/** where each kind is on its orbit and how it moves: tumbling, fluttering, wandering or twinkling */
export function moveFloater(kind: FloaterKind, o: THREE.Object3D, i: number, n: number, t: number, y0: number) {
  const a = t * 0.9 + (i * Math.PI * 2) / n;
  const r = kind === 'sparkle' ? 1.3 + (i % 2) * 0.35 : 1.6;
  o.position.set(Math.cos(a) * r, Math.sin(a * 1.3 + i) * 0.5 + y0, Math.sin(a) * r);
  switch (kind) {
    case 'petal': case 'leaf': case 'feather':
      // a falling-leaf sway rather than a tumble
      o.rotation.set(Math.sin(t * 1.7 + i) * 0.9, t * 0.8 + i, Math.sin(t * 2.3 + i * 2) * 0.6);
      break;
    case 'glowbug': {
      o.position.x += Math.sin(t * 3.1 + i * 5) * 0.12;
      o.position.y += Math.sin(t * 4.3 + i * 3) * 0.1;
      o.lookAt(0, o.position.y, 0);
      const flap = Math.sin(t * 40 + i) * 0.5;
      o.children.forEach((c) => { if (c.name === 'wing') c.rotation.y = Math.sign(c.position.x) * flap; });
      break;
    }
    case 'sparkle': case 'pixel': {
      const tw = 0.6 + 0.4 * Math.sin(t * 3 + i * 1.9);
      o.scale.setScalar(tw * o.userData.size);
      o.rotation.z = kind === 'sparkle' ? t * 0.5 + i : 0;
      if (kind === 'pixel') o.rotation.y = t + i;
      break;
    }
    case 'bits':
      break; // sprites always face you
    case 'inkstar':
      // flat things stay mostly face-on, spinning in their own plane
      o.rotation.set(Math.sin(t * 0.9 + i) * 0.35, Math.sin(t * 0.6 + i * 2) * 0.6, t * 0.7 + i);
      break;
    case 'iceshard':
      o.rotation.set(Math.sin(t * 0.8 + i) * 0.5, t * 0.9 + i, Math.sin(t * 0.6 + i * 2) * 0.4);
      break;
    case 'moneybag': case 'runestone': case 'bullet':
      o.rotation.set(Math.sin(t + i) * 0.3, kind === 'runestone' ? Math.sin(t * 0.7 + i) * 0.9 : t * 1.2 + i, kind === 'bullet' ? 0.5 : 0);
      break;
    default:
      o.rotation.set(t + i, t * 2, 0);
  }
}
