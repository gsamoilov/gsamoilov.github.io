/** The samoilov centrepiece: a floating save-point crystal, shaped and coloured by the theme. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createStage, type Stage } from './stage';
import { debugState } from '../lib/debug';
import type { CrystalLook, ShardShape } from '../lib/theme';

export interface CrystalControls {
  stage: Stage;
  /** faster, brighter pulse when you have a saved (Playing) game */
  setActive(on: boolean): void;
  /** switch theme look, keeping the same renderer */
  setLook(look: CrystalLook): void;
}

/** spinning faster than this (radians/second) makes the cyberpunk cube glitch */
export const GLITCH_SPIN = 20; // a really hard flick

/** Profiles for lathe-turned crystals: [radius, height] from bottom tip to top tip. */
const PROFILES: Record<'hex' | 'icicle', [number, number][]> = {
  hex: [[0, -1.75], [0.72, -0.85], [0.72, 0.85], [0, 1.75]], // hexagonal prism with pointed ends
  icicle: [[0, -2.0], [0.42, -1.15], [0.55, 0.55], [0, 2.0]], // slim ice spike
};

export function crystalGeometry(shape: CrystalLook['shape']): THREE.BufferGeometry {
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
    // a chunky four-point star (save star), bevelled so its edges catch the light
    const st = new THREE.Shape();
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 4;
      const r = i % 2 ? 0.36 : 1.15;
      if (i === 0) st.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else st.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    st.closePath();
    const g = new THREE.ExtrudeGeometry(st, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 3 });
    g.translate(0, 0, -0.08);
    return g;
  }
  const extrude = (shapes: THREE.Shape | THREE.Shape[], depth = 0.22, bevel = 0.08) => {
    const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 2, curveSegments: 10 });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -(bb.min.z + bb.max.z) / 2);
    return g;
  };
  const deg = (d: number) => (d * Math.PI) / 180;
  if (shape === 'omega') {
    // Ω: an open-bottomed ring with two feet
    const band = new THREE.Shape();
    band.absarc(0, 0.15, 1.05, deg(-52), deg(232), false);
    band.absarc(0, 0.15, 0.68, deg(232), deg(-52), true);
    band.closePath();
    const foot = (x0: number, x1: number) => {
      const f = new THREE.Shape();
      f.moveTo(x0, -0.95);
      f.lineTo(x1, -0.95);
      f.lineTo(x1, -0.62);
      f.lineTo(x0, -0.62);
      f.closePath();
      return f;
    };
    return extrude([band, foot(-1.25, -0.42), foot(0.42, 1.25)], 0.26, 0.08);
  }
  if (shape === 'bench') {
    // a small park bench seen from the front: back rail, seat, legs, curled ironwork
    const rect = (x0: number, y0: number, x1: number, y1: number) => {
      const r = new THREE.Shape();
      r.moveTo(x0, y0);
      r.lineTo(x1, y0);
      r.lineTo(x1, y1);
      r.lineTo(x0, y1);
      r.closePath();
      return r;
    };
    const curls = [-0.55, 0, 0.55].map((x) => {
      const c = new THREE.Shape();
      c.absarc(x, 0.55, 0.2, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(x, 0.55, 0.11, 0, Math.PI * 2, true);
      c.holes.push(hole);
      return c;
    });
    return extrude([rect(-1.3, 0.85, 1.3, 1.02), rect(-1.4, 0.0, 1.4, 0.2), rect(-1.2, -1.0, -1.04, 1.02), rect(1.04, -1.0, 1.2, 1.02), rect(-0.95, -1.0, -0.8, 0.0), rect(0.8, -1.0, 0.95, 0.0), ...curls], 0.42, 0.05);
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
    return mergeGeometries([one(0.34, 2.4, 0, 0, -0.5), one(0.24, 1.6, 0.3, 0.55, -0.6), one(0.22, 1.5, -0.35, -0.5, -0.6), one(0.18, 1.1, 0.6, -0.15, -0.7), one(0.17, 1.0, -0.5, 0.25, -0.75)])!;
  }
  if (shape === 'bulb') {
    // a light bulb: glass globe, neck and a ridged screw base
    const pts: [number, number][] = [[0, -1.75], [0.2, -1.72], [0.3, -1.6], [0.36, -1.5], [0.3, -1.4], [0.36, -1.3], [0.3, -1.2], [0.36, -1.1], [0.34, -0.95],
      [0.42, -0.75], [0.62, -0.35], [0.88, 0.1], [0.98, 0.5], [0.92, 0.9], [0.68, 1.22], [0.36, 1.38], [0, 1.42]];
    return new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), 14);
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
    // five notched petals, drawn from a polar curve
    const f = new THREE.Shape();
    const N = 240;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2 + Math.PI / 2;
      const k = ((a - Math.PI / 2) * 5) / (Math.PI * 2);
      const p = k - Math.floor(k); // 0..1 across each petal
      let r = 0.55 + 0.75 * Math.sin(Math.PI * p) ** 0.7;
      r -= 0.28 * Math.exp(-(((p - 0.5) / 0.06) ** 2)); // the notch at the tip
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) f.moveTo(x, y);
      else f.lineTo(x, y);
    }
    return extrude(f, 0.16, 0.08);
  }
  if (shape === 'diamond') {
    // a brilliant-cut diamond: flat table, crown, girdle, pointed pavilion
    return new THREE.LatheGeometry([[0, -1.45], [1.1, 0.15], [1.12, 0.25], [0.7, 0.72], [0, 0.72]].map(([a, b]) => new THREE.Vector2(a, b)), 8);
  }
  if (shape === 'dodeca') return new THREE.DodecahedronGeometry(1.25, 0);
  if (shape === 'paw') {
    const pad = new THREE.Shape();
    pad.absellipse(0, -0.55, 0.78, 0.62, 0, Math.PI * 2, false, 0);
    const toes = [[-0.95, 0.25, 0.3, 0.38], [-0.38, 0.78, 0.32, 0.4], [0.38, 0.78, 0.32, 0.4], [0.95, 0.25, 0.3, 0.38]].map(([x, y, rx, ry]) => {
      const t = new THREE.Shape();
      t.absellipse(x, y, rx, ry, 0, Math.PI * 2, false, 0);
      return t;
    });
    return extrude([pad, ...toes], 0.24, 0.1);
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
  if (kind === 'sphere') return new THREE.SphereGeometry(0.11, 14, 14);
  if (kind === 'tetra') return new THREE.TetrahedronGeometry(0.16, 0);
  if (kind === 'cube') return new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const g = new THREE.OctahedronGeometry(0.12, 0);
  g.scale(1, 1.6, 1);
  return g;
}

