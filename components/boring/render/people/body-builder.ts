import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { boneIndex, limb, REST, type Bone, type Side } from "./skeleton";

/** Colours that differ from person to person. Anything else is a fixed hex colour. */
export const TINTS = ["main", "second", "skin", "hair", "legs", "shoes"] as const;
export type Tint = typeof TINTS[number] | `#${string}`;
/** Which small-scale relief the shader adds. */
export const RELIEF = { none: 0, cloth: 1, hair: 2 } as const;

export type Weights = (x: number, y: number, z: number) => [Bone, number][];

/** Height, half width, depth to the front, depth to the back, then the centre's x and z. */
export type Ring = [number, number, number, number, number?, number?];

type SheetOptions = {
  tint: Tint;
  weights: Weights;
  /** Darkens folds and hidden places. */
  shade?: (x: number, y: number, z: number) => number;
  roughness?: number;
  relief?: keyof typeof RELIEF;
  /** How far this part swells with the person's build, 0 to 1. */
  girth?: number;
};

export type TubeOptions = SheetOptions & {
  around: number;
  along: number;
  /** 1 is an ellipse; larger is squarer. */
  square?: number;
  /** Extra radius at an angle and a position along the tube, 0 to 1. Angle 0 is +X, then +Z. */
  bulge?: (angle: number, t: number, y: number) => number;
  /** Moves the finished point, for parts that do not stand upright. */
  place?: (point: THREE.Vector3) => void;
};

const catmull = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

const ringAt = (rings: Ring[], t: number) => {
  const spot = t * (rings.length - 1);
  const i = Math.min(rings.length - 2, Math.floor(spot));
  const pick = (index: number) => rings[Math.max(0, Math.min(rings.length - 1, index))];
  return Array.from({ length: 6 }, (_, k) => {
    const value = (index: number) => pick(index)[k] ?? 0;
    return catmull(value(i - 1), value(i), value(i + 1), value(i + 2), spot - i);
  });
};

export const smooth = (from: number, to: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** How far a body is simplified for the distance. */
export type Cut = {
  /** Share of the usual number of steps around and along each part. */
  share: number;
  /** Fewer corners make a part look thinner; true widens it again by as much. */
  widen: boolean;
};
const WHOLE: Cut = { share: 1, widen: false };
/** Simplified bodies leave out parts smaller than this, such as fingers and eyes. */
const SMALLEST = 0.1;

/** Width of a polygon seen from all sides, as a share of its circle's. */
const girthOf = (corners: number) => (corners * Math.sin(Math.PI / corners)) / Math.PI;

const box = new THREE.Box3();
const extent = new THREE.Vector3();

/** Merges smooth, skinned surfaces into one indexed geometry. */
export class BodyBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly color: number[] = [];
  private readonly surface: number[] = [];
  private readonly dress: number[] = [];
  private readonly bones: number[] = [];
  private readonly blend: number[] = [];
  private readonly index: number[] = [];

  constructor(private readonly cut = WHOLE) {}

  /** A closed tube through the rings, smoothed along its length. */
  tube(rings: Ring[], options: TubeOptions) {
    const { square = 1, bulge, place } = options;
    const { share, widen } = this.cut;
    const fewer = (steps: number, least: number) =>
      share < 1 ? Math.max(Math.min(steps, least), Math.round(steps * share)) : steps;
    const around = fewer(options.around, 4);
    const along = fewer(options.along, 3);
    const swell = widen ? girthOf(options.around) / girthOf(around) : 1;
    const rows: THREE.Vector3[][] = [];
    for (let j = 0; j <= along; j += 1) {
      const t = j / along;
      const [y, wide, front, back, x, z] = ringAt(rings, t);
      const row: THREE.Vector3[] = [];
      for (let i = 0; i < around; i += 1) {
        const angle = (i / around) * Math.PI * 2;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        const extra = bulge?.(angle, t, y) ?? 0;
        const point = new THREE.Vector3(
          x + Math.sign(cos) * Math.abs(cos) ** (1 / square) * (Math.max(0, wide) + extra) * swell,
          y,
          z +
            Math.sign(sin) *
              Math.abs(sin) ** (1 / square) *
              (Math.max(0, sin > 0 ? front : back) + extra) *
              swell
        );
        place?.(point);
        row.push(point);
      }
      rows.push(row);
    }
    if (share < 1) {
      const { x, y, z } = box.setFromPoints(rows.flat()).getSize(extent);
      if (Math.max(x, y, z) < SMALLEST) return this;
    }
    return this.sheet(rows, options);
  }

  /** An ellipsoid. */
  ball(at: Vec3, radii: Vec3, around: number, along: number, options: SheetOptions) {
    const rings: Ring[] = Array.from({ length: along + 1 }, (_, i) => {
      const angle = (i / along - 0.5) * Math.PI;
      const flat = Math.cos(angle);
      return [
        at[1] + Math.sin(angle) * radii[1],
        radii[0] * flat,
        radii[2] * flat,
        radii[2] * flat,
        at[0],
        at[2],
      ];
    });
    return this.tube(rings, { ...options, around, along });
  }

  /** Rows of points that close on themselves sideways. Normals point away from the row centres. */
  private sheet(rows: THREE.Vector3[][], options: SheetOptions) {
    const width = rows[0].length;
    const base = this.position.length / 3;
    const faces: number[] = [];
    const flat = rows.flat();
    for (let j = 0; j < rows.length - 1; j += 1) {
      for (let i = 0; i < width; i += 1) {
        const [a, b] = [j * width + i, j * width + ((i + 1) % width)];
        const [c, d] = [a + width, b + width];
        [
          [a, c, b],
          [b, c, d],
        ].forEach((face) => {
          const [p, q, r] = face.map((k) => flat[k]);
          const area = q.clone().sub(p).cross(r.clone().sub(p)).lengthSq();
          if (area > 1e-14) faces.push(...face);
        });
      }
    }
    const normals = flat.map(() => new THREE.Vector3());
    for (let f = 0; f < faces.length; f += 3) {
      const [p, q, r] = [flat[faces[f]], flat[faces[f + 1]], flat[faces[f + 2]]];
      const face = q.clone().sub(p).cross(r.clone().sub(p));
      [0, 1, 2].forEach((k) => normals[faces[f + k]].add(face));
    }
    // A row squeezed into one point shares one normal.
    let facing = 0;
    rows.forEach((row, j) => {
      const centre = row.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(width);
      const own = normals.slice(j * width, (j + 1) * width);
      if (row.every((p) => p.distanceToSquared(centre) < 1e-10)) {
        const sum = own.reduce((total, n) => total.add(n), new THREE.Vector3());
        own.forEach((n) => n.copy(sum));
        return;
      }
      own.forEach((n, i) => (facing += n.dot(row[i].clone().sub(centre))));
    });
    const sign = facing < 0 ? -1 : 1;

    const { tint, weights, shade, roughness = 0.88, relief = "none", girth = 0 } = options;
    const slot = TINTS.indexOf(tint as typeof TINTS[number]);
    const color = new THREE.Color(slot < 0 ? tint : "#ffffff");
    flat.forEach((p, i) => {
      const n = normals[i].multiplyScalar(sign).normalize();
      this.position.push(p.x, p.y, p.z);
      this.normal.push(n.x, n.y, n.z);
      const dark = shade?.(p.x, p.y, p.z) ?? 1;
      this.color.push(color.r * dark, color.g * dark, color.b * dark);
      this.surface.push(roughness, 0);
      this.dress.push(slot < 0 ? TINTS.length : slot, girth, RELIEF[relief]);
      const held = weights(p.x, p.y, p.z)
        .filter(([, weight]) => weight > 0.004)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const total = held.reduce((sum, [, weight]) => sum + weight, 0);
      for (let k = 0; k < 4; k += 1) {
        this.bones.push(held[k] ? boneIndex[held[k][0]] : 0);
        this.blend.push(held[k] ? held[k][1] / total : 0);
      }
    });
    for (let f = 0; f < faces.length; f += 3) {
      const [p, q, r] = faces.slice(f, f + 3).map((k) => k + base);
      this.index.push(...(sign > 0 ? [p, q, r] : [p, r, q]));
    }
    return this;
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    set("position", this.position, 3);
    set("normal", this.normal, 3);
    set("color", this.color, 3);
    set("surface", this.surface, 2);
    set("dress", this.dress, 3);
    set("bones", this.bones, 4);
    set("blend", this.blend, 4);
    geometry.setIndex(this.index);
    return geometry;
  }
}

