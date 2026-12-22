import type { DistrictId, Point2 } from "lib/boring/map/types";
import type { World } from "lib/boring/world/world";

import { type Rgb } from "./batch";

/** What already stands on a square metre of ground. */
export const BUILT = 1;
export const WATER = 2;
export const LANDMARK = 4;
export const SITE = 8;
export const RAIL = 16;
export const CROSSING = 32;
export const PROP = 64;
export const GREEN = 128;
export const BLOCKED = BUILT | WATER | LANDMARK | SITE | RAIL | CROSSING | PROP;

/** Furthest distance from a kerb that `edge` can report. */
export const EDGE_LIMIT = 18;

export const DISTRICTS: DistrictId[] = ["old-city", "lakefront", "shyamla-hills", "new-bhopal"];
const REGION = 20;
/** The raster runs this far past the playable bounds, for the backdrop. */
export const PAD = 108;
/** Furthest distance from a lake's edge that `shore` can report. */
export const SHORE_LIMIT = 16;

/**
 * One-metre raster of the map. Roads become a signed distance field, so the carriageway, kerbs and
 * sidewalks of the whole network come out as one seamless surface, junctions included, and prop
 * placement is a table lookup.
 */
export class Field {
  readonly minX: number;
  readonly minZ: number;
  readonly nx: number;
  readonly nz: number;
  /** Metres to the nearest kerb: negative on tarmac. */
  readonly edge: Float32Array;
  /** Distance along the nearest road. */
  readonly along: Float32Array;
  /** Index into `world.roads`, or -1 for open ground and closed streets. */
  readonly owner: Int16Array;
  readonly flags: Uint8Array;
  /** Metres to the nearest lake edge: negative in the water. */
  readonly shore: Float32Array;
  /** Height in metres of whatever casts a shadow. */
  readonly tall: Uint8Array;
  private readonly region: Uint8Array;
  private readonly rx: number;
  private readonly rz: number;

  constructor(private readonly world: World) {
    const { bounds } = world.data;
    const [minX, minZ] = [bounds.minX - PAD, bounds.minZ - PAD];
    const [maxX, maxZ] = [bounds.maxX + PAD, bounds.maxZ + PAD];
    this.minX = minX;
    this.minZ = minZ;
    this.nx = Math.ceil(maxX - minX) + 1;
    this.nz = Math.ceil(maxZ - minZ) + 1;
    const size = this.nx * this.nz;
    this.edge = new Float32Array(size).fill(EDGE_LIMIT);
    this.along = new Float32Array(size);
    this.owner = new Int16Array(size).fill(-1);
    this.flags = new Uint8Array(size);
    this.tall = new Uint8Array(size);
    world.roads.forEach((road, index) => this.addRoad(road, index));
    world.data.closures.forEach((stub) => this.addRoad(stub, -1));
    this.shore = new Float32Array(size).fill(SHORE_LIMIT);
    this.addFlags();
    this.addShore();

    this.rx = Math.ceil((maxX - minX) / REGION) + 1;
    this.rz = Math.ceil((maxZ - minZ) / REGION) + 1;
    this.region = new Uint8Array(this.rx * this.rz);
    for (let j = 0; j < this.rz; j += 1) {
      for (let i = 0; i < this.rx; i += 1) {
        const id = world.districtAt(minX + i * REGION, minZ + j * REGION);
        this.region[j * this.rx + i] = DISTRICTS.indexOf(id);
      }
    }
  }

  cell(x: number, z: number) {
    const i = Math.round(x - this.minX);
    const j = Math.round(z - this.minZ);
    return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -1 : j * this.nx + i;
  }

  edgeAt(x: number, z: number) {
    const cell = this.cell(x, z);
    return cell < 0 ? EDGE_LIMIT : this.edge[cell];
  }

  shoreAt(x: number, z: number) {
    const cell = this.cell(x, z);
    return cell < 0 ? SHORE_LIMIT : this.shore[cell];
  }

  flagsAt(x: number, z: number) {
    const cell = this.cell(x, z);
    return cell < 0 ? BLOCKED : this.flags[cell];
  }

