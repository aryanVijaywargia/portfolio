import type { Point2 } from "lib/boring/map/types";

export const closestOnSegment = (
  x: number,
  z: number,
  ax: number,
  az: number,
  bx: number,
  bz: number
) => {
  const dx = bx - ax;
  const dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9)));
  return { x: ax + dx * t, z: az + dz * t, t };
};

export const inPolygon = (x: number, z: number, polygon: readonly Point2[]) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

/** Smallest signed turn from `from` to `to`, in (-PI, PI]. */
export const angleDelta = (from: number, to: number) => {
  const delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) return delta - Math.PI * 2;
  if (delta <= -Math.PI) return delta + Math.PI * 2;
  return delta;
};

/** Arc-length parameterised line. Heading 0 faces +Z and grows towards +X. */
export class Polyline {
  readonly pts: readonly Point2[];
  readonly length: number;
  private readonly starts: number[] = [0];

  constructor(pts: readonly Point2[]) {
    this.pts = pts;
    for (let i = 1; i < pts.length; i += 1) {
      this.starts.push(
        this.starts[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
      );
    }
    this.length = this.starts[this.starts.length - 1];
  }

  /** Position and heading at distance `s`, clamped to the ends. */
  at(s: number) {
    const clamped = Math.max(0, Math.min(this.length, s));
    let low = 0;
    let high = this.pts.length - 2;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (this.starts[middle] <= clamped) low = middle;
      else high = middle - 1;
    }
    const a = this.pts[low];
    const b = this.pts[low + 1];
    const span = this.starts[low + 1] - this.starts[low] || 1e-9;
    const t = (clamped - this.starts[low]) / span;
    return {
      x: a[0] + (b[0] - a[0]) * t,
      z: a[1] + (b[1] - a[1]) * t,
      heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
    };
  }

  /** Nearest point on the line. */
  project(x: number, z: number) {
    let best = { s: 0, distance: Infinity, x: 0, z: 0, heading: 0 };
    for (let i = 1; i < this.pts.length; i += 1) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      const near = closestOnSegment(x, z, a[0], a[1], b[0], b[1]);
      const distance = Math.hypot(x - near.x, z - near.z);
      if (distance < best.distance) {
        best = {
          s: this.starts[i - 1] + near.t * (this.starts[i] - this.starts[i - 1]),
          distance,
          x: near.x,
          z: near.z,
          heading: Math.atan2(b[0] - a[0], b[1] - a[1]),
        };
      }
    }
    return best;
  }

  /** Points from `from` to `to`; reversed when `to` is smaller. */
  slice(from: number, to: number): Point2[] {
    const low = Math.min(from, to);
    const high = Math.max(from, to);
    const start = this.at(low);
    const end = this.at(high);
    const inner = this.pts.filter(
      (_, i) => this.starts[i] > low + 0.01 && this.starts[i] < high - 0.01
    );
    const result: Point2[] = [[start.x, start.z], ...inner, [end.x, end.z]];
    return from <= to ? result : result.reverse();
  }

  /** The same line moved `distance` to the left of its direction of travel. */
  offsetLeft(distance: number): Point2[] {
    return this.pts.map((p, i) => {
      const before = this.pts[Math.max(0, i - 1)];
      const after = this.pts[Math.min(this.pts.length - 1, i + 1)];
      const dx = after[0] - before[0];
      const dz = after[1] - before[1];
      const length = Math.hypot(dx, dz) || 1;
      return [p[0] + (dz / length) * distance, p[1] - (dx / length) * distance];
    });
  }
}

type Segment<T> = { ax: number; az: number; bx: number; bz: number; value: T };

/** Uniform grid of line segments for nearest-point queries. */
export class SegmentGrid<T> {
  readonly segments: Segment<T>[] = [];
  private readonly cells = new Map<number, Segment<T>[]>();

  constructor(private readonly size: number) {}

  insert(a: Point2, b: Point2, value: T) {
    const segment = { ax: a[0], az: a[1], bx: b[0], bz: b[1], value };
    this.segments.push(segment);
    const { size } = this;
    for (
      let i = Math.floor(Math.min(a[0], b[0]) / size);
      i <= Math.floor(Math.max(a[0], b[0]) / size);
      i += 1
    ) {
      for (
        let j = Math.floor(Math.min(a[1], b[1]) / size);
        j <= Math.floor(Math.max(a[1], b[1]) / size);
        j += 1
      ) {
        const key = this.key(i, j);
        const list = this.cells.get(key);
        if (list) list.push(segment);
        else this.cells.set(key, [segment]);
      }
    }
  }

  visit(
    x: number,
    z: number,
    r: number,
    visitor: (ax: number, az: number, bx: number, bz: number) => void
  ) {
    this.each(x, z, r, (s) => visitor(s.ax, s.az, s.bx, s.bz));
  }

  some(x: number, z: number, r: number, test: (value: T, distance: number) => boolean) {
    let found = false;
    this.each(x, z, r, (s) => {
      if (found) return;
      const near = closestOnSegment(x, z, s.ax, s.az, s.bx, s.bz);
      found = test(s.value, Math.hypot(x - near.x, z - near.z));
    });
    return found;
  }

  nearest(x: number, z: number, maxDistance: number) {
    let best: { value: T; distance: number; x: number; z: number } | null = null;
    // Grow the search so that close hits, the usual case, stay cheap.
    for (let r = Math.min(this.size, maxDistance); ; r = Math.min(r * 2, maxDistance)) {
      this.each(x, z, r, (s) => {
        const near = closestOnSegment(x, z, s.ax, s.az, s.bx, s.bz);
        const distance = Math.hypot(x - near.x, z - near.z);
        if (distance <= r && (!best || distance < best.distance)) {
          best = { value: s.value, distance, x: near.x, z: near.z };
        }
      });
      if (best || r >= maxDistance)
        return best as { value: T; distance: number; x: number; z: number } | null;
    }
  }

  private key(i: number, j: number) {
    return (i + 5000) * 10000 + (j + 5000);
  }

  private each(x: number, z: number, r: number, visitor: (segment: Segment<T>) => void) {
    const { size } = this;
    for (let i = Math.floor((x - r) / size); i <= Math.floor((x + r) / size); i += 1) {
      for (let j = Math.floor((z - r) / size); j <= Math.floor((z + r) / size); j += 1) {
        this.cells.get(this.key(i, j))?.forEach(visitor);
      }
    }
  }
}
