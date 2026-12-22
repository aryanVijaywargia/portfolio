import type { DistrictId } from "lib/boring/map/types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import { SIDEWALK_WIDTH, type World } from "lib/boring/world/world";

import { PALETTE } from "../toon";
import type { Atlas } from "./atlas";
import { type Batch, shade } from "./batch";
import { ANCHOR, BLOCKED, BUILT, CROSSING, EDGE_LIMIT, type Field, GREEN, LANDMARK, PROP, RAIL, WATER } from "./field";
import type { PlantKind, Plants } from "./plants";

type At = (x: number, z: number) => Batch;
type Scene = { world: World; field: Field; plants: Plants; at: At; atlas: Atlas; share: number };

const TREES: Record<DistrictId, { wild: number; street: number; kinds: PlantKind[] }> = {
  "old-city": { wild: 0.22, street: 0.12, kinds: ["neem", "neem", "gulmohar"] },
  lakefront: { wild: 0.26, street: 0.5, kinds: ["palm", "palm", "neem", "gulmohar"] },
  "shyamla-hills": { wild: 0.6, street: 0.75, kinds: ["neem", "neem", "neem", "gulmohar"] },
  "new-bhopal": { wild: 0.32, street: 0.42, kinds: ["neem", "gulmohar", "gulmohar", "palm"] },
};

const bench = (b: Batch) => {
  b.block(0, 0, 0, 1.7, 0.5, 0.42, "#a9693f", { ink: 0.05, top: "#c98a56" });
  b.block(0, 0.42, -0.24, 1.7, 0.12, 0.5, "#a9693f", { ink: 0.05 });
};

const busStop = (b: Batch, atlas: Atlas, wide: number) => {
  [-1, 1].forEach((side) =>
    b.block(side * wide * 0.44, 0, -0.45, 0.14, 0.14, 2.5, "#3e484f", { ink: 0.04 })
  );
  b.block(0, 0.5, -0.5, wide * 0.88, 0.08, 1.4, "#9fc4c4", { ink: 0.04 });
  b.block(0, 0.35, -0.15, wide * 0.7, 0.42, 0.12, PALETTE.mustard, { ink: 0.04 });
  b.block(0, 2.5, 0, wide, 1.7, 0.16, PALETTE.coral, { ink: 0.07 });
  b.mat(0, 2.67, 0, wide - 0.5, 1.2, "#e9836f");
  b.panel(0, 0, 0.75, -0.44, 2.2, 0.55, "#ffffff", atlas.names["upper-lake"]);
};

/** Handcart or small stall with a striped cloth roof. */
const stall = (b: Batch, atlas: Atlas, random: () => number) => {
  const cloth = atlas.stripes[Math.floor(random() * 5)];
  b.block(0, 0.35, 0, 2.1, 1, 0.5, "#9a6a42", { ink: 0.05, top: "#bd8a57" });
  const heap = ["#d85a45", "#e08a35", "#e9b949", "#7c9a5a", "#c2497a"];
  for (let k = 0; k < 4; k += 1) {
    const tint = heap[Math.floor(random() * heap.length)];
    b.block((k - 1.5) * 0.5, 0.85, 0.1, 0.42, 0.7, 0.26, tint, { ink: 0.03 }, 0.2, 0.35);
  }
  [-0.95, 0.95].forEach((x) => {
    b.block(x, 0, -0.42, 0.08, 0.08, 2.3, "#5b4a3d", { ink: 0.03 });
    b.block(x, 0, 0.42, 0.08, 0.08, 2, "#5b4a3d", { ink: 0.03 });
    b.cylinder(x * 0.7, 0, 0.3, 0.28, 0.12, 6, PALETTE.ink, { ink: 0 });
  });
  b.awning(0, 2.4, -0.6, 2.5, 1.3, 0.4, "#ffffff", cloth);
};

