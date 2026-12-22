import * as THREE from "three";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { World } from "lib/boring/world/world";

import { PALETTE } from "../toon";
import { Batch, shade } from "./batch";
import { WATER, type Field } from "./field";
import { fillPolygon } from "./flat";

const TEXEL = 2;
export const SHORE_REACH = 14;

/** Upper Lake is broad open teal; Lower Lake and the ponds are greener and still. */
export const drawLakes = (world: World, batch: Batch) => {
  world.data.waters.forEach(({ pts, name }) => {
    const open = name === "Upper Lake";
    fillPolygon(batch, pts, 0, shade(open ? "#3f9aa6" : "#5c9c80", 1), open ? 0 : 1);
  });
};

/** Distance to the nearest bank, for the depth bands and the foam line. */
export const createShoreTexture = (world: World) => {
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  const nx = Math.ceil((maxX - minX) / TEXEL);
  const nz = Math.ceil((maxZ - minZ) / TEXEL);
  const data = new Uint8Array(nx * nz).fill(255);
  const reach = SHORE_REACH;
  const trace = (ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const square = dx * dx + dz * dz || 1e-9;
    const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - reach - minX) / TEXEL));
    const i1 = Math.min(nx - 1, Math.ceil((Math.max(ax, bx) + reach - minX) / TEXEL));
    const j0 = Math.max(0, Math.floor((Math.min(az, bz) - reach - minZ) / TEXEL));
    const j1 = Math.min(nz - 1, Math.ceil((Math.max(az, bz) + reach - minZ) / TEXEL));
    for (let j = j0; j <= j1; j += 1) {
      const pz = (j + 0.5) * TEXEL + minZ - az;
      for (let i = i0; i <= i1; i += 1) {
        const px = (i + 0.5) * TEXEL + minX - ax;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) / square));
        const gap = Math.hypot(px - dx * t, pz - dz * t);
        const level = (gap / reach) * 255;
        const cell = j * nx + i;
        if (level < data[cell]) data[cell] = level;
      }
    }
  };
  world.data.waters.forEach(({ pts }) => {
    pts.forEach((p, i) => {
      const q = pts[(i + pts.length - 1) % pts.length];
      trace(q[0], q[1], p[0], p[1]);
    });
  });
  world.walls.forEach(({ ax, az, bx, bz }) => trace(ax, az, bx, bz));
  const texture = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { texture, bounds: { minX, minZ, width: nx * TEXEL, depth: nz * TEXEL } };
};

/**
 * Lake edges. In town: pale-blue parapets with red caps, or dark railings, and ghat steps down to
 * the water. Away from roads: a low stone bund with reeds.
 */
export const drawLakeWalls = (world: World, field: Field, at: (x: number, z: number) => Batch) => {
  const random = createSeededRandom("lake-walls");
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  let run = 0;
  let kind: "parapet" | "railing" | "bund" = "bund";
  let ghat = false;
  world.walls.forEach(({ ax, az, bx, bz }) => {
    if (Math.max(ax, bx) < minX || Math.min(ax, bx) > maxX) return;
    if (Math.max(az, bz) < minZ || Math.min(az, bz) > maxZ) return;
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    const length = Math.hypot(bx - ax, bz - az);
    if (length < 0.2) return;
    const edge = field.edgeAt(x, z);
    if (run <= 0) {
      run = 7 + Math.floor(random() * 8);
      kind = edge > 16 ? "bund" : random() < 0.55 ? "parapet" : "railing";
      ghat = kind !== "bund" && random() < 0.35;
    }
    run -= 1;
    const causeway = edge < 3.6;
    const drawn = causeway ? "railing" : edge > 17 ? "bund" : kind === "bund" ? "parapet" : kind;
    // Local +X runs along the wall and +Z looks over the water.
    let yaw = Math.atan2(-(bz - az), bx - ax);
    const wet = (side: number) =>
      field.flagsAt(x + Math.sin(yaw) * 1.6 * side, z + Math.cos(yaw) * 1.6 * side) & WATER;
    if (!wet(1) && wet(-1)) yaw += Math.PI;
    const batch = at(x, z);
    const long = length + 0.3;
    batch.within(x, 0, z, yaw, () => {
      if (drawn === "bund") {
        batch.block(
          0,
          0,
          0,
          long,
          0.8,
          0.5,
          shade("#a5977c", 0.92 + random() * 0.16),
          { ink: 0.06 },
          long,
          0.55
        );
        if (random() < 0.3) {
          batch.blob((random() - 0.5) * 2, 0.1, 1.1, 0.7, 0.45, 0.6, "#9b907c", { detail: 0 });
        }
        if (random() < 0.35) {
          for (let k = 0; k < 4; k += 1) {
            const h = 0.9 + random() * 0.8;
            batch.block(
              (random() - 0.5) * 3,
              0,
              1 + random() * 1.4,
              0.16,
              0.16,
              h,
              "#7f9a4e",
              { ink: 0 },
              0.02,
              0.02
            );
          }
        }
        return;
      }
      if (drawn === "parapet") {
        batch.block(0, 0, 0, long, 0.34, 0.72, "#b9d3d6", { ink: 0.05 });
        batch.block(0, 0.72, 0, long, 0.5, 0.14, PALETTE.coral, { ink: 0.04 });
        batch.block(-length / 2, 0, 0, 0.55, 0.55, 1.05, "#d8e4df", {
          ink: 0.05,
          top: PALETTE.coral,
        });
      } else {
        const base = causeway ? 0 : 0.3;
        batch.block(0, 0, 0, long, 0.4, 0.3, "#cdbb9b", { ink: 0.05 });
        batch.block(0, base + 0.42, 0, long, 0.08, 0.08, "#33434d", { ink: 0 });
        batch.block(0, base + 0.82, 0, long, 0.1, 0.1, "#33434d", { ink: 0.02 });
        for (let k = 0; k < 2; k += 1) {
          batch.block(-length / 2 + (k * length) / 2, 0, 0, 0.16, 0.16, base + 1, "#33434d", {
            ink: 0.03,
          });
        }
      }
      if (ghat && !causeway && wet(1)) {
        batch.block(0, 0, 0.75, long, 1.2, 0.34, "#dcc8a2", { ink: 0.04 });
        batch.block(0, 0, 1.8, long, 1, 0.22, "#cdb68e", { ink: 0.04 });
        batch.block(0, 0, 2.7, long, 0.9, 0.11, "#b7a582", { ink: 0.04 });
      } else {
        // The shaded foot of the wall, standing in the water.
        batch.mat(0, 0.03, 0.5, long, 0.7, "#2c6470");
      }
    });
  });
};
