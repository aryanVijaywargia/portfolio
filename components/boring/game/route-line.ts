import { PALETTE } from "components/boring/render/toon";
import * as THREE from "three";

const COUNT = 26;
const SPACING = 5;
/** Leave room around the player, so the arrows lead and never cover them. */
const START = 6;

/** Painted arrows on the road that lead along the GPS route. */
export const createRouteLine = () => {
  const shape = new THREE.Shape();
  shape.moveTo(-0.75, -0.55);
  shape.lineTo(0, 0.35);
  shape.lineTo(0.75, -0.55);
  shape.lineTo(0.75, 0.05);
  shape.lineTo(0, 0.95);
  shape.lineTo(-0.75, 0.05);
  const geometry = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: PALETTE.mustard,
    side: THREE.DoubleSide,
  });
  const group = new THREE.InstancedMesh(geometry, material, COUNT);
  group.frustumCulled = false;
  const dummy = new THREE.Object3D();

  return {
    group,
    /** `route` starts at the player. */
    update(route: readonly (readonly [number, number])[], _: unknown, time: number) {
      let used = 0;
      let travelled = 0;
      let next = START + ((time * 4) % SPACING);
      for (let i = 1; i < route.length && used < COUNT; i += 1) {
        const [ax, az] = route[i - 1];
        const [bx, bz] = route[i];
        const length = Math.hypot(bx - ax, bz - az);
        while (used < COUNT && next < travelled + length) {
          const t = (next - travelled) / length;
          dummy.position.set(ax + (bx - ax) * t, 0.24, az + (bz - az) * t);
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
