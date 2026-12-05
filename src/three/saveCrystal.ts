/** The samoilov centrepiece: a floating save-point crystal, shaped and coloured by the theme. */
import * as THREE from 'three';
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
  if (shape === 'axe') {
    // a bearded axe: haft + head in one extruded, bevelled piece
    const haft = new THREE.Shape();
    haft.moveTo(-0.09, -1.75);
    haft.lineTo(0.09, -1.75);
    haft.lineTo(0.09, 1.2);
    haft.lineTo(-0.09, 1.2);
    haft.closePath();
    const head = new THREE.Shape();
    head.moveTo(0.05, 1.1);
    head.lineTo(0.95, 1.42);
    head.quadraticCurveTo(1.22, 0.75, 1.02, -0.2); // the cutting edge
    head.lineTo(0.62, 0.22); // the "beard"
    head.lineTo(0.05, 0.42);
    head.closePath();
    const pommel = new THREE.Shape();
    pommel.absarc(0, -1.8, 0.14, 0, Math.PI * 2, false);
    const g = new THREE.ExtrudeGeometry([haft, head, pommel], { depth: 0.12, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.04, bevelSegments: 2 });
    g.computeBoundingBox();
    const bb = g.boundingBox!;
    g.translate(-(bb.min.x + bb.max.x) / 2, -(bb.min.y + bb.max.y) / 2, -0.06);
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
