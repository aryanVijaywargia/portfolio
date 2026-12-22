import { PALETTE } from "components/boring/render/materials";
import * as THREE from "three";

const COUNT = 26;
const SPACING = 5;
/** Leave room around the player, so the arrows lead and never cover them. */
const START = 6;

/** How far ahead the arrows fade out, in arrows. */
const FADE = 10;
const LIFT = 0.03;

/** Lit arrows lying on the road that lead along the GPS route. */
export const createRouteLine = (groundHeight: (x: number, z: number) => number) => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.75, -0.55);
  shape.lineTo(0, 0.35);
  shape.lineTo(0.75, -0.55);
  shape.lineTo(0.75, 0.05);
  shape.lineTo(0, 0.95);
  shape.lineTo(-0.75, 0.05);
  const geometry = new THREE.ShapeGeometry(shape).scale(0.8, 1, 1).rotateX(Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: PALETTE.mustard,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  const group = new THREE.InstancedMesh(geometry, material, COUNT);
  group.frustumCulled = false;
  const dummy = new THREE.Object3D();

  return {
    group,
    /** `route` starts at the player. */
    update(route: readonly (readonly [number, number])[], time: number) {
      let used = 0;
      let travelled = 0;
      let next = START + ((time * 4) % SPACING);
      for (let i = 1; i < route.length && used < COUNT; i += 1) {
        const [ax, az] = route[i - 1];
        const [bx, bz] = route[i];
        const length = Math.hypot(bx - ax, bz - az);
        while (used < COUNT && next < travelled + length) {
          const t = (next - travelled) / length;
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          dummy.position.set(x, groundHeight(x, z) + LIFT, z);
          dummy.scale.setScalar(Math.min(1, (COUNT - used) / FADE));
          dummy.rotation.y = Math.atan2(bx - ax, bz - az);
          dummy.updateMatrix();
          group.setMatrixAt(used, dummy.matrix);
          used += 1;
          next += SPACING;
        }
        travelled += length;
      }
      group.count = used;
      group.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      group.dispose();
    },
  };
};
