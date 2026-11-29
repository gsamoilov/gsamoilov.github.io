/** The samoilov centrepiece: a floating save-point crystal. */
import * as THREE from 'three';
import { createStage, EMBER, RED, type Stage } from './stage';

export interface CrystalControls {
  stage: Stage;
  /** brighter, faster pulse when you have a game marked Playing */
  setActive(on: boolean): void;
}

export function mountSaveCrystal(el: HTMLElement, onTap: () => void): CrystalControls {
  let active = false;
  let flash = 0;
  const stage = createStage(
    el,
    (s) => {
      const geo = new THREE.OctahedronGeometry(1, 0);
      geo.scale(0.85, 1.55, 0.85);
      const gem = new THREE.Mesh(
        geo,
        new THREE.MeshPhysicalMaterial({ color: RED, emissive: 0x4a0010, roughness: 0.08, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, flatShading: true, transparent: true, opacity: 0.92 }),
      );
      s.root.add(gem);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xffb3a8, transparent: true, opacity: 0.35 }));
      s.root.add(edges);
      const coreMat = new THREE.MeshBasicMaterial({ color: 0xffd2b8 });
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), coreMat);
      core.scale.y = 1.5;
      s.root.add(core);
      const glow = new THREE.PointLight(EMBER, 6, 5);
      s.root.add(glow);

      // orbiting shards live outside root so they keep circling while you spin the crystal
      const shards: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: RED, emissive: 0x3a0008, flatShading: true }));
        shard.scale.y = 1.6;
        s.scene.add(shard);
        shards.push(shard);
      }
      // a ring of light on the "floor", like a save point
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 64), new THREE.MeshBasicMaterial({ color: EMBER, transparent: true, opacity: 0.25, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = -2.05;
      s.scene.add(ring);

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
          coreMat.color.setHSL(0.03, 1, Math.min(0.95, 0.76 + pulse + flash * 0.2));
          glow.intensity = (active ? 8 : 5) + pulse * 12 + flash * 10;
          (ring.material as THREE.MeshBasicMaterial).opacity = (active ? 0.35 : 0.2) + pulse * 0.6 + flash * 0.3;
          ring.scale.setScalar(1 + flash * 0.4);
          shards.forEach((sh, i) => {
            const a = t * 0.9 * motion + (i * Math.PI * 2) / 3;
            sh.position.set(Math.cos(a) * 1.55, Math.sin(a * 1.3) * 0.5 + s.root.position.y, Math.sin(a) * 1.55);
            sh.rotation.y = t * 2 * motion;
          });
        },
      };
    },
    { idleSpin: 0.35, z: 6.4 },
  );
  return { stage, setActive: (on) => (active = on) };
}
