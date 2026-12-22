import * as THREE from "three";

/** Fixed 17:10 late-afternoon palette. Keep in step with docs/boring. */
export const PALETTE = {
  ink: "#17181d",
  paper: "#f5ecd7",
  mustard: "#e9b949",
  coral: "#df604f",
  lake: "#4fa3a3",
  lakeDeep: "#2f7f8a",
  green: "#7c9a5a",
  leaf: "#5f8546",
  leafDark: "#456a3c",
  trunk: "#6d4735",
  ground: "#cdb98f",
  sidewalk: "#d9cdb4",
  kerbLight: "#f1ead9",
  asphalt: "#4a4a52",
  asphaltOld: "#5a5455",
  sky: "#f0b27e",
  haze: "#efc596",
} as const;

let gradient: THREE.DataTexture | null = null;

/** Three hard light bands, shared by every toon material. */
export const toonGradient = () => {
  if (!gradient) {
    gradient = new THREE.DataTexture(new Uint8Array([120, 195, 255]), 3, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.needsUpdate = true;
  }
  return gradient;
};

/** One vertex-coloured material covers most of the city, so batches merge freely. */
export const toonMaterial = (options: THREE.MeshToonMaterialParameters = {}) =>
  new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient(), ...options });

export const inkMaterial = () =>
  new THREE.MeshBasicMaterial({ color: PALETTE.ink, side: THREE.BackSide });

export type Transform = {
  at?: [number, number, number];
  /** Euler angles in radians, XYZ order. */
  rotate?: [number, number, number];
  scale?: [number, number, number];
};

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();

/**
 * Collects coloured primitives into one geometry, and an ink hull to match. Draw the hull with
 * `inkMaterial()`: its faces point away from the camera, so only the silhouette shows.
 */
export class ToonBuilder {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private hull: number[] = [];
  private origin = new THREE.Matrix4();

  /** Places everything added afterwards relative to this transform. */
  setOrigin(x = 0, y = 0, z = 0, heading = 0) {
    this.origin.makeRotationY(heading).setPosition(x, y, z);
    return this;
  }

  /** `outline` is the ink thickness in metres; 0 leaves the part without a hull. */
  add(source: THREE.BufferGeometry, color: string, transform: Transform = {}, outline = 0.05) {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    euler.set(...(transform.rotate ?? [0, 0, 0]));
    matrix.compose(
      new THREE.Vector3(...(transform.at ?? [0, 0, 0])),
      quaternion.setFromEuler(euler),
      new THREE.Vector3(...(transform.scale ?? [1, 1, 1]))
    );
    geometry.applyMatrix4(matrix.premultiply(this.origin));
    const points = geometry.getAttribute("position").array;
    const normals = geometry.getAttribute("normal").array;
    const tint = new THREE.Color(color);
    for (let i = 0; i < points.length; i += 3) {
      this.position.push(points[i], points[i + 1], points[i + 2]);
      this.normal.push(normals[i], normals[i + 1], normals[i + 2]);
      this.color.push(tint.r, tint.g, tint.b);
    }
    if (outline > 0) this.addHull(points, normals, outline);
    geometry.dispose();
    source.dispose();
    return this;
  }

  box(size: [number, number, number], color: string, transform?: Transform, outline?: number) {
    return this.add(new THREE.BoxGeometry(...size), color, transform, outline);
  }

  cylinder(
    top: number,
    bottom: number,
    height: number,
    sides: number,
    color: string,
    transform?: Transform,
    outline?: number
  ) {
    return this.add(
      new THREE.CylinderGeometry(top, bottom, height, sides),
      color,
      transform,
      outline
    );
  }

  dome(radius: number, color: string, transform?: Transform, outline?: number) {
    const geometry = new THREE.SphereGeometry(radius, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2);
    return this.add(geometry, color, transform, outline);
  }

  sphere(radius: number, color: string, transform?: Transform, outline?: number) {
    return this.add(new THREE.IcosahedronGeometry(radius, 1), color, transform, outline);
  }

  build() {
    const fill = new THREE.BufferGeometry();
    fill.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    fill.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    fill.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    const ink = new THREE.BufferGeometry();
    ink.setAttribute("position", new THREE.Float32BufferAttribute(this.hull, 3));
    fill.computeBoundingSphere();
    ink.computeBoundingSphere();
    return { fill, ink };
  }

  /** Moves each corner along the average of its face normals, so the hull stays closed. */
  private addHull(points: ArrayLike<number>, normals: ArrayLike<number>, thickness: number) {
    const corners = new Map<string, THREE.Vector3>();
    const seen = new Set<string>();
    const key = (i: number) =>
      `${points[i].toFixed(3)},${points[i + 1].toFixed(3)},${points[i + 2].toFixed(3)}`;
    for (let i = 0; i < points.length; i += 3) {
      const corner = key(i);
      const face = `${corner}|${normals[i].toFixed(2)},${normals[i + 1].toFixed(2)},${normals[
        i + 2
      ].toFixed(2)}`;
      if (seen.has(face)) continue;
      seen.add(face);
      const sum = corners.get(corner) ?? new THREE.Vector3();
      sum.add(new THREE.Vector3(normals[i], normals[i + 1], normals[i + 2]));
      corners.set(corner, sum);
    }
    corners.forEach((sum) => sum.normalize());
    for (let i = 0; i < points.length; i += 3) {
      const offset = corners.get(key(i))!;
      this.hull.push(
        points[i] + offset.x * thickness,
        points[i + 1] + offset.y * thickness,
        points[i + 2] + offset.z * thickness
      );
    }
  }
}
