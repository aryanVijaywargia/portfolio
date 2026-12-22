import * as THREE from "three";

import type { DistrictId, Point2 } from "lib/boring/map/types";
import type { WorldRoad } from "lib/boring/map/world-types";
import type { World } from "lib/boring/world/world";
import { SIDEWALK_WIDTH } from "lib/boring/world/world";

import { PALETTE } from "../toon";
import { Batch, mix, rgb, shade, type Rgb } from "./batch";
import { RAIL, WATER, type Field } from "./field";
import { SURFACE } from "./materials";

const GROUND_Y = -0.04;
const ROAD_Y = 0.05;
const WALK_Y = 0.18;
const PAINT_Y = 0.062;

const GROUND: Record<DistrictId, Rgb> = {
  "old-city": rgb("#c6ab86"),
  lakefront: rgb("#b4b886"),
  "shyamla-hills": rgb("#93a066"),
  "new-bhopal": rgb("#bab7a4"),
};
const PAVING: Record<DistrictId, Rgb> = {
  "old-city": rgb("#d3bfa0"),
  lakefront: rgb("#e2dccb"),
  "shyamla-hills": rgb("#c9bfa2"),
  "new-bhopal": rgb("#d3d3cd"),
};
const TARMAC: Record<DistrictId, Rgb> = {
  "old-city": rgb("#59565a"),
  lakefront: rgb("#484c56"),
  "shyamla-hills": rgb("#4e5153"),
  "new-bhopal": rgb("#424652"),
};

type Grid = { x: number; z: number; size: number; batch: Batch };

/** Bare earth, one quad per 12 m, skipped where a lake covers all of it. */
export const drawGround = (field: Field, chunk: Grid) => {
  const step = 12;
  const tone: [number, number, number] = [0, 0, 0];
  const { batch } = chunk;
  const corner = (x: number, z: number) => {
    field.blend(x, z, GROUND, tone);
    const wear = 0.95 + 0.09 * Math.sin(x * 0.071 + z * 0.033) * Math.sin(z * 0.057 - x * 0.021);
    return batch.vertex(
      x,
      GROUND_Y,
      z,
      0,
      1,
      0,
      [tone[0] * wear, tone[1] * wear, tone[2] * wear],
      SURFACE.earth,
      0
    );
  };
  const wet = (x: number, z: number) => (field.flagsAt(x, z) & (WATER | RAIL)) === WATER;
  for (let x = chunk.x; x < chunk.x + chunk.size; x += step) {
    for (let z = chunk.z; z < chunk.z + chunk.size; z += step) {
      const drowned =
        field.cell(x, z) >= 0 &&
        field.cell(x + step, z + step) >= 0 &&
        [0, 3, 6, 9, 12].every((i) => [0, 3, 6, 9, 12].every((j) => wet(x + i, z + j)));
      if (drowned) continue;
      const a = corner(x, z + step);
      const b = corner(x + step, z + step);
      const c = corner(x + step, z);
      const d = corner(x, z);
      batch.tri(a, b, c);
      batch.tri(a, c, d);
    }
  }
};

type Band = { low: number; high: number; y: number };
const GUTTER = -0.16;
const KERB = 0.34;
const BANDS: Band[] = [
  { low: -Infinity, high: GUTTER, y: ROAD_Y },
  { low: GUTTER, high: 0, y: ROAD_Y },
  { low: 0, high: KERB, y: WALK_Y },
  { low: KERB, high: SIDEWALK_WIDTH, y: WALK_Y },
];
/** Metres between samples: fine enough for the curves, and it rounds off junction corners. */
const STEP = 2;
const CELL_X = [0, 1, 1, 0];
const CELL_Z = [1, 1, 0, 0];

/**
 * Carriageway, gutter, kerb and sidewalk, traced from the distance field. Neighbouring cells share
 * their edge crossings exactly, so nothing overlaps and nothing gaps, at any kind of junction.
 */
