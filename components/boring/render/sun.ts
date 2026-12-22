import * as THREE from "three";

/** Towards the sun: 22° up, over the Upper Lake when seen from the overlook. */
export const SUN = new THREE.Vector3(
  -0.58 * Math.cos(0.384),
  Math.sin(0.384),
  0.81 * Math.cos(0.384)
).normalize();
