import * as THREE from "three";

import type { DistrictId, Point2 } from "lib/boring/map/types";
import type { WorldRoad } from "lib/boring/map/world-types";
import type { World } from "lib/boring/world/world";
import { SIDEWALK_WIDTH } from "lib/boring/world/world";

import { PALETTE } from "../materials";
import { Batch, rgb, type Rgb } from "./batch";
import { type Field, GREEN, WATER } from "./field";
import { SURFACE } from "./materials";

const ROAD_Y = 0.05;
const WALK_Y = 0.18;
/** Open ground lies almost level with the sidewalks, so nobody who steps off them floats. */
export const LAND_Y = 0.16;
export const WATER_Y = -0.42;
const DEEP = -1.1;
const PAINT_Y = 0.058;

const GROUND: Record<DistrictId, Rgb> = {
  "old-city": rgb("#9a8062"),
  lakefront: rgb("#94805f"),
  "shyamla-hills": rgb("#8f7a55"),
  "new-bhopal": rgb("#938468"),
};
const PAVING: Record<DistrictId, Rgb> = {
  "old-city": rgb("#94887a"),
  lakefront: rgb("#9c9387"),
  "shyamla-hills": rgb("#978a78"),
  "new-bhopal": rgb("#98938c"),
};
const TARMAC: Record<DistrictId, Rgb> = {
  "old-city": rgb("#5b5753"),
  lakefront: rgb("#57565a"),
  "shyamla-hills": rgb("#585653"),
  "new-bhopal": rgb("#555559"),
};
const LAWN = rgb("#7d7a4c");
const BANK = rgb("#857661");

type Grid = { x: number; z: number; size: number; batch: Batch };
type Band = { low: number; high: number; y: number };
const GUTTER = -0.16;
const KERB = 0.2;
const LAND = 4;
const BANDS: Band[] = [
  { low: -Infinity, high: GUTTER, y: ROAD_Y },
  { low: GUTTER, high: 0, y: ROAD_Y },
  { low: 0, high: KERB, y: WALK_Y },
  { low: KERB, high: SIDEWALK_WIDTH, y: WALK_Y },
  { low: SIDEWALK_WIDTH, high: Infinity, y: LAND_Y },
];
/** Metres between samples: fine enough for the curves, and it rounds off junction corners. */
const STEP = 2;
const CELL_X = [0, 1, 1, 0];
const CELL_Z = [1, 1, 0, 0];
/** A clip corner: x, z, distance along the road, distance to the kerb, distance to the shore. */
const SIZE = 5;

/**
 * Carriageway, gutter, kerb, sidewalk and open land, traced from the distance fields. Neighbouring
 * cells share their edge crossings exactly, so nothing overlaps and nothing gaps, at any kind of
 * junction or shoreline.
 */