export const drawStreets = (world: World, field: Field, chunk: Grid) => {
  const { batch } = chunk;
  const { edge, along, owner, nx, nz, minX, minZ } = field;
  const i0 = Math.max(0, chunk.x - minX);
  const i1 = Math.min(nx - 1, chunk.x + chunk.size - minX);
  const j0 = Math.max(0, chunk.z - minZ);
  const j1 = Math.min(nz - 1, chunk.z + chunk.size - minZ);
  const tone: [number, number, number] = [0, 0, 0];
  const dark = rgb("#24242a");
  const plainKerb = rgb(PALETTE.kerbLight);
  const value = [0, 0, 0, 0];
  const run = [0, 0, 0, 0];
  // Clip polygon as flat x, z, s triples; two buffers for the two half-planes.
  let from = new Float64Array(36);
  let to = new Float64Array(36);

  const painted = (cell: number) => {
    const road = world.roads[owner[cell]];
    return road.district === "new-bhopal" && (road.cls === "primary" || road.cls === "secondary");
  };

  const rows = (i: number, j: number, length: number, band: number) => {
    const x = i + minX;
    const z = j + minZ;
    // A hair of overlap hides the T-junctions between long runs and single cells.
    const o = 0.015;
    const { y } = BANDS[band];
    field.blend(x + length / 2, z, band ? PAVING : TARMAC, tone);
    const kind = band ? SURFACE.paving : SURFACE.asphalt;
    const a = batch.vertex(x - o, y, z + STEP + o, 0, 1, 0, tone, kind, 0);
    batch.vertex(x + length + o, y, z + STEP + o, 0, 1, 0, tone, kind, 0);
    batch.vertex(x + length + o, y, z - o, 0, 1, 0, tone, kind, 0);
    batch.vertex(x - o, y, z - o, 0, 1, 0, tone, kind, 0);
    batch.tri(a, a + 1, a + 2);
    batch.tri(a, a + 2, a + 3);
  };

  const clip = (count: number, offset: number, sign: number) => {
    let out = 0;
    for (let k = 0; k < count; k += 1) {
      const n = (k + 1) % count;
      const a = (from[k * 4 + 3] - offset) * sign;
      const b = (from[n * 4 + 3] - offset) * sign;
      if (a >= 0) {
        for (let q = 0; q < 4; q += 1) to[out * 4 + q] = from[k * 4 + q];
        out += 1;
      }
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        for (let q = 0; q < 4; q += 1) {
          to[out * 4 + q] = from[k * 4 + q] + (from[n * 4 + q] - from[k * 4 + q]) * t;
        }
        to[out * 4 + 3] = offset;
        out += 1;
      }
    }
    [from, to] = [to, from];
    return out;
  };

  const partial = (i: number, j: number, cell: number, band: number) => {
    const { low, high, y } = BANDS[band];
    const base = along[cell];
    for (let k = 0; k < 4; k += 1) {
      const at = cell + (CELL_X[k] + CELL_Z[k] * nx) * STEP;
      from[k * 4] = i + CELL_X[k] * STEP + minX;
      from[k * 4 + 1] = j + CELL_Z[k] * STEP + minZ;
      // Corners nearest to another road would smear the kerb pattern.
      from[k * 4 + 2] = Math.abs(along[at] - base) < 5 ? along[at] : base;
      from[k * 4 + 3] = value[k];
    }
    let count = 4;
    if (low > -Infinity) count = clip(count, low, 1);
    if (count > 2) count = clip(count, high, -1);
    if (count < 3) return;
    let color: Rgb = dark;
    let kind: number = SURFACE.plain;
    if (band === 0 || band === 3) {
      color = field.blend(i + minX, j + minZ, band ? PAVING : TARMAC, tone);
      kind = band ? SURFACE.paving : SURFACE.asphalt;
    } else if (band === 2) {
      color = plainKerb;
      if (painted(cell)) kind = SURFACE.paintedKerb;
    }
    const first = batch.vertices;
    for (let k = 0; k < count; k += 1) {
      batch.vertex(from[k * 4], y, from[k * 4 + 1], 0, 1, 0, color, kind, from[k * 4 + 2]);
    }
    for (let k = 2; k < count; k += 1) batch.tri(first, first + k - 1, first + k);
    // Upright faces: the kerb over the gutter, and the outer lip of the sidewalk.
    if (band === 2 || band === 3) {
      const level = band === 2 ? low : high;
      for (let k = 0; k < count; k += 1) {
        const n = (k + 1) % count;
        if (from[k * 4 + 3] !== level || from[n * 4 + 3] !== level) continue;
        const bottom = band === 2 ? ROAD_Y : GROUND_Y;
        batch.quad(
          [from[k * 4], bottom, from[k * 4 + 1]],
          [from[n * 4], bottom, from[n * 4 + 1]],
          [from[n * 4], y, from[n * 4 + 1]],
          [from[k * 4], y, from[k * 4 + 1]],
          dark,
          [0, 0, 0, 0]
        );
      }
    }
  };

  for (let j = j0; j + STEP <= j1; j += STEP) {
    run.fill(0);
    for (let i = i0; i <= i1; i += STEP) {
      const cell = j * nx + i;
      let whole = -1;
      let least = Infinity;
      let most = -Infinity;
      if (i + STEP <= i1) {
        value[0] = edge[cell + nx * STEP];
        value[1] = edge[cell + (nx + 1) * STEP];
        value[2] = edge[cell + STEP];
        value[3] = edge[cell];
        least = Math.min(value[0], value[1], value[2], value[3]);
        most = Math.max(value[0], value[1], value[2], value[3]);
        if (most <= GUTTER) whole = 0;
        else if (least >= KERB && most <= SIDEWALK_WIDTH) whole = 3;
      }
      [0, 3].forEach((band) => {
        if (run[band] && (whole !== band || run[band] >= 16)) {
          rows(i - run[band], j, run[band], band);
          run[band] = 0;
        }
      });
      if (whole >= 0) run[whole] += STEP;
      else if (least < SIDEWALK_WIDTH) {
        for (let band = 0; band < 4; band += 1) {
          if (most > BANDS[band].low && least < BANDS[band].high) partial(i, j, cell, band);
        }
      }
    }
  }
};