  /** True when a disc has none of `mask` and stays `minEdge` metres behind every kerb. */
  free(x: number, z: number, r: number, minEdge: number, mask = BLOCKED) {
    const reach = Math.ceil(r);
    for (let dz = -reach; dz <= reach; dz += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        if (dx * dx + dz * dz > (r + 0.5) * (r + 0.5)) continue;
        const cell = this.cell(x + dx, z + dz);
        if (cell < 0 || this.flags[cell] & mask) return false;
      }
    }
    return this.edgeAt(x, z) >= minEdge;
  }

  mark(x: number, z: number, r: number, flag: number, height = 0) {
    const reach = Math.ceil(r);
    for (let dz = -reach; dz <= reach; dz += 1) {
      for (let dx = -reach; dx <= reach; dx += 1) {
        if (dx * dx + dz * dz > r * r + 0.5) continue;
        const cell = this.cell(x + dx, z + dz);
        if (cell < 0) continue;
        this.flags[cell] |= flag;
        this.tall[cell] = Math.max(this.tall[cell], height);
      }
    }
  }

  district(x: number, z: number): DistrictId {
    const i = Math.max(0, Math.min(this.rx - 1, Math.round((x - this.minX) / REGION)));
    const j = Math.max(0, Math.min(this.rz - 1, Math.round((z - this.minZ) / REGION)));
    return DISTRICTS[this.region[j * this.rx + i]];
  }

  /** Blends one colour per district, so tones melt into each other across the map. */
  blend(x: number, z: number, tones: Record<DistrictId, Rgb>, out: [number, number, number]) {
    const u = Math.max(0, Math.min(this.rx - 1.001, (x - this.minX) / REGION));
    const v = Math.max(0, Math.min(this.rz - 1.001, (z - this.minZ) / REGION));
    const i = Math.floor(u);
    const j = Math.floor(v);
    out[0] = out[1] = out[2] = 0;
    for (let k = 0; k < 4; k += 1) {
      const di = k & 1;
      const dj = k >> 1;
      const weight = (di ? u - i : 1 - u + i) * (dj ? v - j : 1 - v + j);
      const tone = tones[DISTRICTS[this.region[(j + dj) * this.rx + i + di]]];
      out[0] += tone[0] * weight;
      out[1] += tone[1] * weight;
      out[2] += tone[2] * weight;
    }
    return out;
  }

  private addRoad(road: { pts: Point2[]; width: number }, index: number) {
    const half = road.width / 2;
    const reach = half + EDGE_LIMIT;
    let start = 0;
    for (let k = 1; k < road.pts.length; k += 1) {
      const [ax, az] = road.pts[k - 1];
      const dx = road.pts[k][0] - ax;
      const dz = road.pts[k][1] - az;
      const length = Math.hypot(dx, dz);
      const square = length * length || 1e-9;
      const i0 = Math.max(0, Math.floor(Math.min(ax, ax + dx) - reach - this.minX));
      const i1 = Math.min(this.nx - 1, Math.ceil(Math.max(ax, ax + dx) + reach - this.minX));
      const j0 = Math.max(0, Math.floor(Math.min(az, az + dz) - reach - this.minZ));
      const j1 = Math.min(this.nz - 1, Math.ceil(Math.max(az, az + dz) + reach - this.minZ));
      for (let j = j0; j <= j1; j += 1) {
        const pz = j + this.minZ - az;
        for (let i = i0; i <= i1; i += 1) {
          const px = i + this.minX - ax;
          const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / square));
          const gx = px - dx * t;
          const gz = pz - dz * t;
          const cell = j * this.nx + i;
          const limit = this.edge[cell] + half;
          const gap = gx * gx + gz * gz;
          if (gap >= limit * limit || limit <= 0) continue;
          this.edge[cell] = Math.sqrt(gap) - half;
          this.along[cell] = start + length * t;
          this.owner[cell] = index;
        }
      }
      start += length;
    }
  }

  private addShore() {
    const reach = SHORE_LIMIT;
    this.world.data.waters.forEach(({ pts }) => {
      pts.forEach((p, k) => {
        const [ax, az] = pts[(k + pts.length - 1) % pts.length];
        const dx = p[0] - ax;
        const dz = p[1] - az;
        const square = dx * dx + dz * dz || 1e-9;
        const i0 = Math.max(0, Math.floor(Math.min(ax, p[0]) - reach - this.minX));
        const i1 = Math.min(this.nx - 1, Math.ceil(Math.max(ax, p[0]) + reach - this.minX));
        const j0 = Math.max(0, Math.floor(Math.min(az, p[1]) - reach - this.minZ));
        const j1 = Math.min(this.nz - 1, Math.ceil(Math.max(az, p[1]) + reach - this.minZ));
        for (let j = j0; j <= j1; j += 1) {
          for (let i = i0; i <= i1; i += 1) {
            const px = i + this.minX - ax;
            const pz = j + this.minZ - az;
            const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / square));
            const cell = j * this.nx + i;
            const gap = Math.hypot(px - dx * t, pz - dz * t);
            if (gap < this.shore[cell]) this.shore[cell] = gap;
          }
        }
      });
    });
    for (let i = 0; i < this.shore.length; i += 1) {
      if (this.flags[i] & WATER) this.shore[i] *= -1;
    }
  }

  private addFlags() {
    const { world } = this;
    world.data.waters.forEach(({ pts }) => this.fillPolygon(pts, WATER));
    world.data.greens.forEach(({ pts }) => this.fillPolygon(pts, GREEN));
    world.data.landmarks.forEach(({ p, radius }) => {
      if (radius) this.mark(p[0], p[1], radius + 0.5, LANDMARK, 9);
    });
    world.data.sites.forEach(({ id, p }) =>
      this.mark(p[0], p[1], id === "overlook" ? 9 : id.startsWith("handoff") ? 1.5 : 2.6, SITE)
    );
    world.data.rails.forEach((rail) => {
      for (let i = 1; i < rail.length; i += 1) {
        const [ax, az] = rail[i - 1];
        const dx = rail[i][0] - ax;
        const dz = rail[i][1] - az;
        const count = Math.ceil(Math.hypot(dx, dz) / 2);
        for (let k = 0; k <= count; k += 1) {
          this.mark(ax + (dx * k) / count, az + (dz * k) / count, 3, RAIL);
        }
      }
    });
    world.crossings.forEach(({ a, b }) => {
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / length;
      const uz = (b[1] - a[1]) / length;
      for (let t = -4; t <= length + 4; t += 2) {
        this.mark(a[0] + ux * t, a[1] + uz * t, 2.5, CROSSING);
      }
    });
    world.buildings.forEach((b) => {
      const sin = Math.sin(b.heading);
      const cos = Math.cos(b.heading);
      const w = b.width / 2;
      const d = b.depth / 2;
      const corner = (u: number, v: number): Point2 => [
        b.x + u * cos + v * sin,
        b.z - u * sin + v * cos,
      ];
      this.fillPolygon(
        [corner(-w, d), corner(w, d), corner(w, -d), corner(-w, -d)],
        BUILT,
        b.height
      );
    });
  }

  private fillPolygon(pts: readonly Point2[], flag: number, height = 0) {
    let low = Infinity;
    let high = -Infinity;
    pts.forEach(([, z]) => {
      low = Math.min(low, z);
      high = Math.max(high, z);
    });
    const hits: number[] = [];
    const last = Math.min(this.nz - 1, Math.floor(high - this.minZ));
    for (let j = Math.max(0, Math.ceil(low - this.minZ)); j <= last; j += 1) {
      const z = j + this.minZ;
      hits.length = 0;
      for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[k];
        if (az > z !== bz > z) hits.push(((bx - ax) * (z - az)) / (bz - az) + ax);
      }
      hits.sort((a, b) => a - b);
      for (let h = 0; h + 1 < hits.length; h += 2) {
        const from = Math.max(0, Math.ceil(hits[h] - this.minX));
        const to = Math.min(this.nx - 1, Math.floor(hits[h + 1] - this.minX));
        for (let i = from; i <= to; i += 1) {
          const cell = j * this.nx + i;
          this.flags[cell] |= flag;
          if (height) this.tall[cell] = Math.max(this.tall[cell], height);
        }
      }
    }
  }
}