export const drawGround = (world: World, field: Field, chunk: Grid) => {
  const { batch } = chunk;
  const { edge, along, shore, nx, nz, minX, minZ } = field;
  const i0 = Math.max(0, chunk.x - minX);
  const i1 = Math.min(nx - 1, chunk.x + chunk.size - minX);
  const j0 = Math.max(0, chunk.z - minZ);
  const j1 = Math.min(nz - 1, chunk.z + chunk.size - minZ);
  const tone: [number, number, number] = [0, 0, 0];
  const gutter = rgb("#6b6459");
  const kerb = rgb(PALETTE.kerbLight);
  const value = [0, 0, 0, 0];
  const wet = [0, 0, 0, 0];
  const run = [0, 0, 0, 0, 0];
  let lawn = false;
  let from = new Float64Array(SIZE * 12);
  let to = new Float64Array(SIZE * 12);

  const dressing = (x: number, z: number, band: number): [Rgb, number] => {
    if (band === 0) return [field.blend(x, z, TARMAC, tone), SURFACE.asphalt];
    if (band === 1) return [gutter, SURFACE.kerb];
    if (band === 2) return [kerb, SURFACE.kerb];
    if (band === 3) return [field.blend(x, z, PAVING, tone), SURFACE.paving];
    if (field.flagsAt(x, z) & GREEN) return [LAWN, SURFACE.grass];
    return [field.blend(x, z, GROUND, tone), SURFACE.earth];
  };

  const rows = (i: number, j: number, length: number, band: number) => {
    const x = i + minX;
    const z = j + minZ;
    // A hair of overlap hides the T-junctions between long runs and single cells.
    const o = 0.015;
    const { y } = BANDS[band];
    const [color, kind] = dressing(x + length / 2, z, band);
    const a = batch.vertex(x - o, y, z + STEP + o, 0, 1, 0, color, kind, 0);
    batch.vertex(x + length + o, y, z + STEP + o, 0, 1, 0, color, kind, 0);
    batch.vertex(x + length + o, y, z - o, 0, 1, 0, color, kind, 0);
    batch.vertex(x - o, y, z - o, 0, 1, 0, color, kind, 0);
    batch.tri(a, a + 1, a + 2);
    batch.tri(a, a + 2, a + 3);
  };

  const clip = (count: number, axis: number, offset: number, sign: number) => {
    let out = 0;
    for (let k = 0; k < count; k += 1) {
      const n = (k + 1) % count;
      const a = (from[k * SIZE + axis] - offset) * sign;
      const b = (from[n * SIZE + axis] - offset) * sign;
      if (a >= 0) {
        for (let q = 0; q < SIZE; q += 1) to[out * SIZE + q] = from[k * SIZE + q];
        out += 1;
      }
      if (a >= 0 !== b >= 0) {
        const t = a / (a - b);
        for (let q = 0; q < SIZE; q += 1) {
          to[out * SIZE + q] = from[k * SIZE + q] + (from[n * SIZE + q] - from[k * SIZE + q]) * t;
        }
        to[out * SIZE + axis] = offset;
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
      from[k * SIZE] = i + CELL_X[k] * STEP + minX;
      from[k * SIZE + 1] = j + CELL_Z[k] * STEP + minZ;
      // Corners nearest to another road would smear the kerb joints.
      from[k * SIZE + 2] = Math.abs(along[at] - base) < 5 ? along[at] : base;
      from[k * SIZE + 3] = value[k];
      from[k * SIZE + 4] = wet[k];
    }
    let count = 4;
    if (low > -Infinity) count = clip(count, 3, low, 1);
    if (count > 2 && high < Infinity) count = clip(count, 3, high, -1);
    if (count > 2 && band === LAND) count = clip(count, 4, 0, 1);
    if (count < 3) return;
    const [color, kind] = dressing(i + minX, j + minZ, band);
    const first = batch.vertices;
    for (let k = 0; k < count; k += 1) {
      const at = k * SIZE;
      batch.vertex(from[at], y, from[at + 1], 0, 1, 0, color, kind, from[at + 2]);
    }
    for (let k = 2; k < count; k += 1) batch.tri(first, first + k - 1, first + k);

    const skirt = (axis: number, level: number, bottom: number, tint: Rgb, face: number) => {
      for (let k = 0; k < count; k += 1) {
        const a = k * SIZE;
        const b = ((k + 1) % count) * SIZE;
        if (from[a + axis] !== level || from[b + axis] !== level) continue;
        batch.quad(
          [from[a], bottom, from[a + 1]],
          [from[b], bottom, from[b + 1]],
          [from[b], y, from[b + 1]],
          [from[a], y, from[a + 1]],
          tint,
          [face, 0.45, face, 0.45]
        );
      }
    };
    // Upright faces: the kerb over the gutter, the causeway over the lake, and the lake's bank.
    if (band === 2) skirt(3, low, ROAD_Y, kerb, SURFACE.kerb);
    if (band === 3) {
      skirt(3, high, Math.min(...wet) < 0 ? DEEP : LAND_Y, BANK, SURFACE.plain);
    }
    if (band === LAND) skirt(4, 0, DEEP, BANK, SURFACE.plain);
  };

  for (let j = j0; j + STEP <= j1; j += STEP) {
    run.fill(0);
    for (let i = i0; i <= i1; i += STEP) {
      const cell = j * nx + i;
      let whole = -1;
      let least = Infinity;
      let most = -Infinity;
      let dry = false;
      let drowned = false;
      if (i + STEP <= i1) {
        for (let k = 0; k < 4; k += 1) {
          const at = cell + (CELL_X[k] + CELL_Z[k] * nx) * STEP;
          value[k] = edge[at];
          wet[k] = shore[at];
        }
        least = Math.min(...value);
        most = Math.max(...value);
        dry = Math.min(...wet) >= 0;
        drowned = Math.max(...wet) < 0;
        if (most <= GUTTER) whole = 0;
        else if (least >= KERB && most <= SIDEWALK_WIDTH && dry) whole = 3;
        else if (least >= SIDEWALK_WIDTH && dry) whole = LAND;
      }
      const grassy = (field.flags[cell] & GREEN) > 0;
      [0, 3, LAND].forEach((band) => {
        if (
          run[band] &&
          (whole !== band || run[band] >= 36 || (band === LAND && grassy !== lawn))
        ) {
          rows(i - run[band], j, run[band], band);
          run[band] = 0;
        }
      });
      lawn = grassy;
      if (whole >= 0) run[whole] += STEP;
      else if (least < Infinity) {
        for (let band = 0; band < 5; band += 1) {
          if (band === LAND && drowned) continue;
          if (most > BANDS[band].low && least < BANDS[band].high) partial(i, j, cell, band);
        }
      }
    }
  }
};

type At = (x: number, z: number) => Batch;

const PLOTS: Record<DistrictId, string[]> = {
  "old-city": ["#8d7c6c", "#93836e", "#81756a"],
  lakefront: ["#93897b", "#968466"],
  "shyamla-hills": ["#8b7355", "#8c8069"],
  "new-bhopal": ["#8d8d8a", "#95897a"],
};

/** A paved forecourt around each building, reaching the back of the sidewalk. */
export const drawPlots = (world: World, field: Field, at: At) => {
  world.buildings.forEach((b) => {
    const list = PLOTS[b.district];
    const w = b.width / 2 + 0.7;
    const d = b.depth / 2 + 1.05;
    const sin = Math.sin(b.heading);
    const cos = Math.cos(b.heading);
    const wet = [-w, 0, w].some((u) =>
      [-d, 0, d].some((v) => {
        const x = b.x + u * cos + v * sin;
        const z = b.z - u * sin + v * cos;
        return field.flagsAt(x, z) & WATER || field.edgeAt(x, z) < SIDEWALK_WIDTH - 0.6;
      })
    );
    if (wet) return;
    // Neighbouring plots overlap: a different height for each keeps them from flickering.
    const y = LAND_Y + 0.004 + (b.id % 5) * 0.003;
    const batch = at(b.x, b.z);
    batch.within(b.x, 0, b.z, b.heading, () =>
      batch.mat(0, y, 0, w * 2, d * 2, list[b.id % list.length], [
        SURFACE.plain,
        0,
        SURFACE.plain,
        0,
      ])
    );
  });
};

const PAINT = [SURFACE.paint, 0, SURFACE.paint, 0] as const;

/** Zebras, stop lines and lane paint. Everything ends short of the junctions. */
export const drawMarkings = (world: World, field: Field, at: At) => {
  /** Where two roads merge at a sharp angle, each spot takes paint from the nearer one only. */
  const owns = (road: WorldRoad, x: number, z: number) => {
    const cell = field.cell(x, z);
    return cell >= 0 && world.roads[field.owner[cell]] === road;
  };
  const paper = rgb("#cfc6b4");
  const amber = rgb("#c79434");
  const bar = (x: number, z: number, heading: number, w: number, l: number, tint: Rgb) => {
    const batch = at(x, z);
    batch.within(x, 0, z, heading, () => batch.mat(0, PAINT_Y, 0, w, l, tint, PAINT));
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
      line(-0.22, 2, 0, 0.14, amber);
      line(0.22, 2, 0, 0.14, amber);
      line(road.width / 2 - 0.65, 3, 5, 0.12, paper);
      line(-road.width / 2 + 0.65, 3, 5, 0.12, paper);
    } else {
      line(0, 2.4, 3.4, 0.17, paper);
    }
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