export function mountSaveCrystal(el: HTMLElement, onTap: () => void, look: CrystalLook): CrystalControls {
  let active = false;
  let flash = 0;
  const zFor = (l: CrystalLook) => (l.shape === 'icicle' ? 7 : 6.4);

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
        : new THREE.MeshPhysicalMaterial({
          color: look.body, emissive: look.emissive, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05,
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
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
    core.scale.y = look.shape === 'icicle' ? 2 : 1.5;
    s.root.add(core);
    const glow = new THREE.PointLight(look.light, 6, 5);
    s.root.add(glow);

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
    let burst = 0;

    // orbiting pieces live outside root so they keep circling while you spin the crystal
    const shardMat = look.sketch
      ? new THREE.MeshToonMaterial({ color: look.body, gradientMap: toonRamp(), map: hatchTexture() })
      : look.shards === 'sphere'
      ? new THREE.MeshPhysicalMaterial({ color: look.edge, transparent: true, opacity: 0.45, roughness: 0, clearcoat: 1 })
      : new THREE.MeshStandardMaterial({ color: look.body, emissive: look.emissive, flatShading: true, wireframe: !!look.wire });
    const shards: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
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
        s.root.position.y = Math.sin(t * 1.6) * 0.08 * motion;
        s.root.position.x = 0;
        const speed = active ? 4.5 : 2.6;
        const pulse = Math.sin(t * speed) * (active ? 0.14 : 0.07);
        flash = Math.max(0, flash - dt * 2.5);
        if (look.shape === 'ring') {
          gem.rotation.z = -t * 2.4; // like a loading spinner
          edges.rotation.z = gem.rotation.z;
        }
        if (look.shape === 'star') {
          // twinkle: a little pulse in size and brightness
          const tw = 1 + Math.max(0, Math.sin(t * 3.1)) ** 8 * 0.12 + Math.sin(t * 2) * 0.02;
          gem.scale.setScalar(tw);
          edges.scale.setScalar(tw);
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
          if (glitch > 0.5) dispatchEvent(new CustomEvent('samoilov:badge', { detail: 'glitched' }));
        }

        shards.forEach((sh, i) => {
          const a = t * 0.9 * motion + (i * Math.PI * 2) / 3;
          sh.position.set(Math.cos(a) * 1.6, Math.sin(a * 1.3) * 0.5 + s.root.position.y, Math.sin(a) * 1.6);
          sh.rotation.y = t * 2 * motion;
          sh.rotation.x = t * motion;
        });
      },
    };
  };

  const stage = createStage(el, build(look), { idleSpin: 0.35, z: zFor(look), rim: look.light, realignAfter: 2.5 });
  return {
    stage,
    setActive: (on) => (active = on),
    setLook(l) {
      el.classList.remove('is-glitching');
      stage.rebuild(build(l), { rim: l.light, z: zFor(l) });
    },
  };
}