/** Portfolio stall behind the sidewalk. Its own mustard livery, unlike any shop. */
const kiosk = (b: Batch, atlas: Atlas, id: string) => {
  b.block(0, 0, 0, 2.9, 1.5, 0.95, "#2c6f77", { ink: 0.07, top: "#f0dcae" });
  b.block(0, 0, -0.6, 2.9, 0.3, 2.5, "#f0dcae", { ink: 0.07 });
  [-1.35, 1.35].forEach((x) =>
    b.block(x, 0.95, 0.62, 0.14, 0.14, 1.55, PALETTE.ink, { ink: 0.02 })
  );
  b.panel(0, 0, 1.05, -0.43, 2.4, 1.2, "#ffffff", atlas.goods[1]);
  b.block(0, 2.5, 0, 3.3, 1.9, 0.18, PALETTE.mustard, { ink: 0.08 });
  b.awning(0, 2.62, 0.95, 3.3, 0.6, 0.3, "#ffffff", atlas.stripes[3]);
  // Leaning sign on the roof, so the name reads from the high camera.
  b.quad(
    [-1.6, 2.72, 0.75],
    [1.6, 2.72, 0.75],
    [1.6, 3.32, 0.1],
    [-1.6, 3.32, 0.1],
    "#ffffff",
    atlas.names[id]
  );
  b.inkSheet([-1.7, 2.64, 0.82], [1.7, 2.64, 0.82], [1.7, 3.36, 0.02], [-1.7, 3.36, 0.02]);
  b.block(0, 3.4, -0.5, 0.9, 0.2, 0.9, PALETTE.coral, { ink: 0.06, yaw: Math.PI / 4 }, 0.1, 0.2);
};

export const wayfinder = (b: Batch, atlas: Atlas, id: string, wide = 3.2) => {
  [-0.38, 0.38].forEach((u) => b.block(u * wide, 0, 0, 0.13, 0.13, 1.5, "#5b6166", { ink: 0.04 }));
  const h = wide / 3;
  b.quad(
    [-wide / 2, 1.3, 0.3],
    [wide / 2, 1.3, 0.3],
    [wide / 2, 1.3 + h * 0.85, -0.25],
    [-wide / 2, 1.3 + h * 0.85, -0.25],
    "#ffffff",
    atlas.names[id]
  );
  b.inkSheet(
    [-wide / 2 - 0.08, 1.2, 0.34],
    [wide / 2 + 0.08, 1.2, 0.34],
    [wide / 2 + 0.08, 1.36 + h * 0.85, -0.35],
    [-wide / 2 - 0.08, 1.36 + h * 0.85, -0.35]
  );
};

const billboard = (b: Batch, atlas: Atlas, random: () => number) => {
  [-1.9, 1.9].forEach((x) => b.block(x, 0, -0.1, 0.22, 0.22, 3, "#51494a", { ink: 0.05 }));
  b.block(0, 2.6, 0, 6, 0.25, 2.8, "#51494a", { ink: 0.07 });
  b.panel(
    0,
    0,
    2.7,
    0.15,
    5.8,
    2.6,
    "#ffffff",
    atlas.billboards[Math.floor(random() * atlas.billboards.length)]
  );
};

/** Mission stalls first, so nothing else claims their ground. */
export const drawKiosks = ({ world, field, at, atlas }: Scene) => {
  world.data.anchors.forEach((anchor) => {
    if (anchor.kind !== "mission" && anchor.kind !== "spawn") return;
    const dx = anchor.p[0] - anchor.roadP[0];
    const dz = anchor.p[1] - anchor.roadP[1];
    const length = Math.hypot(dx, dz);
    const half = world.roads.find((road) => road.id === anchor.road)!.width / 2;
    const out = half + SIDEWALK_WIDTH + 1.05;
    const x = anchor.roadP[0] + (dx / length) * out;
    const z = anchor.roadP[1] + (dz / length) * out;
    const batch = at(x, z);
    batch.within(x, 0, z, Math.atan2(-dx, -dz), () => kiosk(batch, atlas, anchor.id));
    field.mark(x, z, 2.5, PROP);
  });
};

