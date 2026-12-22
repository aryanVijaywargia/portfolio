import type { Point2 } from "lib/boring/map/types";
import { angleDelta } from "lib/boring/world/geometry";

export type TrackPose = { x: number; z: number; heading: number };

const SIDE_GRIP = 3.4;
const SLOWEST_BEND = 2.6;
/** Deceleration, m/s², that bend limits assume. */
const EASE = 3;

/** Evenly resampled drive line with constant-time lookup and a speed limit for its bends. */
export class Track {
  readonly length: number;
  readonly step: number;
  readonly tightest: number;
  private readonly count: number;
  private readonly xs: Float64Array;
  private readonly zs: Float64Array;
  /** Unwrapped, so neighbours can be blended directly. */
  private readonly headings: Float64Array;
  private readonly limits: Float64Array;

  /** `ends` gives exact end headings, so that joined tracks meet without a kink. */
  constructor(points: readonly Point2[], ends?: { from: number; to: number }) {
    const even = resample(points, 1);
    const count = even.length;
    this.count = count;
    this.xs = Float64Array.from(even, (p) => p[0]);
    this.zs = Float64Array.from(even, (p) => p[1]);
    this.headings = new Float64Array(count);
    this.limits = new Float64Array(count);
    let length = 0;
    for (let i = 1; i < count; i += 1) {
      length += Math.hypot(even[i][0] - even[i - 1][0], even[i][1] - even[i - 1][1]);
    }
    this.length = length;
    this.step = length / (count - 1);
    for (let i = 0; i < count; i += 1) {
      const a = even[Math.max(0, i - 1)];
      const b = even[Math.min(count - 1, i + 1)];
      const chord = Math.atan2(b[0] - a[0], b[1] - a[1]);
      const heading = (i === 0 && ends?.from) || (i === count - 1 && ends?.to) || chord;
      const last = this.headings[i - 1] ?? heading;
      this.headings[i] = last + angleDelta(last, heading);
    }
    let tightest = Infinity;
    for (let i = 0; i < count; i += 1) {
      const radius = 1 / Math.max(1e-4, Math.abs(this.bendAt(i)));
      tightest = Math.min(tightest, radius);
      this.limits[i] = Math.max(SLOWEST_BEND, Math.sqrt(SIDE_GRIP * radius));
    }
    this.tightest = tightest;
    for (let i = count - 2; i >= 0; i -= 1) {
      const next = this.limits[i + 1];
      this.limits[i] = Math.min(this.limits[i], Math.sqrt(next * next + 2 * EASE * this.step));
    }
  }

  at(s: number, out: TrackPose) {
    const f = Math.max(0, Math.min(this.count - 1.000001, s / this.step));
    const i = Math.floor(f);
    const t = f - i;
    out.x = this.xs[i] + (this.xs[i + 1] - this.xs[i]) * t;
    out.z = this.zs[i] + (this.zs[i + 1] - this.zs[i]) * t;
    out.heading = this.headings[i] + (this.headings[i + 1] - this.headings[i]) * t;
    return out;
  }

  limitAt(s: number) {
    return this.limits[this.index(s)];
  }

  /** Signed, 1/m. Positive bends left. */
  curvature(s: number) {
    return this.bendAt(this.index(s));
  }

  project(x: number, z: number) {
    let best = 0;
    let distance = Infinity;
    for (let i = 0; i < this.count; i += 1) {
      const d = Math.hypot(this.xs[i] - x, this.zs[i] - z);
      if (d < distance) {
        distance = d;
        best = i;
      }
    }
    const h = this.headings[best];
    const along = (x - this.xs[best]) * Math.sin(h) + (z - this.zs[best]) * Math.cos(h);
    return { s: Math.max(0, Math.min(this.length, best * this.step + along)), distance };
  }

  private index(s: number) {
    return Math.max(0, Math.min(this.count - 1, Math.round(s / this.step)));
  }

  private bendAt(i: number) {
    const a = Math.max(0, i - 1);
    const b = Math.min(this.count - 1, i + 1);
    return (this.headings[b] - this.headings[a]) / ((b - a) * this.step);
  }
}

const resample = (points: readonly Point2[], spacing: number): Point2[] => {
  let length = 0;
  for (let i = 1; i < points.length; i += 1) {
    length += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  }
  const count = Math.max(4, Math.round(length / spacing) + 1);
  const gap = length / (count - 1);
  const out: Point2[] = [points[0]];
  let walked = 0;
  for (let i = 1; i < points.length; i += 1) {
    const [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    const span = Math.hypot(bx - ax, bz - az);
    while (out.length < count - 1 && out.length * gap <= walked + span) {
      const t = span ? (out.length * gap - walked) / span : 0;
      out.push([ax + (bx - ax) * t, az + (bz - az) * t]);
    }
    walked += span;
  }
  out.push(points[points.length - 1]);
  return out;
};

/** Moving average that narrows towards the ends, which stay put. */
const relax = (points: Point2[], reach: number, passes: number) => {
  let current = points;
  for (let pass = 0; pass < passes; pass += 1) {
    current = current.map((_, i) => {
      const r = Math.min(reach, i, current.length - 1 - i);
      let x = 0;
      let z = 0;
      for (let k = i - r; k <= i + r; k += 1) {
        x += current[k][0];
        z += current[k][1];
      }
      return [x / (2 * r + 1), z / (2 * r + 1)];
    });
  }
  return current;
};

/**
 * Drive line `offset` metres left of `centre`. Offsetting the raw map line folds back on itself
 * at sharp corners, so the corners are rounded first.
 */
export const laneTrack = (centre: readonly Point2[], offset: number) => {
  const smooth = relax(resample(centre, 1), 5, 3);
  const moved = smooth.map((p, i): Point2 => {
    const a = smooth[Math.max(0, i - 1)];
    const b = smooth[Math.min(smooth.length - 1, i + 1)];
    const span = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [p[0] + ((b[1] - a[1]) / span) * offset, p[1] - ((b[0] - a[0]) / span) * offset];
  });
  return new Track(relax(moved, 3, 2));
};

/** Cubic curve between two poses, close to a circular arc when one fits. */
export const curveTrack = (from: TrackPose, to: TrackPose) => {
  const chord = Math.hypot(to.x - from.x, to.z - from.z);
  const angle = Math.max(0.01, Math.abs(angleDelta(from.heading, to.heading)));
  const handle = ((4 / 3) * Math.tan(angle / 4) * chord) / (2 * Math.sin(angle / 2));
  const bx = from.x + Math.sin(from.heading) * handle;
  const bz = from.z + Math.cos(from.heading) * handle;
  const cx = to.x - Math.sin(to.heading) * handle;
  const cz = to.z - Math.cos(to.heading) * handle;
  const points: Point2[] = [];
  for (let i = 0; i <= 24; i += 1) {
    const t = i / 24;
    const u = 1 - t;
    const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    points.push([a * from.x + b * bx + c * cx + d * to.x, a * from.z + b * bz + c * cz + d * to.z]);
  }
  return new Track(points, { from: from.heading, to: to.heading });
};
