/** The samoilov centrepiece: a floating save-point crystal, shaped and coloured by the theme. */
import * as THREE from 'three';
import { createStage, type Stage } from './stage';
import type { CrystalLook, ShardShape } from '../lib/theme';

export interface CrystalControls {
  stage: Stage;
  /** faster, brighter pulse when you have a saved (Playing) game */
  setActive(on: boolean): void;
}

/** Profiles for lathe-turned crystals: [radius, height] from bottom tip to top tip. */
const PROFILES: Record<'hex' | 'icicle', [number, number][]> = {
  hex: [[0, -1.75], [0.72, -0.85], [0.72, 0.85], [0, 1.75]], // hexagonal prism with pointed ends
  icicle: [[0, -2.0], [0.42, -1.15], [0.55, 0.55], [0, 2.0]], // slim ice spike
};

function crystalGeometry(shape: CrystalLook['shape']): THREE.BufferGeometry {
  if (shape === 'hex' || shape === 'icicle') {
    return new THREE.LatheGeometry(PROFILES[shape].map(([r, h]) => new THREE.Vector2(r, h)), 6);
  }
  if (shape === 'cube') {
    // a data cube balanced on its corner
    const g = new THREE.BoxGeometry(1.35, 1.35, 1.35);
    g.rotateX(Math.atan(Math.SQRT1_2));
    g.rotateZ(Math.PI / 4);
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
  const coreColor = new THREE.Color(look.core);
  const coreHsl = { h: 0, s: 0, l: 0 };
  coreColor.getHSL(coreHsl);

  const stage = createStage(
    el,
    (s) => {
      const geo = crystalGeometry(look.shape);
      geo.computeVertexNormals();
      const gem = new THREE.Mesh(
        geo,
        new THREE.MeshPhysicalMaterial({
          color: look.body, emissive: look.emissive, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05,
          flatShading: true, transparent: true, opacity: look.opacity,
        }),
      );
      s.root.add(gem);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 10), new THREE.LineBasicMaterial({ color: look.edge, transparent: true, opacity: look.wire ? 1 : 0.35 }));
      s.root.add(edges);

      const coreMat = new THREE.MeshBasicMaterial({ color: coreColor.clone(), transparent: !!look.wire, opacity: look.wire ? 0.8 : 1, wireframe: !!look.wire });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
      core.scale.y = look.shape === 'icicle' ? 2 : 1.5;
      s.root.add(core);
      const glow = new THREE.PointLight(look.light, 6, 5);
      s.root.add(glow);

      // orbiting pieces live outside root so they keep circling while you spin the crystal
      const shardMat = look.shards === 'sphere'
        ? new THREE.MeshPhysicalMaterial({ color: look.edge, transparent: true, opacity: 0.45, roughness: 0, clearcoat: 1 })
        : new THREE.MeshStandardMaterial({ color: look.body, emissive: look.emissive, flatShading: true, wireframe: !!look.wire });
      const shards: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(shardGeometry(look.shards), shardMat);
        s.scene.add(shard);
        shards.push(shard);
      }

      return {
        onTap() {
          flash = 1;
          onTap();
        },
        tick(t, dt) {
          const motion = s.reducedMotion ? 0 : 1;
          s.root.position.y = Math.sin(t * 1.6) * 0.08 * motion;
          const speed = active ? 4.5 : 2.6;
          const pulse = Math.sin(t * speed) * (active ? 0.14 : 0.07);
          flash = Math.max(0, flash - dt * 2.5);
          coreMat.color.setHSL(coreHsl.h, coreHsl.s, Math.min(0.97, coreHsl.l + pulse * 0.6 + flash * 0.15));
          glow.intensity = (active ? 9 : 5) + pulse * 14 + flash * 10;
          shards.forEach((sh, i) => {
            const a = t * 0.9 * motion + (i * Math.PI * 2) / 3;
            sh.position.set(Math.cos(a) * 1.6, Math.sin(a * 1.3) * 0.5 + s.root.position.y, Math.sin(a) * 1.6);
            sh.rotation.y = t * 2 * motion;
            sh.rotation.x = t * motion;
          });
        },
      };
    },
    { idleSpin: 0.35, z: look.shape === 'icicle' ? 7 : 6.4, rim: look.light, realignAfter: 2.5 },
  );
  return { stage, setActive: (on) => (active = on) };
}