/** Lamps on the kerb; trees, shelters, stalls and signs behind the sidewalk. */
export const drawStreetFurniture = (scene: Scene) => {
  const { world, field, plants, at, atlas, share } = scene;
  const random = createSeededRandom("street-furniture");
  world.roads.forEach((road) => {
    const path = world.roadPath(road);
    const half = road.width / 2;
    const plan = TREES[road.district];
    const main = road.cls === "primary" || road.cls === "secondary";
    [1, -1].forEach((side) => {
      const spot = (s: number, out: number) => {
        const { x, z, heading } = path.at(s);
        const u = (half + out) * side;
        return {
          x: x + Math.cos(heading) * u,
          z: z - Math.sin(heading) * u,
          // Faces the road.
          yaw: heading - (side * Math.PI) / 2,
        };
      };
      const mast = 30;
      for (let s = side === 1 ? 10 : 25; s < path.length - 8; s += mast) {
        const p = spot(s, 0.55);
        const kerbside = field.edgeAt(p.x, p.z) < 1.2 && !world.onRoad(p.x, p.z, 0.35);
        if (kerbside && field.free(p.x, p.z, 0.6, 0, CROSSING | ANCHOR | RAIL | PROP)) {
          plants.add("lamp", p.x, p.z, 1, p.yaw, 1, 0.16);
        }
      }
      for (let s = 9; s < path.length - 9; s += 9 + random() * 7) {
        const roll = random();
        const keep = random() < share;
        const deep = spot(s, SIDEWALK_WIDTH + 1.15);
        const near = spot(s, SIDEWALK_WIDTH + 0.75);
        const { yaw } = near;
        const put = (p: { x: number; z: number }, r: number, draw: (b: Batch) => void) => {
          if (!field.free(p.x, p.z, r, SIDEWALK_WIDTH + 0.5)) return false;
          const batch = at(p.x, p.z);
          batch.within(p.x, 0, p.z, yaw, () => draw(batch));
          field.mark(p.x, p.z, r, PROP);
          return true;
        };
        if (main && roll < 0.05) put(deep, 2.4, (b) => busStop(b, atlas, 4.6));
        else if (main && road.district === "new-bhopal" && roll < 0.1) {
          put(spot(s, SIDEWALK_WIDTH + 2.2), 3, (b) => billboard(b, atlas, random));
        } else if (road.district === "old-city" && roll < 0.42) {
          if (keep) put(near, 1, (b) => stall(b, atlas, random));
        } else if (road.district === "lakefront" && roll < 0.3) {
          if (keep) put(near, 1, bench);
        } else if (road.district === "new-bhopal" && roll < 0.2) {
          if (keep) put(near, 1, (b) => (roll < 0.16 ? stall(b, atlas, random) : bench(b)));
        } else if (keep && random() < plan.street) {
          const p = spot(s, SIDEWALK_WIDTH + 0.95);
          if (field.free(p.x, p.z, 0.9, SIDEWALK_WIDTH + 0.6)) {
            const kind = plan.kinds[Math.floor(random() * plan.kinds.length)];
            plants.add(kind, p.x, p.z, 0.72 + random() * 0.2, random() * 6.3, 0.9 + random() * 0.2);
            field.mark(p.x, p.z, 1, PROP);
            field.mark(p.x, p.z, 2, 0, 6);
          }
        }
      }
    });
  });
};

/** Bilingual lake signs where a road runs beside the water, and landmark signs by their gates. */
export const drawSigns = ({ world, field, at, atlas }: Scene) => {
  world.data.landmarks.forEach((landmark) => {
    if (!landmark.radius) return;
    // Walk out of the front door until the sidewalk begins, then sidestep to a free spot.
    const fx = Math.sin(landmark.heading);
    const fz = Math.cos(landmark.heading);
    for (let out = landmark.radius + 1; out < landmark.radius + 24; out += 1) {
      for (let side = -9; side <= 9; side += 3) {
        const x = landmark.p[0] + fx * out + fz * side;
        const z = landmark.p[1] + fz * out - fx * side;
        const edge = field.edgeAt(x, z);
        if (
          edge > SIDEWALK_WIDTH + 2.6 ||
          !field.free(x, z, 1.2, SIDEWALK_WIDTH + 0.6, BLOCKED & ~LANDMARK)
        )
          continue;
        const batch = at(x, z);
        batch.within(x, 0, z, landmark.heading, () => wayfinder(batch, atlas, landmark.id));
        field.mark(x, z, 1.8, PROP);
        return;
      }
    }
  });
  const random = createSeededRandom("lake-signs");
  world.walls.forEach(({ ax, az }, index) => {
    if (index % 31) return;
    const hit = world.nearestRoad(ax, az, 16);
    if (!hit) return;
    const dx = ax - hit.x;
    const dz = az - hit.z;
    const out = (hit.road.width / 2 + SIDEWALK_WIDTH + 0.8) / (Math.hypot(dx, dz) || 1);
    const x = hit.x + dx * out;
    const z = hit.z + dz * out;
    if (!field.free(x, z, 1, SIDEWALK_WIDTH + 0.4) || random() < 0.3) return;
    const lower = Math.hypot(ax + 60, az + 10) < 230 && ax > -235;
    const batch = at(x, z);
    batch.within(x, 0, z, Math.atan2(-dx, -dz), () =>
      wayfinder(batch, atlas, lower ? "lower-lake" : "upper-lake", 2.7)
    );
    field.mark(x, z, 1.6, PROP);
  });
};

