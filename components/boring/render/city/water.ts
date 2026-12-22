import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { World } from "lib/boring/world/world";

import { type Batch, FINISH, mix, rgb } from "./batch";
import type { Field } from "./field";
import { fillPolygon, LAND_Y, WATER_Y } from "./flat";
import type { Plants } from "./plants";

type At = (x: number, z: number) => Batch;

export const drawLakes = (world: World, batch: Batch) =>
  world.data.waters.forEach(({ pts }) => fillPolygon(batch, pts, WATER_Y, rgb("#ffffff"), 0));

const STONE = "#8d8171";
const RAIL_BLUE = "#5f7f8c";
const POST = "#b9b1a1";

/**
 * Lake edges. Beside a road: a promenade railing on a stone kerb, with steps down to the water in
 * places. Elsewhere: a low bund with boulders and reeds.
 */
export const drawShore = (world: World, field: Field, plants: Plants, at: At, trimAt: At) => {
  const random = createSeededRandom("lake-walls");
  let steps = 0;
  world.walls.forEach(({ ax, az, bx, bz }) => {
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const length = Math.hypot(bx - ax, bz - az);
    if (field.cell(x, z) < 0 || length < 0.2) return;
    const edge = field.edgeAt(x, z);
    // Local +X runs along the wall and +Z looks over the water.
    let yaw = Math.atan2(-(bz - az), bx - ax);
    const wet = (side: number) =>
      field.shoreAt(x + Math.sin(yaw) * 1.8 * side, z + Math.cos(yaw) * 1.8 * side) < 0;
    if (!wet(1) && wet(-1)) yaw += Math.PI;
    const batch = at(x, z);
    const long = length + 0.12;
    if (steps > 0) steps -= 1;
    else if (random() < 0.03 && edge > 3.4 && edge < 14) steps = 4;
    batch.within(x, LAND_Y, z, yaw, () => {
      if (edge > 13) {
        batch.finish = FINISH.wall;
        batch.block(0, -1.2, 0, long, 0.8, 1.55, mix(STONE, "#6f6656", random()), {}, long, 0.5);
        const size = 0.35 + random() * 0.6;
        batch.blob(
          (random() - 0.5) * length,
          -0.55,
          0.8 + random(),
          size,
          size * 0.7,
          size,
          "#7d7263",
          {
            detail: 0,
            lump: 0.2,
          }
        );
        for (let k = 0; k < 2; k += 1) {
          if (random() < 0.55) continue;
          const u = (random() - 0.5) * length;
          const v = 0.9 + random() * 1.6;
          const sin = Math.sin(yaw);
          const cos = Math.cos(yaw);
          plants.add(
            "reed",
            x + u * cos + v * sin,
            z - u * sin + v * cos,
            0.8 + random() * 0.6,
            random() * 6,
            0.85 + random() * 0.3,
            WATER_Y
          );
        }
        return;
      }
      batch.finish = FINISH.wall;
      if (steps > 0) {
        // Ghat: broad steps going down into the lake.
        for (let k = 0; k < 4; k += 1) {
          batch.block(
            0,
            -1.2,
            0.3 + k * 0.62,
            long,
            0.66,
            1.2 - k * 0.19,
            k % 2 ? "#a39378" : "#998a70"
          );
        }
        return;
      }
      batch.block(0, -1.2, 0, long, 0.46, 1.5, STONE);
      batch.block(0, 0.3, 0, long, 0.54, 0.07, "#a59a88");
      batch.finish = FINISH.clean;
      batch.block(-length / 2, 0.3, 0, 0.24, 0.24, 0.86, POST);
      batch.finish = FINISH.paint;
      [0.6, 1.0].forEach((y) => batch.block(0, y, 0, length, 0.055, 0.055, RAIL_BLUE));
      const near = trimAt(x, z);
      near.within(x, LAND_Y, z, yaw, () => {
        near.finish = FINISH.paint;
        near.block(0, 0.8, 0, length, 0.04, 0.04, RAIL_BLUE);
        near.block(0, 0.37, 0, 0.07, 0.07, 0.68, RAIL_BLUE);
        near.finish = FINISH.clean;
        near.block(-length / 2, 1.16, 0, 0.32, 0.32, 0.07, POST, {}, 0.2, 0.2);
      });
    });
  });
};

const HULLS = ["#8c4238", "#b98a3e", "#d3cbbb", "#35566f", "#4c6b4a"];

/** Wooden boats moored along the Upper Lake, and lily pads on the still water of the Lower Lake. */
export const drawBoats = (world: World, field: Field, at: At) => {
  const random = createSeededRandom("lake-life");
  world.data.waters.forEach(({ pts, name }) => {
    const open = name === "Upper Lake";
    pts.forEach(([px, pz]) => {
      const angle = random() * 6.3;
      const out = open ? 6 + random() * 22 : 4 + random() * 7;
      const x = px + Math.sin(angle) * out;
      const z = pz + Math.cos(angle) * out;
      if (field.cell(x, z) < 0 || field.shoreAt(x, z) > -3.4 || field.edgeAt(x, z) < 6) return;
      const batch = at(x, z);
      if (open) {
        if (random() < 0.35) return;
        const tint = HULLS[Math.floor(random() * HULLS.length)];
        batch.within(x, WATER_Y - 0.12, z, random() * 6.3, () => boat(batch, tint));
        return;
      }
      batch.finish = FINISH.cloth;
      for (let k = 0; k < 9; k += 1) {
        const r = 0.25 + random() * 0.35;
        const lx = x + (random() - 0.5) * 6;
        const lz = z + (random() - 0.5) * 6;
        batch.disc(lx, WATER_Y + 0.012 + k * 0.002, lz, r, 9, k % 3 ? "#4d6b34" : "#64803d");
      }
    });
  });
};

/** Open rowing boat, bow and stern drawn up to points. */
const boat = (b: Batch, tint: string) => {
  b.finish = FINISH.paint;
  // Half-width, height of the gunwale and position of each rib from stern to bow.
  const ribs = [
    [0.12, 0.72, -2.1],
    [0.5, 0.56, -1.4],
    [0.68, 0.5, -0.4],
    [0.66, 0.5, 0.5],
    [0.42, 0.6, 1.5],
    [0.05, 0.82, 2.3],
  ];
  for (let k = 0; k + 1 < ribs.length; k += 1) {
    const [w0, h0, z0] = ribs[k];
    const [w1, h1, z1] = ribs[k + 1];
    [1, -1].forEach((side) => {
      const low = 0.55;
      const a = [w0 * low * side, 0, z0] as const;
      const c = [w1 * low * side, 0, z1] as const;
      const d = [w1 * side, h1, z1] as const;
      const e = [w0 * side, h0, z0] as const;
      if (side > 0) {
        b.quad(c, a, e, d, tint);
        b.quad(a, c, d, e, "#6d4e36");
      } else {
        b.quad(a, c, d, e, tint);
        b.quad(c, a, e, d, "#6d4e36");
      }
    });
    b.quad(
      [-w0 * 0.6, 0.12, z0],
      [w0 * 0.6, 0.12, z0],
      [w1 * 0.6, 0.12, z1],
      [-w1 * 0.6, 0.12, z1],
      "#59402d"
    );
  }
  b.finish = FINISH.wall;
  [-1, 0.1, 1].forEach((z) => b.block(0, 0.36, z, 1.05, 0.24, 0.05, "#8a6a48"));
  b.within(0.2, 0.44, 0.3, 0.25, () => b.block(0, 0, 0, 0.06, 2.6, 0.05, "#8a6a48"));
};
