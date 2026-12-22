import * as THREE from "three";

import type { Point2 } from "lib/boring/map/types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { Building, BuildingStyle } from "lib/boring/world/buildings";
import type { World } from "lib/boring/world/world";

import { Batch, FINISH, rgb } from "./batch";
import { drawBuilding } from "./buildings";
import { BUILT, type Field, PAD } from "./field";
import { LAND_Y, WATER_Y } from "./flat";
import { LEAF } from "./leaves";
import { SURFACE } from "./materials";
import type { Scene } from "./props";

type At = (x: number, z: number) => Batch;

/** Town past the playable bounds, thinning out with distance. Nobody can reach it. */
export const drawOutskirts = ({ world, field, shade, at, atlas, share }: Scene) => {
  const random = createSeededRandom("outskirts");
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  const styles: BuildingStyle[] = ["house", "apartment", "house", "shop"];
  let id = 100000;
  const step = 15;
  for (let gx = minX - PAD + 10; gx < maxX + PAD - 10; gx += step) {
    for (let gz = minZ - PAD + 10; gz < maxZ + PAD - 10; gz += step) {
      const dx = Math.max(minX - gx, 0, gx - maxX);
      const dz = Math.max(minZ - gz, 0, gz - maxZ);
      const out = Math.max(dx, dz);
      const x = gx + (random() - 0.5) * 4;
      const z = gz + (random() - 0.5) * 4;
      const roll = random();
      const tint = random();
      const size = random();
      const turn = random();
      if (out < 8 || roll > (0.9 - out / 220) * (0.5 + share * 0.5)) continue;
      const width = 8 + size * 5;
      const depth = 8 + tint * 3;
      if (!field.free(x, z, 7, 5) || field.shoreAt(x, z) < 9) continue;
      const building: Building = {
        id: (id += 1),
        district: field.district(x, z),
        style: styles[Math.floor(roll * 97) % styles.length],
        x,
        z,
        // Fronts look back at the town.
        heading: Math.atan2(-330 - x, -90 - z) + (turn - 0.5) * 0.4,
        width,
        depth,
        height: 5 + size * 7 + (tint > 0.8 ? 4 : 0),
        tint,
      };
      const batch = at(x, z);
      // Too far out to throw a shadow into the live shadow map.
      batch.as("skin", () => drawBuilding(batch, batch, building, atlas, "backdrop"));
      shade.block(building);
      field.mark(x, z, 6.5, BUILT);
    }
  }
};

/** Striped barrier where each street out of the lakefront is closed. */
export const drawBarricades = (world: World, at: At) => {
  world.data.closures.forEach(({ p: [x, z], heading, width }) => {
    const batch = at(x, z);
    batch.within(x, 0.05, z, heading + Math.PI, () => {
      const wide = width;
      const count = Math.round(wide / 1.9);
      for (let k = 0; k < count; k += 1) {
        const u = ((k + 0.5) / count - 0.5) * wide;
        batch.finish = FINISH.wall;
        batch.block(u, 0, 0, 1.75, 0.6, 0.2, "#a39c8e");
        batch.block(u, 0.2, 0, 1.75, 0.34, 0.66, "#a39c8e", {}, 1.75, 0.18);
        batch.finish = FINISH.paint;
        for (let s = 0; s < 4; s += 1) {
          const tint = s % 2 ? "#d6cdb8" : "#a03e2f";
          batch.block(u + (s - 1.5) * 0.42, 1.05, 0, 0.42, 0.05, 0.2, tint);
        }
        [-0.8, 0.8].forEach((v) => batch.block(u + v, 0.8, 0, 0.06, 0.06, 0.48, "#5a5752"));
      }
    });
  });
};

const EDGE = 1900;

/** Open country from the end of the detailed ground out to the hills. */
export const drawCountry = (field: Field, batch: Batch) => {
  const x0 = field.minX;
  const z0 = field.minZ;
  const x1 = x0 + field.nx - 1;
  const z1 = z0 + field.nz - 1;
  const low = WATER_Y - 0.25;
  const tint = rgb("#7d7350");
  const kind = [SURFACE.plain, 0, SURFACE.plain, 0] as const;
  const slab = (ax: number, az: number, bx: number, bz: number) =>
    batch.quad([ax, low, bz], [bx, low, bz], [bx, low, az], [ax, low, az], tint, kind);
  slab(x0 - EDGE, z0 - EDGE, x1 + EDGE, z0);
  slab(x0 - EDGE, z1, x1 + EDGE, z1 + EDGE);
  slab(x0 - EDGE, z0, x0, z1);
  slab(x1, z0, x1 + EDGE, z1);
};

/**
 * Cut-out rows of trees and rooftops: along the far shores, and around the town where the detailed
 * ground ends.
 */
export const createTreeline = (world: World, field: Field, material: THREE.Material) => {
  const batch = new Batch(LEAF.bark);
  const random = createSeededRandom("treeline");
  batch.finish = [0.9, 0, 0, 0.35];
  const [u0, v0, u1, v1] = LEAF.skyline;
  const color = rgb("#a9ab93");
  const card = (a: Point2, b: Point2, foot: number, high: number) => {
    const flip = random() < 0.5;
    const first = batch.vertices;
    const [l, r] = flip ? [u1, u0] : [u0, u1];
    batch.vertex(a[0], foot, a[1], 0, 1, 0, color, l, v0);
    batch.vertex(b[0], foot, b[1], 0, 1, 0, color, r, v0);
    batch.vertex(b[0], foot + high, b[1], 0, 1, 0, color, r, v1);
    batch.vertex(a[0], foot + high, a[1], 0, 1, 0, color, l, v1);
    batch.tri(first, first + 1, first + 2);
    batch.tri(first, first + 2, first + 3);
  };
  const row = (a: Point2, b: Point2, high: number) => {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const parts = Math.max(1, Math.round(length / 30));
    for (let k = 0; k < parts; k += 1) {
      const at = (t: number): Point2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      card(at(k / parts), at((k + 1.15) / parts), WATER_Y - 0.4, high * (0.75 + random() * 0.5));
    }
  };
  world.data.waters.forEach(({ pts }) =>
    pts.forEach((b, i) => {
      const a = pts[(i + pts.length - 1) % pts.length];
      if (field.cell(a[0], a[1]) >= 0 && field.cell(b[0], b[1]) >= 0) return;
      row(a, b, 13);
    })
  );
  const x0 = field.minX;
  const z0 = field.minZ;
  const x1 = x0 + field.nx - 1;
  const z1 = z0 + field.nz - 1;
  const lap = 4;
  const ring: [Point2, Point2][] = [
    [
      [x0, z0],
      [x1, z0],
    ],
    [
      [x1, z0],
      [x1, z1],
    ],
    [
      [x1, z1],
      [x0, z1],
    ],
    [
      [x0, z1],
      [x0, z0],
    ],
  ];
  ring.forEach(([a, b]) => {
    const parts = 24;
    for (let k = 0; k < parts; k += 1) {
      const at = (t: number): Point2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, q] = [at(k / parts), at((k + 1) / parts)];
      const middle = at((k + 0.5) / parts);
      const inside: Point2 = [
        Math.max(x0 + lap, Math.min(x1 - lap, middle[0])),
        Math.max(z0 + lap, Math.min(z1 - lap, middle[1])),
      ];
      if (field.shoreAt(inside[0], inside[1]) < 0) continue;
      card(p, q, LAND_Y - 0.6, 12 + random() * 7);
    }
  });
  const mesh = new THREE.Mesh(batch.build().geometry, material);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = false;
  return mesh;
};