/** Service wires strung between house fronts over the narrow lanes of the Old City. */
export const drawWires = ({ world, field, at }: Scene) => {
  const random = createSeededRandom("wires");
  const flags = ["#e9b949", "#df604f", "#5ca7a2", "#f5ecd7"];
  world.roads.forEach((road) => {
    if (road.district !== "old-city" || road.cls === "primary") return;
    const path = world.roadPath(road);
    for (let s = 14; s < path.length - 12; s += 6 + random() * 9) {
      const { x, z, heading } = path.at(s);
      const reach = road.width / 2 + 5.4;
      const ends = [1, -1].map((side) => {
        const px = x + Math.cos(heading + side * 0.12) * reach * side;
        const pz = z - Math.sin(heading + side * 0.12) * reach * side;
        return {
          px,
          pz,
          wall: field.flagsAt(px, pz) & BUILT,
          height: field.tall[Math.max(0, field.cell(px, pz))],
        };
      });
      if (!ends[0].wall || !ends[1].wall) continue;
      const y = Math.min(6, ends[0].height, ends[1].height) - 0.4;
      const batch = at(x, z);
      const festive = random() < 0.45;
      const count = 8;
      const point = (t: number) => ({
        x: ends[0].px + (ends[1].px - ends[0].px) * t,
        z: ends[0].pz + (ends[1].pz - ends[0].pz) * t,
        y: y - 0.7 * 4 * t * (1 - t),
      });
      for (let k = 0; k < count; k += 1) {
        const a = point(k / count);
        const b = point((k + 1) / count);
        batch.strip(a.x, a.y, a.z, b.x, b.y, b.z, 0.07, PALETTE.ink);
        if (festive) {
          batch.block(
            (a.x + b.x) / 2,
            (a.y + b.y) / 2 - 0.42,
            (a.z + b.z) / 2,
            0.05,
            0.05,
            0.42,
            flags[k % 4],
            { ink: 0.03, yaw: heading },
            0.5,
            0.05
          );
        }
      }
    }
  });
};

/** Stepped laterite outcrops in the hill interiors, well back from the roads. */
export const drawHills = ({ world, field, plants, at }: Scene) => {
  const random = createSeededRandom("hills");
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  for (let gx = minX + 20; gx < maxX - 20; gx += 21) {
    for (let gz = minZ + 20; gz < maxZ - 20; gz += 21) {
      const x = gx + (random() - 0.5) * 12;
      const z = gz + (random() - 0.5) * 12;
      const r = 6 + random() * 5;
      const tiers = 2 + Math.floor(random() * 2.4);
      if (random() < 0.62 || field.district(x, z) !== "shyamla-hills") continue;
      if (!field.free(x, z, r + 1.5, Math.min(EDGE_LIMIT - 0.5, r + 6))) continue;
      const batch = at(x, z);
      const rock = shade("#b07a55", 0.9 + random() * 0.2);
      let y = 0;
      for (let t = 0; t < tiers; t += 1) {
        const rise = 1 + random() * 0.8;
        const radius = r * (1 - t / (tiers + 0.4));
        const ox = (random() - 0.5) * t * 2.4;
        batch.lathe(
          x + ox,
          y,
          z,
          [
            [radius, 0],
            [radius * 0.93, rise],
          ],
          9,
          t % 2 ? shade(rock, 1.12) : rock,
          {
            ink: 0.1,
            flat: true,
            lump: 0.13,
            yaw: random() * 6,
            top: t === tiers - 1 ? "#93a35c" : "#a99a62",
          }
        );
        y += rise;
        const a = random() * 6.3;
        const lip = radius * 0.84;
        if (random() < 0.7)
          plants.add(
            "shrub",
            x + ox + Math.sin(a) * lip,
            z + Math.cos(a) * lip,
            0.8 + random() * 0.5,
            a,
            1,
            y
          );
      }
      if (random() < 0.75)
        plants.add(
          "neem",
          x,
          z,
          0.75 + random() * 0.35,
          random() * 6,
          0.92 + random() * 0.15,
          y - 0.1
        );
      for (let k = 0; k < 3; k += 1) {
        const a = random() * 6.3;
        batch.blob(
          x + Math.sin(a) * (r + 0.6),
          0.2,
          z + Math.cos(a) * (r + 0.6),
          0.8,
          0.6,
          0.7,
          rock,
          { ink: 0.06, detail: 0 }
        );
      }
      field.mark(x, z, r + 1, PROP, Math.ceil(y));
    }
  }
};