type At = (x: number, z: number) => Batch;

const PLOTS: Record<DistrictId, { tint: string; kind: number }[]> = {
  "old-city": [
    { tint: "#b98f74", kind: SURFACE.paving },
    { tint: "#c9b596", kind: SURFACE.paving },
    { tint: "#a8937c", kind: SURFACE.paving },
  ],
  lakefront: [
    { tint: "#8fae60", kind: SURFACE.grass },
    { tint: "#d8cdb2", kind: SURFACE.paving },
  ],
  "shyamla-hills": [
    { tint: "#b08a62", kind: SURFACE.earth },
    { tint: "#86a058", kind: SURFACE.grass },
  ],
  "new-bhopal": [
    { tint: "#86a85c", kind: SURFACE.grass },
    { tint: "#a9adab", kind: SURFACE.paving },
    { tint: "#c4baa2", kind: SURFACE.paving },
  ],
};

/** Paved yard or lawn around each building, so blocks sit in plots rather than on bare earth. */
export const drawPlots = (world: World, field: Field, at: At) => {
  world.buildings.forEach((b) => {
    const list = PLOTS[b.district];
    const { tint, kind } = list[(b.id * 7 + Math.floor(b.tint * 40)) % list.length];
    const margin = b.district === "old-city" ? 1.6 : 3;
    const w = b.width / 2 + margin;
    const d = b.depth / 2 + margin;
    const sin = Math.sin(b.heading);
    const cos = Math.cos(b.heading);
    const wet = [-w, 0, w].some((u) =>
      [-d, 0, d].some(
        (v) => field.flagsAt(b.x + u * cos + v * sin, b.z - u * sin + v * cos) & (WATER | RAIL)
      )
    );
    if (wet) return;
    // Neighbouring plots overlap: a different height for each keeps them from flickering.
    const y = 0.006 + (b.id % 9) * 0.004;
    const batch = at(b.x, b.z);
    batch.within(b.x, 0, b.z, b.heading, () => {
      batch.mat(0, y, 0, w * 2, d * 2, "#6f6353", [SURFACE.plain, 0, SURFACE.plain, 0]);
      batch.mat(0, y + 0.002, 0, w * 2 - 0.24, d * 2 - 0.24, tint, [kind, 0, kind, 0]);
    });
  });
};

