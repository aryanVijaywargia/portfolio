import * as THREE from "three";

/** Linear 0-255 channels, ready for a byte vertex attribute. */
export type Rgb = readonly [number, number, number];
export type Tint = string | Rgb;
/** Texture rectangle in the city atlas. */
export type Cell = readonly [u0: number, v0: number, u1: number, v1: number];
export type Point3 = readonly [number, number, number];

const cache = new Map<string, Rgb>();
const scratch = new THREE.Color();

export const rgb = (tint: Tint): Rgb => {
  if (typeof tint !== "string") return tint;
  let value = cache.get(tint);
  if (!value) {
    scratch.set(tint);
    value = [scratch.r * 255, scratch.g * 255, scratch.b * 255];
    cache.set(tint, value);
  }
  return value;
};

export const mix = (a: Tint, b: Tint, t: number): Rgb => {
  const p = rgb(a);
  const q = rgb(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
};

/** Below 1 darkens, above 1 lightens. */
export const shade = (tint: Tint, factor: number): Rgb => {
  const [r, g, b] = rgb(tint);
  return [Math.min(255, r * factor), Math.min(255, g * factor), Math.min(255, b * factor)];
};

/** Steps per metre for distances stored in a surface batch. */
export const ALONG = 32;

type Options = {
  yaw?: number;
  /** Colour of the upward face, when it differs. */
  top?: Tint;
};

/** Roughness, metalness, glow and how much weather clings to it, each 0 to 1. */
export type Finish = readonly [number, number, number, number];
type FinishName = "wall" | "clean" | "cloth" | "paint" | "steel" | "glass" | "lit" | "lamp";
export const FINISH: Record<FinishName, Finish> = {
  wall: [0.92, 0, 0, 1],
  clean: [0.8, 0, 0, 0.25],
  cloth: [0.95, 0, 0, 0.3],
  paint: [0.45, 0, 0, 0.5],
  steel: [0.38, 0.75, 0, 0.6],
  glass: [0.07, 0, 0, 0],
  /** Shop interiors with a lamp on. */
  lit: [0.9, 0, 0.3, 0],
  lamp: [0.5, 0, 1, 0],
};

/** A window, door or shopfront in a wall: `u` is its middle, `y` its foot, `deep` its recess. */
export type Hole = { u: number; y: number; w: number; h: number; deep: number };

/**
 * How a piece is used. "hull" and "skin" are drawn at any distance, "ledge" and "detail" only
 * nearby; "hull" and "ledge" cast shadows. The order is the order in the index buffer, so that
 * shadows, the far view and the near view are each one unbroken run of it.
 */
export type Part = "ledge" | "hull" | "skin" | "detail";
const PARTS: Part[] = ["ledge", "hull", "skin", "detail"];

/** Runs of the index buffer, as [start, count]. */
export type Runs = { shadow: [number, number]; far: [number, number] };

const icosphere = (detail: number) => {
  const source = new THREE.IcosahedronGeometry(1, detail).getAttribute("position").array;
  const points: number[] = [];
  const index: number[] = [];
  const seen = new Map<string, number>();
  for (let i = 0; i < source.length; i += 3) {
    const key = `${source[i].toFixed(3)},${source[i + 1].toFixed(3)},${source[i + 2].toFixed(3)}`;
    let at = seen.get(key);
    if (at === undefined) {
      at = points.length / 3;
      seen.set(key, at);
      points.push(source[i], source[i + 1], source[i + 2]);
    }
    index.push(at);
  }
  return { points, index };
};
const SPHERES = [icosphere(0), icosphere(1)];

/**
 * Appends primitives straight into typed arrays, so that a whole city block is one mesh. Much
 * faster than merging Three.js geometries.
 *
 * Coordinates are local to the current frame: +X is to the right when looking at the front, +Z
 * comes out of the front, `y` is the bottom of a shape.
 */
export class Batch {
  vertices = 0;
  /** Applies to everything drawn until it is set again. */
  finish: Finish = FINISH.wall;
  private part: Part = "hull";
  private readonly blank: readonly [number, number];
  private position = new Float32Array(3 * 2048);
  private normal = new Int8Array(4 * 2048);
  private color = new Uint8Array(4 * 2048);
  private uv = new Uint16Array(2 * 2048);
  private index = new Uint32Array(3 * 2048);
  private indices = 0;
  /** What each triangle is for, as a place in `PARTS`. */
  private parts = new Uint8Array(2048);
  private surface = new Uint8Array(4 * 2048);
  private ox = 0;
  private oy = 0;
  private oz = 0;
  private yaw = 0;
  private sin = 0;
  private cos = 1;

  /**
   * `blank` is the plain white spot of the atlas, used wherever no cell is given. Without it the
   * second texture channel carries surface data instead: see `SURFACE` and `ALONG`.
   */
  constructor(private readonly atlasBlank?: readonly [number, number]) {
    this.blank = atlasBlank ?? [0, 0];
  }

  frame(x: number, y: number, z: number, yaw: number) {
    this.ox = x;
    this.oy = y;
    this.oz = z;
    this.yaw = yaw;
    this.sin = Math.sin(yaw);
    this.cos = Math.cos(yaw);
    return this;
  }

  /** Everything `draw` adds is used as `part`. */
  as(part: Part, draw: () => void) {
    const { part: before } = this;
    this.part = part;
    draw();
    this.part = before;
  }

  /** Runs `draw` in a frame nested in the current one. */
  within(x: number, y: number, z: number, yaw: number, draw: () => void) {
    const { ox, oy, oz, yaw: before, sin, cos } = this;
    this.frame(ox + x * cos + z * sin, oy + y, oz - x * sin + z * cos, before + yaw);
    draw();
    this.frame(ox, oy, oz, before);
  }

  vertex(
    x: number,
    y: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    c: Rgb,
    u = this.blank[0],
    v = this.blank[1]
  ) {
    const i = this.vertices;
    if (i * 3 + 3 > this.position.length) {
      this.position = grow(this.position);
      this.normal = grow(this.normal);
      this.color = grow(this.color);
      this.uv = grow(this.uv);
      this.surface = grow(this.surface);
    }
    const { sin, cos } = this;
    this.position[i * 3] = this.ox + x * cos + z * sin;
    this.position[i * 3 + 1] = this.oy + y;
    this.position[i * 3 + 2] = this.oz - x * sin + z * cos;
    this.normal[i * 4] = (nx * cos + nz * sin) * 127;
    this.normal[i * 4 + 1] = ny * 127;
    this.normal[i * 4 + 2] = (-nx * sin + nz * cos) * 127;
    this.color[i * 4] = c[0];
    this.color[i * 4 + 1] = c[1];
    this.color[i * 4 + 2] = c[2];
    this.color[i * 4 + 3] = 255;
    this.uv[i * 2] = this.atlasBlank ? u * 65535 : u;
    this.uv[i * 2 + 1] = this.atlasBlank ? v * 65535 : v * ALONG;
    for (let k = 0; k < 4; k += 1) this.surface[i * 4 + k] = this.finish[k] * 255;
    this.vertices = i + 1;
    return i;
  }

  tri(a: number, b: number, c: number) {
    if (this.indices + 3 > this.index.length) {
      this.index = grow(this.index);
      this.parts = grow(this.parts);
    }
    this.parts[this.indices / 3] = PARTS.indexOf(this.part);
    this.index[this.indices] = a;
    this.index[this.indices + 1] = b;
    this.index[this.indices + 2] = c;
    this.indices += 3;
  }

  /** Four corners, counter-clockwise from the lit side; the first is the cell's lower left. */
  quad(a: Point3, b: Point3, c: Point3, d: Point3, tint: Tint, cell?: Cell) {
    const px = c[0] - a[0];
    const py = c[1] - a[1];
    const pz = c[2] - a[2];
    const qx = d[0] - b[0];
    const qy = d[1] - b[1];
    const qz = d[2] - b[2];
    let nx = py * qz - pz * qy;
    let ny = pz * qx - px * qz;
    let nz = px * qy - py * qx;
    const length = Math.hypot(nx, ny, nz) || 1;
    nx /= length;
    ny /= length;
    nz /= length;
    const color = rgb(tint);
    const [bu, bv] = this.blank;
    const i = this.vertex(a[0], a[1], a[2], nx, ny, nz, color, cell?.[0] ?? bu, cell?.[1] ?? bv);
    this.vertex(b[0], b[1], b[2], nx, ny, nz, color, cell?.[2] ?? bu, cell?.[1] ?? bv);
    this.vertex(c[0], c[1], c[2], nx, ny, nz, color, cell?.[2] ?? bu, cell?.[3] ?? bv);
    this.vertex(d[0], d[1], d[2], nx, ny, nz, color, cell?.[0] ?? bu, cell?.[3] ?? bv);
    this.tri(i, i + 1, i + 2);
    this.tri(i, i + 2, i + 3);
  }

  /** Flat rectangle facing up. */
  mat(x: number, y: number, z: number, w: number, d: number, tint: Tint, cell?: Cell) {
    const r = w / 2;
    const f = d / 2;
    this.quad(
      [x - r, y, z + f],
      [x + r, y, z + f],
      [x + r, y, z - f],
      [x - r, y, z - f],
      tint,
      cell
    );
  }

  /** Upright rectangle on side `face`: 0 front, 1 right, 2 back, 3 left; `out` metres from centre. */
  panel(
    face: number,
    across: number,
    y: number,
    out: number,
    w: number,
    h: number,
    tint: Tint,
    cell?: Cell
  ) {
    const sin = face === 1 ? 1 : face === 3 ? -1 : 0;
    const cos = face === 0 ? 1 : face === 2 ? -1 : 0;
    const l = across - w / 2;
    const r = across + w / 2;
    const ax = l * cos + out * sin;
    const az = -l * sin + out * cos;
    const bx = r * cos + out * sin;
    const bz = -r * sin + out * cos;
    this.quad([ax, y, az], [bx, y, bz], [bx, y + h, bz], [ax, y + h, az], tint, cell);
  }

  /** Sloping cloth or sheet, high at the back, with a hanging front edge. */
  awning(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    drop: number,
    tint: Tint,
    cell?: Cell
  ) {
    const l = x - w / 2;
    const r = x + w / 2;
    const low = y - drop;
    this.quad([l, low, z + d], [r, low, z + d], [r, y, z], [l, y, z], tint, cell);
    this.quad(
      [l, low - 0.28, z + d],
      [r, low - 0.28, z + d],
      [r, low, z + d],
      [l, low, z + d],
      shade(tint, 0.72),
      cell
    );
    this.quad([r, low, z + d], [l, low, z + d], [l, y, z], [r, y, z], shade(tint, 0.5), cell);
  }

  /** Upright box, optionally tapering to `w2` by `d2`: also hips, gables and pyramids. */
  block(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    tint: Tint,
    { yaw = 0, top }: Options = {},
    w2 = w,
    d2 = d
  ) {
    if (yaw) {
      this.within(x, y, z, yaw, () => this.block(0, 0, 0, w, d, h, tint, { top }, w2, d2));
      return;
    }
    const color = rgb(tint);
    for (let side = 0; side < 4; side += 1) {
      const next = (side + 1) % 4;
      const ax = CORNER_X[side];
      const az = CORNER_Z[side];
      const bx = CORNER_X[next];
      const bz = CORNER_Z[next];
      // Face normal of a sloping side: out by the height, up by the inset.
      const inset = side % 2 ? (w - w2) / 2 : (d - d2) / 2;
      const length = Math.hypot(h, inset) || 1;
      const nx = (side === 1 ? 1 : side === 3 ? -1 : 0) * (h / length);
      const nz = (side === 0 ? 1 : side === 2 ? -1 : 0) * (h / length);
      const ny = inset / length;
      const i = this.vertex(x + (ax * w) / 2, y, z + (az * d) / 2, nx, ny, nz, color);
      this.vertex(x + (bx * w) / 2, y, z + (bz * d) / 2, nx, ny, nz, color);
      this.vertex(x + (bx * w2) / 2, y + h, z + (bz * d2) / 2, nx, ny, nz, color);
      this.vertex(x + (ax * w2) / 2, y + h, z + (az * d2) / 2, nx, ny, nz, color);
      this.tri(i, i + 1, i + 2);
      this.tri(i, i + 2, i + 3);
    }
    if (w2 > 0.01 && d2 > 0.01) this.mat(x, y + h, z, w2, d2, top ?? tint);
    if (this.oy + y > 0.7) {
      this.quad(
        [x - w / 2, y, z - d / 2],
        [x + w / 2, y, z - d / 2],
        [x + w / 2, y, z + d / 2],
        [x - w / 2, y, z + d / 2],
        shade(tint, 0.8)
      );
    }
  }

  /**
   * Front wall `w` wide from `y0` to `y1`, standing at `out`, with real openings. The caller draws
   * what fills them, `deep` metres further in. Openings must not overlap across the wall.
   */
  facade(
    w: number,
    out: number,
    y0: number,
    y1: number,
    tint: Tint,
    holes: readonly Hole[],
    reveal: Tint = shade(tint, 0.86)
  ) {
    // Neighbouring pieces overlap by a hair, so no light leaks through the seams.
    const o = 0.004;
    let left = -w / 2;
    [...holes]
      .sort((a, b) => a.u - b.u)
      .forEach((hole) => {
        const l = hole.u - hole.w / 2;
        const r = hole.u + hole.w / 2;
        const top = hole.y + hole.h;
        const back = out - hole.deep;
        if (l > left) this.wall(left, l + o, y0, y1, out, tint);
        if (hole.y > y0) this.wall(l, r, y0, hole.y + o, out, tint);
        if (top < y1) this.wall(l, r, top - o, y1, out, tint);
        this.as(hole.deep > 0.5 ? "skin" : "detail", () => {
          const y = hole.y;
          this.quad([l, y, out], [l, y, back], [l, top, back], [l, top, out], reveal);
          this.quad([r, y, back], [r, y, out], [r, top, out], [r, top, back], reveal);
          this.quad([l, top, out], [l, top, back], [r, top, back], [r, top, out], reveal);
          this.quad([l, y, out], [r, y, out], [r, y, back], [l, y, back], reveal);
        });
        left = r - o;
      });
    if (left < w / 2) this.wall(left, w / 2, y0, y1, out, tint);
  }

  private wall(l: number, r: number, y0: number, y1: number, z: number, tint: Tint) {
    this.quad([l, y0, z], [r, y0, z], [r, y1, z], [l, y1, z], tint);
  }

  /** Flat roof at `h` behind a parapet `lip` high. The outside is left to the walls. */
  roof(w: number, d: number, h: number, lip: number, walls: Tint, rim: Tint, screed: Tint) {
    const t = 0.22;
    const top = h + lip;
    const inner = shade(walls, 0.8);
    for (let face = 0; face < 4; face += 1) {
      const half = (face % 2 ? d : w) / 2;
      const out = (face % 2 ? w : d) / 2;
      this.within(0, 0, 0, (face * Math.PI) / 2, () => {
        this.wall(-half, half, h, top, out, walls);
        this.as("detail", () => {
          // Coping stone, proud of the wall.
          this.block(0, top, out - t / 2, half * 2 + 0.1, t + 0.1, 0.08, rim);
          this.quad(
            [half - t, h, out - t],
            [-half + t, h, out - t],
            [-half + t, top, out - t],
            [half - t, top, out - t],
            inner
          );
        });
      });
    }
    this.mat(0, h, 0, w - t * 2, d - t * 2, screed);
  }

  /**
   * Turned shape from a profile of [radius, height] pairs, bottom to top. `smooth` rounds it
   * vertically too, for domes; `flat` gives faceted sides, for octagons.
   */
  lathe(
    x: number,
    y: number,
    z: number,
    profile: readonly (readonly [number, number])[],
    sides: number,
    tint: Tint,
    {
      top,
      yaw = 0,
      smooth = false,
      flat = false,
      lump = 0,
    }: Options & { smooth?: boolean; flat?: boolean; lump?: number } = {}
  ) {
    /** Uneven outline for rocks; only faceted shapes use it. */
    const uneven = (k: number) => 1 + lump * Math.sin((k % sides) * 2.4 + yaw * 7);
    const color = rgb(tint);
    const steps = profile.length - 1;
    const slope = (i: number) => {
      const dr = profile[i + 1][0] - profile[i][0];
      const dy = profile[i + 1][1] - profile[i][1];
      const length = Math.hypot(dr, dy) || 1;
      return [dy / length, -dr / length];
    };
    const rounded = (i: number) => {
      const a = slope(Math.max(0, i - 1));
      const b = slope(Math.min(steps - 1, i));
      const length = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / length, (a[1] + b[1]) / length];
    };
    const ring = (r: number, h: number, n: number[]) => {
      const first = this.vertices;
      for (let k = 0; k <= sides; k += 1) {
        const a = yaw + (k / sides) * Math.PI * 2;
        const s = Math.sin(a);
        const c = Math.cos(a);
        this.vertex(x + s * r, y + h, z + c * r, s * n[0], n[1], c * n[0], color);
      }
      return first;
    };
    const join = (low: number, high: number) => {
      for (let k = 0; k < sides; k += 1) {
        this.tri(low + k, low + k + 1, high + k + 1);
        this.tri(low + k, high + k + 1, high + k);
      }
    };
    if (flat) {
      for (let i = 0; i < steps; i += 1) {
        const [out, up] = slope(i);
        for (let k = 0; k < sides; k += 1) {
          const a = yaw + (k / sides) * Math.PI * 2;
          const b = yaw + ((k + 1) / sides) * Math.PI * 2;
          const m = (a + b) / 2;
          const nx = Math.sin(m) * out;
          const nz = Math.cos(m) * out;
          const [r0, h0] = profile[i];
          const [r1, h1] = profile[i + 1];
          const ax = Math.sin(a) * uneven(k);
          const az = Math.cos(a) * uneven(k);
          const bx = Math.sin(b) * uneven(k + 1);
          const bz = Math.cos(b) * uneven(k + 1);
          const at = this.vertex(x + ax * r0, y + h0, z + az * r0, nx, up, nz, color);
          this.vertex(x + bx * r0, y + h0, z + bz * r0, nx, up, nz, color);
          this.vertex(x + bx * r1, y + h1, z + bz * r1, nx, up, nz, color);
          this.vertex(x + ax * r1, y + h1, z + az * r1, nx, up, nz, color);
          this.tri(at, at + 1, at + 2);
          this.tri(at, at + 2, at + 3);
        }
      }
    } else if (smooth) {
      let low = ring(profile[0][0], profile[0][1], rounded(0));
      for (let i = 1; i <= steps; i += 1) {
        const high = ring(profile[i][0], profile[i][1], rounded(i));
        join(low, high);
        low = high;
      }
    } else {
      for (let i = 0; i < steps; i += 1) {
        const n = slope(i);
        join(ring(profile[i][0], profile[i][1], n), ring(profile[i + 1][0], profile[i + 1][1], n));
      }
    }
    const [lastR, lastH] = profile[steps];
    if (lastR > 0.02) this.disc(x, y + lastH, z, lastR, sides, top ?? tint, yaw, uneven);
  }

  cylinder(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    sides: number,
    tint: Tint,
    options?: Options
  ) {
    this.lathe(
      x,
      y,
      z,
      [
        [r, 0],
        [r, h],
      ],
      sides,
      tint,
      options
    );
  }

  disc(
    x: number,
    y: number,
    z: number,
    r: number,
    sides: number,
    tint: Tint,
    yaw = 0,
    uneven: (k: number) => number = () => 1
  ) {
    const color = rgb(tint);
    const middle = this.vertex(x, y, z, 0, 1, 0, color);
    for (let k = 0; k <= sides; k += 1) {
      const a = yaw + (k / sides) * Math.PI * 2;
      const reach = r * uneven(k);
      this.vertex(x + Math.sin(a) * reach, y, z + Math.cos(a) * reach, 0, 1, 0, color);
    }
    for (let k = 0; k < sides; k += 1) this.tri(middle, middle + k + 1, middle + k + 2);
  }

  /** Flat ring facing up. */
  annulus(
    x: number,
    y: number,
    z: number,
    inner: number,
    outer: number,
    sides: number,
    tint: Tint
  ) {
    for (let k = 0; k < sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const b = ((k + 1) / sides) * Math.PI * 2;
      const at = (angle: number, r: number): Point3 => [
        x + Math.sin(angle) * r,
        y,
        z + Math.cos(angle) * r,
      ];
      this.quad(at(a, outer), at(b, outer), at(b, inner), at(a, inner), tint);
    }
  }

  /** Lumpy ball for foliage and rocks. */
  blob(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    tint: Tint,
    { detail = 1, lump = 0.12 }: { detail?: 0 | 1; lump?: number } = {}
  ) {
    const color = rgb(tint);
    const { points, index } = SPHERES[detail];
    const first = this.vertices;
    for (let i = 0; i < points.length; i += 3) {
      const nx = points[i];
      const ny = points[i + 1];
      const nz = points[i + 2];
      const k = 1 + Math.sin(i * 12.9 + x * 5.1 + z * 3.3 + y) * lump;
      this.vertex(x + nx * rx * k, y + ny * ry * k, z + nz * rz * k, nx, ny, nz, color);
    }
    for (let i = 0; i < index.length; i += 3) {
      this.tri(first + index[i], first + index[i + 1], first + index[i + 2]);
    }
  }

  /** Pointed arch, facing the front, as a flat dark opening. */
  arch(x: number, y: number, z: number, w: number, h: number, tint: Tint, face = 0) {
    const color = rgb(tint);
    const sin = Math.sin((face * Math.PI) / 2);
    const cos = Math.cos((face * Math.PI) / 2);
    const first = this.vertices;
    ARCH.forEach(([ax, ay]) => {
      const u = x + (ax * w) / 2;
      this.vertex(u * cos + z * sin, y + ay * h, -u * sin + z * cos, sin, 0, cos, color);
    });
    for (let i = 1; i < ARCH.length - 1; i += 1) this.tri(first, first + i, first + i + 1);
  }

  /** Narrow upward-facing strip between two points: wires, ropes, painted lines. */
  strip(
    ax: number,
    ay: number,
    az: number,
    bx: number,
    by: number,
    bz: number,
    w: number,
    tint: Tint
  ) {
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz) || 1;
    const px = ((dz / length) * w) / 2;
    const pz = ((-dx / length) * w) / 2;
    this.quad(
      [ax - px, ay, az - pz],
      [bx - px, by, bz - pz],
      [bx + px, by, bz + pz],
      [ax + px, ay, az + pz],
      tint
    );
  }

  /** Round-looking cable that sags `drop` metres between its ends. */
  cable(from: Point3, to: Point3, drop: number, r: number, tint: Tint, parts = 8) {
    const dx = to[0] - from[0];
    const dz = to[2] - from[2];
    const length = Math.hypot(dx, dz) || 1;
    const px = dz / length;
    const pz = -dx / length;
    const color = rgb(tint);
    const first = this.vertices;
    for (let k = 0; k <= parts; k += 1) {
      const t = k / parts;
      const x = from[0] + dx * t;
      const y = from[1] + (to[1] - from[1]) * t - drop * 4 * t * (1 - t);
      const z = from[2] + dz * t;
      CABLE.forEach(([side, up]) =>
        this.vertex(
          x + px * side * r,
          y + up * r,
          z + pz * side * r,
          px * side,
          up,
          pz * side,
          color
        )
      );
    }
    for (let k = 0; k < parts; k += 1) {
      for (let q = 0; q < 3; q += 1) {
        const a = first + k * 3 + q;
        const b = first + k * 3 + ((q + 1) % 3);
        this.tri(a, b + 3, b);
        this.tri(a, a + 3, b + 3);
      }
    }
  }

  build() {
    const fill = new THREE.BufferGeometry();
    const n = this.vertices;
    fill.setAttribute("position", new THREE.BufferAttribute(this.position.slice(0, n * 3), 3));
    fill.setAttribute("normal", new THREE.BufferAttribute(this.normal.slice(0, n * 4), 4, true));
    fill.setAttribute("color", new THREE.BufferAttribute(this.color.slice(0, n * 4), 4, true));
    fill.setAttribute(
      "uv",
      new THREE.BufferAttribute(this.uv.slice(0, n * 2), 2, !!this.atlasBlank)
    );
    fill.setAttribute("surface", new THREE.BufferAttribute(this.surface.slice(0, n * 4), 4, true));
    const runs = this.sortParts();
    fill.setIndex(indexOf(this.index, this.indices, n));
    fill.computeBoundingSphere();
    fill.computeBoundingBox();
    return { geometry: fill, runs };
  }

  /** Puts the triangles in the order of `PARTS`. */
  private sortParts(): Runs {
    const sizes = PARTS.map(() => 0);
    for (let t = 0; t < this.indices / 3; t += 1) sizes[this.parts[t]] += 3;
    const starts = sizes.map((_, k) => sizes.slice(0, k).reduce((sum, size) => sum + size, 0));
    const next = [...starts];
    const sorted = new Uint32Array(this.indices);
    for (let i = 0; i < this.indices; i += 3) {
      const part = this.parts[i / 3];
      sorted.set(this.index.subarray(i, i + 3), next[part]);
      next[part] += 3;
    }
    this.index = sorted;
    return { shadow: [0, sizes[0] + sizes[1]], far: [starts[1], sizes[1] + sizes[2]] };
  }
}

const CABLE: [number, number][] = [
  [0, 1],
  [0.87, -0.5],
  [-0.87, -0.5],
];
const CORNER_X = [-1, 1, 1, -1];
const CORNER_Z = [1, 1, -1, -1];

const ARCH: [number, number][] = [
  [-1, 0],
  [1, 0],
  [1, 0.56],
  [0.82, 0.76],
  [0.45, 0.91],
  [0, 1],
  [-0.45, 0.91],
  [-0.82, 0.76],
  [-1, 0.56],
];

const indexOf = (source: Uint32Array, count: number, vertices: number) =>
  new THREE.BufferAttribute(
    vertices < 65536 ? new Uint16Array(source.subarray(0, count)) : source.slice(0, count),
    1
  );

const grow = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array | Uint32Array>(
  source: T
): T => {
  const next = new (source.constructor as new (length: number) => T)(source.length * 2);
  next.set(source);
  return next;
};