/** Trees, shrubs and rocks away from the streets: thick in parks and hills, thin in town. */
export const drawWilds = ({ world, field, plants, at, share }: Scene) => {
  const random = createSeededRandom("wilds");
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  const step = 7.5;
  for (let gx = minX + 4; gx < maxX - 4; gx += step) {
    for (let gz = minZ + 4; gz < maxZ - 4; gz += step) {
      const x = gx + (random() - 0.5) * 6;
      const z = gz + (random() - 0.5) * 6;
      const roll = random();
      const size = random();
      const yaw = random() * 6.3;
      const which = random();
      const lean = random();
      if (lean > share || !field.free(x, z, 1, SIDEWALK_WIDTH + 1.2)) continue;
      const park = (field.flagsAt(x, z) & GREEN) > 0;
      const plan = TREES[field.district(x, z)];
      const chance = park ? 0.46 : plan.wild;
      const tint = 0.88 + size * 0.24;
      if (roll < chance && field.free(x, z, 2.4, SIDEWALK_WIDTH + 1.8)) {
        const kind = plan.kinds[Math.floor(which * plan.kinds.length)];
        plants.add(kind, x, z, 0.8 + size * 0.42, yaw, tint);
        field.mark(x, z, 1, PROP);
        field.mark(x, z, 2, 0, 7);
      } else if (roll < chance + 0.2) {
        plants.add("shrub", x, z, 0.7 + size * 0.7, yaw, tint);
      } else if (roll < chance + 0.5) {
        for (let k = 0; k < 3; k += 1) {
          const a = yaw + k * 2.1;
          const tx = x + Math.sin(a) * 0.9 * k;
          const tz = z + Math.cos(a) * 0.9 * k;
          if (!field.free(tx, tz, 0.5, SIDEWALK_WIDTH + 0.4)) continue;
          plants.add("tuft", tx, tz, 0.9 + size, a, tint);
        }
      } else if (roll < chance + 0.55) {
        at(x, z).blob(x, 0.15, z, 0.5 + size * 0.7, 0.4 + size * 0.3, 0.6, "#a3917a", {
          ink: 0.05,
          detail: 0,
        });
      }
    }
  }
};

/** Rowing boats on the Upper Lake; lily pads on the Lower Lake and ponds. */
export const drawWaterLife = ({ world, field, at }: Scene) => {
  const random = createSeededRandom("lake-life");
  const hulls = ["#df604f", "#e9b949", "#f5ecd7", "#3c6499"];
  world.data.waters.forEach(({ pts, name }) => {
    const open = name === "Upper Lake";
    pts.forEach(([px, pz], i) => {
      const angle = random() * 6.3;
      const out = open ? 9 + random() * 26 : 4 + random() * 7;
      const x = px + Math.sin(angle) * out;
      const z = pz + Math.cos(angle) * out;
      if (field.cell(x, z) < 0) return;
      const wet = [0, 1.6, 3.1, 4.7].every(
        (a) => field.flagsAt(x + Math.sin(a) * 3.4, z + Math.cos(a) * 3.4) & WATER
      );
      if (!wet || field.edgeAt(x, z) < 6) return;
      const batch = at(x, z);
      if (open) {
        if (i % 2) return;
        batch.within(x, 0.02, z, random() * 6.3, () => {
          const tint = hulls[Math.floor(random() * hulls.length)];
          batch.block(0, 0, 0, 0.8, 2.6, 0.5, tint, { ink: 0.06 }, 1.3, 3.6);
          batch.mat(0, 0.52, 0, 0.95, 3, "#7a5638");
          [-0.7, 0.6].forEach((v) =>
            batch.block(0, 0.5, v, 1.2, 0.34, 0.09, "#d9b98a", { ink: 0.03 })
          );
        });
        return;
      }
      for (let k = 0; k < 7; k += 1) {
        const lx = x + (random() - 0.5) * 5;
        const lz = z + (random() - 0.5) * 5;
        const r = 0.35 + random() * 0.4;
        batch.disc(lx, 0.05, lz, r + 0.07, 8, "#2f5a4a");
        batch.disc(lx, 0.07, lz, r, 8, k % 3 ? "#7fa852" : "#94b65a");
        if (k % 3 === 0)
          batch.blob(lx, 0.14, lz, 0.2, 0.16, 0.2, "#e58aa8", { ink: 0.03, detail: 0 });
      }
    });
  });
};
