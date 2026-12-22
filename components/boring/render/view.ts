import * as THREE from "three";

import { SUN } from "./sun";

/** Metres a shadow runs over level ground for every metre of height. */
const STRETCH = Math.hypot(SUN.x, SUN.z) / SUN.y;
const [AWAY_X, AWAY_Z] = [SUN.x, SUN.z].map((part) => -part / Math.hypot(SUN.x, SUN.z));

/** Metres around the camera that other vehicles are kept out of. */
const CLOSE = 0.9;

const sphere = new THREE.Sphere();
const projection = new THREE.Matrix4();

/**
 * What the current frame can see. The atmosphere sets it first in every frame; the city and
 * everything that moves then leave out what would not show.
 */
class View {
  private readonly eye = new THREE.Vector3();
  private readonly frustum = new THREE.Frustum();
  private light: THREE.Frustum | null = null;
  /** Share of the sun that buildings and trees let through at a point. The city provides it. */
  openSun: (x: number, y: number, z: number) => number = () => 1;

  /** `light` is what the shadow map covers, or null when there is none. */
  set(camera: THREE.Camera, light: THREE.Frustum | null) {
    this.eye.setFromMatrixPosition(camera.matrixWorld);
    projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(projection);
    this.light = light;
  }

  /** Metres from the camera, over the ground. */
  distance(x: number, z: number) {
    return Math.hypot(x - this.eye.x, z - this.eye.z);
  }

  /** Whether the camera is in, or right up against, a block that would fill the picture. */
  blockedBy(x: number, z: number, heading: number, width: number, height: number, length: number) {
    const [dx, dz] = [this.eye.x - x, this.eye.z - z];
    const along = dx * Math.sin(heading) + dz * Math.cos(heading);
    const across = dx * Math.cos(heading) - dz * Math.sin(heading);
    return (
      this.eye.y < height + CLOSE &&
      Math.abs(along) < length / 2 + CLOSE &&
      Math.abs(across) < width / 2 + CLOSE
    );
  }

  /** Whether something `height` tall and `radius` wide standing at a point is on screen. */
  shows(x: number, y: number, z: number, height: number, radius: number) {
    sphere.center.set(x, y + height / 2, z);
    sphere.radius = height / 2 + radius;
    return this.frustum.intersectsSphere(sphere);
  }

  /** Whether the same thing throws a shadow that is on screen. */
  casts(x: number, y: number, z: number, height: number, radius: number) {
    if (!this.light) return false;
    sphere.center.set(x, y + height / 2, z);
    sphere.radius = height / 2 + radius;
    if (!this.light.intersectsSphere(sphere)) return false;
    const reach = (height * STRETCH) / 2;
    sphere.center.x += AWAY_X * reach;
    sphere.center.z += AWAY_Z * reach;
    sphere.radius += reach;
    return this.frustum.intersectsSphere(sphere);
  }

  /** Whether a block throws a shadow on screen. `swept` is the block and its shadow. */
  blockCasts(block: THREE.Box3, swept: THREE.Box3) {
    return Boolean(this.light?.intersectsBox(block)) && this.frustum.intersectsBox(swept);
  }
}

export const view = new View();

/** The room a block takes up together with the shadow it throws on the ground. */
export const sweptBox = (block: THREE.Box3) => {
  const reach = block.max.y * STRETCH;
  const shadow = block.clone().translate(new THREE.Vector3(AWAY_X * reach, 0, AWAY_Z * reach));
  return shadow.union(block);
};

/** How finely someone or something is modelled. */
export type Detail = "full" | "low" | "far";
const FULL = 18;
const LOW = 40;
/** Nobody flickers between two models while they keep their distance. */
const SLACK = 3;

export const detailAt = (distance: number, before: Detail): Detail => {
  if (distance < FULL + (before === "full" ? SLACK : 0)) return "full";
  return distance < LOW + (before === "far" ? 0 : SLACK) ? "low" : "far";
};

/** Casts shadows from one run of the geometry only, whatever part of it is on show. */
export const castPart = (mesh: THREE.Mesh, start: number, count: number) => {
  mesh.castShadow = true;
  const { geometry } = mesh;
  const { drawRange } = geometry;
  // The shadow pass comes first in a frame, so it has to put the range back.
  let shown = { ...drawRange };
  mesh.onBeforeShadow = () => {
    shown = { ...drawRange };
    geometry.setDrawRange(start, count);
  };
  mesh.onAfterShadow = () => geometry.setDrawRange(shown.start, shown.count);
};

/** Hides a mesh from everything but the shadow pass. `show` sets how many instances it draws. */
export const castOnly = (mesh: THREE.Mesh, count: () => number, show: (count: number) => void) => {
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => show(count());
  mesh.onAfterShadow = () => show(0);
  show(0);
};