/** Zebras, stop lines and lane paint. Everything ends short of the junctions. */
export const drawMarkings = (world: World, field: Field, at: At) => {
  /** Where two roads merge at a sharp angle, each spot takes paint from the nearer one only. */
  const owns = (road: WorldRoad, x: number, z: number) => {
    const cell = field.cell(x, z);
    return cell >= 0 && world.roads[field.owner[cell]] === road;
  };
  const paper = rgb(PALETTE.paper);
  const worn = mix(PALETTE.paper, PALETTE.asphalt, 0.35);
  const bar = (x: number, z: number, heading: number, w: number, l: number, tint: Rgb) => {
    const batch = at(x, z);
    batch.within(x, 0, z, heading, () => batch.mat(0, PAINT_Y, 0, w, l, tint, [0, 0, 0, 0]));
  };
  const zebras = new Map<string, number[]>();
  world.crossings.forEach(({ road, s, heading }) => {
    zebras.set(road.id, [...(zebras.get(road.id) ?? []), s]);
    const { x, z } = world.roadPath(road).at(s);
    const bars = Math.floor((road.width - 0.5) / 1.1);
    for (let k = 0; k < bars; k += 1) {
      const u = (k - (bars - 1) / 2) * 1.1;
      const px = x + Math.cos(heading) * u;
      const pz = z - Math.sin(heading) * u;
      if (owns(road, px, pz)) bar(px, pz, heading, 0.6, 3.2, paper);
    }
    // Yellow tactile paving where each side steps off the kerb.
    [-1, 1].forEach((side) => {
      const u = (road.width / 2 + 1) * side;
      const px = x + Math.cos(heading) * u;
      const pz = z - Math.sin(heading) * u;
      if (field.edgeAt(px, pz) < 0.6 || !owns(road, px, pz)) return;
      const batch = at(px, pz);
      batch.within(px, WALK_Y + 0.012, pz, heading, () =>
        batch.mat(0, 0, 0, 0.8, 3.2, PALETTE.mustard, [0, 0, 0, 0])
      );
    });
  });
  world.roads.forEach((road) => {
    const path = world.roadPath(road);
    const stops = zebras.get(road.id) ?? [];
    const start = world.junctionRadius(road.from) + (world.roadsAt(road.from).length > 2 ? 7.5 : 0);
    const end =
      path.length - world.junctionRadius(road.to) - (world.roadsAt(road.to).length > 2 ? 7.5 : 0);
    stops.forEach((s) => {
      const nearStart = s < path.length / 2;
      const { x, z, heading } = path.at(s + (nearStart ? 2.7 : -2.7));
      // Traffic keeps left, so the approach is the left half in its own direction.
      const side = (nearStart ? -1 : 1) * (road.width / 4);
      const px = x + Math.cos(heading) * side;
      const pz = z - Math.sin(heading) * side;
      if (owns(road, px, pz)) bar(px, pz, heading, road.width / 2 - 0.4, 0.4, paper);
    });
    if (road.cls === "lane") return;
    const line = (offset: number, on: number, off: number, width: number, tint: Rgb) => {
      const half = on / 2;
      for (let s = start + half; s < end - half; s += on + off) {
        const { x, z, heading } = path.at(s);
        const px = x + Math.cos(heading) * offset;
        const pz = z - Math.sin(heading) * offset;
        if (owns(road, px, pz)) bar(px, pz, heading, width, on, tint);
      }
    };
    if (road.cls === "primary") {
      line(-0.22, 2, 0, 0.14, rgb(PALETTE.mustard));
      line(0.22, 2, 0, 0.14, rgb(PALETTE.mustard));
      line(road.width / 2 - 0.65, 3, 5, 0.12, worn);
      line(-road.width / 2 + 0.65, 3, 5, 0.12, worn);
    } else {
      line(0, 2.4, 3.4, 0.17, road.district === "old-city" ? worn : paper);
    }
  });
};

