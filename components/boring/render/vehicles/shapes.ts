import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

/** Distance to a surface: negative inside, positive outside. */
export type Field = (x: number, y: number, z: number) => number;

/** A box with rounded edges. `warp` bends space first, to taper or slope it. */
export const roundBox = (
  [cx, cy, cz]: Vec3,
  [hx, hy, hz]: Vec3,
  radius: number,
  warp?: (p: THREE.Vector3) => void
): Field => {
  const p = new THREE.Vector3();
  return (x, y, z) => {
    p.set(x - cx, y - cy, z - cz);
    warp?.(p);
    const dx = Math.abs(p.x) - hx + radius;
    const dy = Math.abs(p.y) - hy + radius;
    const dz = Math.abs(p.z) - hz + radius;
    const outside = Math.hypot(Math.max(dx, 0), Math.max(dy, 0), Math.max(dz, 0));
    return outside + Math.min(Math.max(dx, dy, dz), 0) - radius;
  };
};

/** Melts two solids together over `soft` metres. */
export const join =
  (a: Field, b: Field, soft: number): Field =>
  (x, y, z) => {
    const [da, db] = [a(x, y, z), b(x, y, z)];
    const h = Math.max(soft - Math.abs(da - db), 0) / soft;
    return Math.min(da, db) - (h * h * soft) / 4;
  };

/** Cuts round openings for wheels whose axles run sideways. */
export const wheelArches =
  (body: Field, axles: { y: number; z: number; radius: number }[]): Field =>
  (x, y, z) =>
    axles.reduce(
      (d, axle) => Math.max(d, axle.radius - Math.hypot(y - axle.y, z - axle.z)),
      body(x, y, z)
    );

/** Share of the usual steps that shapes take while a simpler model is drawn. */
let share = 1;
export const sketch = <T>(draw: () => T) => {
  share = 0.45;
  try {
    return draw();
  } finally {
    share = 1;
  }
};
export const sketching = () => share < 1;
/** The number of steps for the model being drawn, and never under `least` for a simpler one. */
export const fewer = (steps: number, least = 1) =>
  sketching() ? Math.max(Math.min(steps, least), Math.round(steps * share)) : steps;
/** Coarse faces cut corners, so what lies on them needs more room. */
const SKETCH_LIFT = 0.018;

const FAR = 8;
/** How far a ray from inside travels before it leaves the solid. */
const leave = (field: Field, from: THREE.Vector3, way: THREE.Vector3) => {
  if (field(from.x, from.y, from.z) > 0) return 0;
  let low = 0;
  let high = 0.02;
  while (
    high < FAR &&
    field(from.x + way.x * high, from.y + way.y * high, from.z + way.z * high) < 0
  ) {
    low = high;
    high += 0.02;
  }
  for (let i = 0; i < 12; i += 1) {
    const middle = (low + high) / 2;
    const inside =
      field(from.x + way.x * middle, from.y + way.y * middle, from.z + way.z * middle) < 0;
    if (inside) low = middle;
    else high = middle;
  }
  return low;
};

const slope = (field: Field, p: THREE.Vector3) => {
  const e = 0.004;
  return new THREE.Vector3(
    field(p.x + e, p.y, p.z) - field(p.x - e, p.y, p.z),
    field(p.x, p.y + e, p.z) - field(p.x, p.y - e, p.z),
    field(p.x, p.y, p.z + e) - field(p.x, p.y, p.z - e)
  ).normalize();
};