// How surfaces follow the bones.

export const rigid =
  (bone: Bone): Weights =>
  () =>
    [[bone, 1]];

export const torso: Weights = (_, y) => {
  const spine = smooth(0.95, 1.1, y);
  const chest = smooth(1.1, 1.26, y);
  const neck = smooth(1.41, 1.5, y);
  return [
    ["hips", 1 - spine],
    ["spine", spine - chest],
    ["chest", chest - neck],
    ["neck", neck],
  ];
};

export const throat: Weights = (_, y) => {
  const neck = smooth(1.4, 1.45, y);
  const head = smooth(1.46, 1.54, y);
  return [
    ["chest", 1 - neck],
    ["neck", neck - head],
    ["head", head],
  ];
};

export const arm = (side: Side): Weights => {
  const elbow = REST.forearmL[1];
  return (_, y) => {
    const lower = 1 - smooth(elbow - 0.05, elbow + 0.05, y);
    return [
      [limb("upperArm", side), 1 - lower],
      [limb("forearm", side), lower],
    ];
  };
};

export const leg = (side: Side): Weights => {
  const knee = REST.shinL[1];
  return (_, y) => {
    const hips = smooth(0.86, 0.98, y) * 0.6;
    const lower = 1 - smooth(knee - 0.06, knee + 0.06, y);
    return [
      ["hips", hips],
      [limb("thigh", side), 1 - hips - lower],
      [limb("shin", side), lower],
    ];
  };
};

export const shoe =
  (side: Side): Weights =>
  (_x, _y, z) => {
    const toes = smooth(0.09, 0.15, z);
    return [
      [limb("foot", side), 1 - toes],
      [limb("toes", side), toes],
    ];
  };

/** Cloth hanging from the waist: each side follows its own leg, more so towards the hem. */
export const skirt: Weights = (x, y, z) => {
  if (y > 0.97) return torso(x, y, z);
  const left = smooth(-0.13, 0.13, x);
  const hang = (1 - smooth(0.62, 0.97, y)) * 0.92;
  const low = (1 - smooth(0.3, 0.6, y)) * 0.8;
  return [
    ["hips", 1 - hang],
    ["thighL", hang * left * (1 - low)],
    ["thighR", hang * (1 - left) * (1 - low)],
    ["shinL", hang * left * low],
    ["shinR", hang * (1 - left) * low],
  ];
};