/** Sleepers, ballast and rails; tracks squeezed on top of each other by the map scale are merged. */
export const drawRails = (world: World, field: Field, at: At) => {
  const used: Point2[] = [];
  const steel = rgb("#8d8f94");
  const wood = rgb("#54423a");
  const ballast = rgb("#93897c");
  const rails = [...world.data.rails].sort((a, b) => b.length - a.length);
  rails.forEach((rail) => {
    const mine: Point2[] = [];
    for (let i = 1; i < rail.length; i += 1) {
      const [ax, az] = rail[i - 1];
      const dx = rail[i][0] - ax;
      const dz = rail[i][1] - az;
      const length = Math.hypot(dx, dz);
      const heading = Math.atan2(dx, dz);
      const count = Math.max(1, Math.round(length / 3));
      const step = length / count;
      for (let k = 0; k < count; k += 1) {
        const x = ax + (dx * (k + 0.5)) / count;
        const z = az + (dz * (k + 0.5)) / count;
        if (field.cell(x, z) < 0) continue;
        if (used.some((p) => (p[0] - x) ** 2 + (p[1] - z) ** 2 < 14)) continue;
        mine.push([x, z]);
        const edge = field.edgeAt(x, z);
        const open = edge > SIDEWALK_WIDTH + 1.5;
        const batch = at(x, z);
        const y = edge < 0 ? 0.075 : edge < SIDEWALK_WIDTH + 1 ? 0.2 : 0.11;
        batch.within(x, 0, z, heading, () => {
          if (open) {
            batch.mat(0, 0.03, 0, 3.6, step + 0.2, ballast, [
              SURFACE.asphalt,
              0,
              SURFACE.asphalt,
              0,
            ]);
            for (let n = 0; n < 3; n += 1) {
              batch.mat(0, 0.07, (n - 1) * (step / 3), 2.7, 0.42, wood, [0, 0, 0, 0]);
            }
          }
          [-0.8, 0.8].forEach((u) => {
            batch.mat(u, y, 0, 0.3, step + 0.08, rgb(PALETTE.ink), [0, 0, 0, 0]);
            batch.mat(u, y + 0.02, 0, 0.14, step + 0.08, steel, [0, 0, 0, 0]);
          });
        });
      }
    }
    used.push(...mine);
  });
};

/** Parks and forest floor, as one mesh just above the earth. */
export const drawGreens = (world: World, batch: Batch) => {
  world.data.greens.forEach(({ pts }, index) => {
    fillPolygon(batch, pts, -0.02, shade("#829a55", 0.92 + (index % 3) * 0.07), SURFACE.grass);
  });
};

export const fillPolygon = (
  batch: Batch,
  pts: readonly Point2[],
  y: number,
  tint: Rgb,
  kind: number
) => {
  const contour = pts.map(([x, z]) => new THREE.Vector2(x, z));
  const first = batch.vertices;
  pts.forEach(([x, z]) => batch.vertex(x, y, z, 0, 1, 0, tint, kind, 0));
  // A counter-clockwise turn in (x, z) faces down, so flip whatever the triangulator returns.
  THREE.ShapeUtils.triangulateShape(contour, []).forEach(([a, b, c]) => {
    const [p, q, r] = [pts[a], pts[b], pts[c]];
    const turn = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    if (turn > 0) batch.tri(first + a, first + c, first + b);
    else batch.tri(first + a, first + b, first + c);
  });
};