/** Joins rows of points into triangles that face along their normals. */
const mesh = (rows: THREE.Vector3[][], normals: THREE.Vector3[][], both = false) => {
  const position: number[] = [];
  const normal: number[] = [];
  const triangle = (corners: [number, number][], sign: number) => {
    corners.forEach(([j, i]) => {
      const n = normals[j][i];
      position.push(...rows[j][i].toArray());
      normal.push(n.x * sign, n.y * sign, n.z * sign);
    });
  };
  const edgeA = new THREE.Vector3();
  const edgeB = new THREE.Vector3();
  const face = (corners: [number, number][]) => {
    const [p, q, r] = corners.map(([j, i]) => rows[j][i]);
    edgeA.subVectors(q, p).cross(edgeB.subVectors(r, p));
    // Grid points that missed the solid are not numbers, and neither is their area.
    if (!(edgeA.lengthSq() > 1e-14)) return;
    const facing = corners.reduce((sum, [j, i]) => sum + edgeA.dot(normals[j][i]), 0);
    const front = facing > 0 ? corners : [corners[0], corners[2], corners[1]];
    triangle(front, 1);
    if (both) triangle([front[0], front[2], front[1]], -1);
  };
  for (let j = 0; j < rows.length - 1; j += 1) {
    for (let i = 0; i < rows[j].length - 1; i += 1) {
      face([
        [j, i],
        [j + 1, i],
        [j, i + 1],
      ]);
      face([
        [j, i + 1],
        [j + 1, i],
        [j + 1, i + 1],
      ]);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  return geometry;
};

const span = (from: number, to: number, steps: number) =>
  Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps);

type HullOptions = {
  /** A point on the lengthwise axis, inside the solid. */
  axis: Vec3;
  /** Steps along and around. */
  steps: [number, number];
  /** Share of the way round to draw, in turns from +X over the top. */
  arc?: [number, number];
  /** Part of the length to draw, in metres. */
  length?: [number, number];
  both?: boolean;
};

/** Skins a solid with rays from its lengthwise axis. */
export const hull = (field: Field, { axis, steps, arc = [0, 1], length, both }: HullOptions) => {
  const along = fewer(steps[0], length ? 1 : 3);
  const around = fewer(steps[1], 6);
  const from = new THREE.Vector3(...axis);
  const way = new THREE.Vector3(0, 0, 1);
  const front = axis[2] + leave(field, from, way);
  const back = axis[2] - leave(field, from, way.set(0, 0, -1));
  const [start, end] = length ?? [back, front];
  const rows: THREE.Vector3[][] = [];
  const normals: THREE.Vector3[][] = [];
  span(0, 1, along).forEach((t, j) => {
    // Stations crowd towards rounded ends.
    const eased = length ? t : t * 0.45 + (0.5 - 0.5 * Math.cos(Math.PI * t)) * 0.55;
    const z = start + (end - start) * eased;
    const closed = !length && (j === 0 || j === along);
    from.set(axis[0], axis[1], z);
    const row = span(arc[0], arc[1], around).map((turn) => {
      const angle = turn * Math.PI * 2;
      way.set(Math.cos(angle), Math.sin(angle), 0);
      return from.clone().addScaledVector(way, closed ? 0 : leave(field, from, way));
    });
    rows.push(row);
    normals.push(row.map((p) => (closed ? new THREE.Vector3(0, 0, j ? 1 : -1) : slope(field, p))));
  });
  return mesh(rows, normals, both);
};

type Facing = "left" | "right" | "front" | "back" | "top";
type PanelOptions = {
  facing: Facing;
  /** Ranges across the panel: lengthwise or sideways first, then height (or length for `top`). */
  u: [number, number];
  v: [number, number];
  steps?: [number, number];
  /** Height above the solid's surface. */
  lift?: number;
  /** Moves the grid before it is projected, to slant edges. */
  skew?: (u: number, v: number) => [number, number];
  both?: boolean;
};

/** A patch that hugs a solid: windows, door gaps, lamps and trim. */
export const panel = (field: Field, options: PanelOptions) => {
  const { facing, u, v, steps = [6, 4], lift = 0.004, skew, both } = options;
  const inwards = {
    left: new THREE.Vector3(1, 0, 0),
    right: new THREE.Vector3(-1, 0, 0),
    front: new THREE.Vector3(0, 0, 1),
    back: new THREE.Vector3(0, 0, -1),
    top: new THREE.Vector3(0, 1, 0),
  }[facing];
  const rows = span(v[0], v[1], fewer(steps[1], 4)).map((b0) =>
    span(u[0], u[1], fewer(steps[0], 3)).map((a0) => {
      const [a, b] = skew?.(a0, b0) ?? [a0, b0];
      const from =
        facing === "top"
          ? new THREE.Vector3(a, 0, b)
          : inwards.x
          ? new THREE.Vector3(0, b, a)
          : new THREE.Vector3(a, b, 0);
      // Marches in from outside, so hollows between the middle and the surface do not matter.
      let far = 7;
      const at = (d: number) =>
        field(from.x + inwards.x * d, from.y + inwards.y * d, from.z + inwards.z * d);
      while (far > -3 && at(far) > 0) far -= 0.02;
      if (far <= -3) return from.setScalar(NaN);
      let [low, high] = [far, far + 0.02];
      for (let i = 0; i < 12; i += 1) {
        const middle = (low + high) / 2;
        if (at(middle) < 0) low = middle;
        else high = middle;
      }
      return from.addScaledVector(inwards, low);
    })
  );
  const normals = rows.map((row) => row.map((p) => slope(field, p)));
  const height = lift && sketching() ? lift + SKETCH_LIFT : lift;
  rows.forEach((row, j) => row.forEach((p, i) => p.addScaledVector(normals[j][i], height)));
  return mesh(rows, normals, both);
};

/** A smooth lump of a solid, skinned from its middle. */
export const lump = (field: Field, at: Vec3, steps: [number, number] = [10, 14]) =>
  hull(field, { axis: at, steps });

/** A round bar through points, bent smoothly. */
export const pipe = (points: Vec3[], radius: number, steps = 1, sides = 7) => {
  const spots = points.map((p) => new THREE.Vector3(...p));
  const path =
    spots.length === 2
      ? new THREE.LineCurve3(spots[0], spots[1])
      : new THREE.CatmullRomCurve3(spots, false, "centripetal");
  return new THREE.TubeGeometry(path, fewer(steps, 3), radius, fewer(sides, 3));
};
