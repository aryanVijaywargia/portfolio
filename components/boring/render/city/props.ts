import type { DistrictId, Point2 } from "lib/boring/map/types";
import type { WorldRoad } from "lib/boring/map/world-types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { Building } from "lib/boring/world/buildings";
import { SIDEWALK_WIDTH, type World } from "lib/boring/world/world";

import type { Atlas } from "./atlas";
import { type Batch, FINISH, type Part, type Point3, shade } from "./batch";
import { SITE, BLOCKED, BUILT, CROSSING, type Field, GREEN, LANDMARK, PROP } from "./field";
import { LAND_Y } from "./flat";
import type { PlantKind, Plants } from "./plants";
import type { Shade } from "./shade";

type At = (x: number, z: number) => Batch;
export type Scene = {
  world: World;
  field: Field;
  plants: Plants;
  shade: Shade;
  at: At;
  /** For small things that need not show from far away. */
  trimAt: At;
  atlas: Atlas;
  /** Share of decoration to draw, 0 to 1. */
  share: number;
};

const WALK_Y = 0.18;
const TREES: Record<DistrictId, { wild: number; street: number; kinds: PlantKind[] }> = {
  "old-city": { wild: 0.24, street: 0.4, kinds: ["neem", "neem", "peepal"] },
  lakefront: { wild: 0.34, street: 0.7, kinds: ["palm", "neem", "gulmohar", "neem", "peepal"] },
  "shyamla-hills": { wild: 0.5, street: 0.75, kinds: ["neem", "neem", "peepal", "gulmohar"] },
  "new-bhopal": { wild: 0.32, street: 0.45, kinds: ["neem", "gulmohar", "palm"] },
};

const IRON = "#4a4d4e";
const CEMENT = "#97907f";

const bench = (b: Batch) => {
  b.finish = FINISH.wall;
  [-0.62, 0.62].forEach((x) => b.block(x, 0, 0, 0.12, 0.42, 0.4, CEMENT));
  b.finish = FINISH.clean;
  [-0.16, 0, 0.16].forEach((z) => b.block(0, 0.4, z, 1.7, 0.13, 0.05, "#7d5a3b"));
  [0.62, 0.8].forEach((y) => b.block(0, y, -0.24, 1.7, 0.04, 0.12, "#7d5a3b"));
  [-0.62, 0.62].forEach((x) => b.block(x, 0.4, -0.24, 0.07, 0.06, 0.55, IRON));
};

const busStop = (b: Batch, atlas: Atlas, wide: number) => {
  b.finish = FINISH.steel;
  [-1, 1].forEach((side) => b.block(side * wide * 0.46, 0, -0.5, 0.09, 0.09, 2.5, "#7d8386"));
  b.block(0, 2.5, 0.05, wide, 1.6, 0.09, "#6f7a7d");
  b.finish = FINISH.clean;
  b.panel(0, 0, 2.38, 0.86, wide, 0.32, "#ffffff", atlas.names["upper-lake"]);
  b.block(0, 0.42, -0.25, wide * 0.8, 0.36, 0.05, "#8b9396");
  b.panel(0, 0, 0.8, -0.44, wide * 0.5, 1.3, "#ffffff", atlas.posters[0]);
  b.block(0, 0.75, -0.5, wide * 0.92, 0.06, 1.4, "#6e6a62");
};

const wheel = (b: Batch, x: number, z: number, r: number) =>
  b.within(x, r, z, Math.PI / 2, () => {
    const parts = 12;
    for (let k = 0; k < parts; k += 1) {
      const a = (k / parts) * Math.PI * 2;
      const c = ((k + 1) / parts) * Math.PI * 2;
      const at = (angle: number, reach: number, side: number): Point3 => [
        Math.cos(angle) * reach,
        Math.sin(angle) * reach,
        side,
      ];
      [0.025, -0.025].forEach((side) => {
        const [p, q] = side > 0 ? [a, c] : [c, a];
        b.quad(
          at(p, r - 0.06, side),
          at(p, r, side),
          at(q, r, side),
          at(q, r - 0.06, side),
          "#1d1b1a"
        );
      });
      b.quad(at(a, r, 0.025), at(a, r, -0.025), at(c, r, -0.025), at(c, r, 0.025), "#232120");
      if (k % 2 === 0) {
        const s = 0.012;
        b.quad([-s, 0, 0], [s, 0, 0], at(a - 0.03, r, 0), at(a + 0.03, r, 0), "#8d9091");
        b.quad([s, 0, 0], [-s, 0, 0], at(a + 0.03, r, 0), at(a - 0.03, r, 0), "#8d9091");
      }
    }
  });

/** Street vendor's handcart: four cycle wheels, a heap of fruit and a cloth roof. */
export const handcart = (b: Batch, atlas: Atlas, random: () => number) => {
  b.finish = FINISH.clean;
  b.block(0, 0.72, 0, 1.9, 1.05, 0.09, "#80603f");
  [-0.5, 0.5].forEach((z) => b.block(0, 0.81, z, 1.9, 0.05, 0.13, "#6f5236"));
  [-0.65, 0.65].forEach((x) =>
    [-0.44, 0.44].forEach((z) => {
      wheel(b, x, z, 0.3);
      b.block(x, 0.3, z, 0.05, 0.05, 0.44, "#5a4632");
    })
  );
  const fruit = ["#b5532a", "#c08a2c", "#73863a", "#9c3427", "#c9a13c"];
  b.as("detail", () => {
    for (let heap = 0; heap < 3; heap += 1) {
      const tint = fruit[Math.floor(random() * fruit.length)];
      for (let k = 0; k < 9; k += 1) {
        const ring = k < 6 ? 0.17 : 0.08;
        const a = k * (k < 6 ? 1.047 : 2.094);
        b.blob(
          (heap - 1) * 0.6 + Math.sin(a) * ring,
          k < 6 ? 0.88 : 0.98,
          Math.cos(a) * ring * 1.3,
          0.08,
          0.08,
          0.08,
          shade(tint, 0.85 + random() * 0.3),
          { lump: 0 }
        );
      }
    }
  });
  [-0.9, 0.9].forEach((x) =>
    [-0.46, 0.46].forEach((z) => b.block(x, 0.8, z, 0.04, 0.04, 1.42, "#6b5238"))
  );
  b.finish = FINISH.cloth;
  const cloth = atlas.stripes[Math.floor(random() * 5)];
  [0, Math.PI].forEach((turn) =>
    b.within(0, 0, 0, turn, () => b.awning(0, 2.42, 0, 2.2, 0.8, 0.28, "#ffffff", cloth))
  );
  b.finish = FINISH.wall;
};

const billboard = (b: Batch, atlas: Atlas, random: () => number) => {
  b.finish = FINISH.steel;
  [-2.2, 2.2].forEach((x) => b.block(x, 0, -0.1, 0.16, 0.16, 6.2, "#6b6a66"));
  [3.2, 5.8].forEach((y) => b.block(0, y, -0.12, 6, 0.08, 0.08, "#6b6a66"));
  b.finish = FINISH.clean;
  b.block(0, 3, 0, 6.1, 0.12, 3, "#4d4841");
  const art = atlas.billboards[Math.floor(random() * atlas.billboards.length)];
  b.panel(0, 0, 3.08, 0.07, 5.9, 2.84, "#ffffff", art);
};

const wayfinder = (b: Batch, atlas: Atlas, id: string, wide = 2.6) => {
  b.finish = FINISH.steel;
  [-0.42, 0.42].forEach((u) => b.block(u * wide, 0, 0, 0.08, 0.08, 2.5, "#77797a"));
  b.finish = FINISH.clean;
  const h = wide * 0.31;
  b.block(0, 1.65, 0.05, wide, 0.05, h, "#5d5a54");
  b.panel(0, 0, 1.67, 0.08, wide - 0.06, h - 0.04, "#ffffff", atlas.names[id]);
};

const planter = (b: Batch) => {
  b.finish = FINISH.wall;
  b.lathe(
    0,
    0,
    0,
    [
      [0.2, 0],
      [0.3, 0.42],
      [0.34, 0.44],
      [0.34, 0.5],
    ],
    10,
    "#94573d",
    {
      top: "#3b2c20",
    }
  );
};

const bin = (b: Batch) => {
  b.finish = FINISH.paint;
  b.lathe(
    0,
    0.12,
    0,
    [
      [0.19, 0],
      [0.24, 0.7],
      [0.26, 0.7],
      [0.26, 0.76],
    ],
    10,
    "#3d6246",
    {
      top: "#16130f",
    }
  );
  b.block(-0.28, 0, 0, 0.05, 0.05, 0.75, IRON);
};

/** Cement electricity pole with a street lamp that reaches over the road (+Z). */
const POLE_TOP = 7.9;
const pole = (b: Batch, transformer: boolean) => {
  b.finish = FINISH.wall;
  b.block(0, 0, 0, 0.27, 0.22, 8.4, CEMENT, {}, 0.17, 0.14);
  b.finish = FINISH.steel;
  b.block(0, POLE_TOP, 0, 0.09, 1.7, 0.09, "#6c6e6d");
  b.block(0, 7.1, 0, 0.09, 1.3, 0.09, "#6c6e6d");
  b.finish = FINISH.clean;
  b.as("detail", () =>
    [-0.75, -0.4, 0.4, 0.75].forEach((z) =>
      b.cylinder(0, POLE_TOP + 0.09, z, 0.045, 0.16, 6, "#6d3f30")
    )
  );
  b.finish = FINISH.steel;
  b.block(0, 6.1, 0.75, 0.06, 1.5, 0.06, "#7b7e7e");
  b.block(0, 6.02, 1.6, 0.2, 0.62, 0.12, "#898c8b");
  b.finish = FINISH.lamp;
  b.block(0, 5.99, 1.62, 0.15, 0.48, 0.035, "#ffe7bd");
  b.finish = FINISH.paint;
  b.block(0.19, 1.5, 0, 0.16, 0.3, 0.44, "#6e7472");
  if (transformer) {
    b.block(0, 4.1, -0.05, 1.3, 0.8, 0.1, "#5f625f");
    b.block(0, 4.2, -0.05, 0.85, 0.6, 0.95, "#6f7a72");
    b.as("detail", () => {
      for (let k = -3; k <= 3; k += 1) b.block(k * 0.13, 4.26, 0.33, 0.03, 0.18, 0.8, "#66716a");
      [-0.25, 0, 0.25].forEach((x) => b.cylinder(x, 5.15, -0.05, 0.05, 0.28, 6, "#6d3f30"));
    });
  }
  b.finish = FINISH.wall;
};

/** Slim lamp standard for the lakeside promenade. */
const lampPost = (b: Batch) => {
  b.finish = FINISH.paint;
  b.lathe(
    0,
    0,
    0,
    [
      [0.16, 0],
      [0.13, 0.5],
      [0.06, 0.62],
      [0.045, 5.2],
    ],
    8,
    "#3b4a50"
  );
  b.block(0, 5.1, 0.55, 0.06, 1.2, 0.07, "#3b4a50");
  b.block(0, 5, 1.15, 0.22, 0.55, 0.12, "#3b4a50");
  b.finish = FINISH.lamp;
  b.block(0, 4.97, 1.15, 0.17, 0.44, 0.035, "#ffe7bd");
  b.finish = FINISH.wall;
};

/** A point beside a road: `out` metres behind the kerb, turned to face the traffic. */
const beside = (world: World, road: WorldRoad, side: number) => {
  const path = world.roadPath(road);
  return (s: number, out: number) => {
    const { x, z, heading } = path.at(s);
    const u = (road.width / 2 + out) * side;
    return {
      x: x + Math.cos(heading) * u,
      z: z - Math.sin(heading) * u,
      yaw: heading - (side * Math.PI) / 2,
    };
  };
};

const WIRE = "#1d1a18";

/** Poles down one side of every street, the lines between them, and drops to the houses. */
export const drawPowerLines = ({ world, field, shade: light, at, trimAt, share }: Scene) => {
  const random = createSeededRandom("power-lines");
  type Pole = { x: number; z: number; yaw: number };
  const ends: Pole[] = [];
  const wire = (
    from: Point3,
    to: Point3,
    sag: number,
    r: number,
    where: At,
    part: Part = "ledge"
  ) => {
    const batch = where((from[0] + to[0]) / 2, (from[2] + to[2]) / 2);
    batch.finish = FINISH.clean;
    batch.as(part, () => batch.cable(from, to, sag, r, WIRE, 6));
  };
  /** A point on the crossarm. */
  const arm = ({ x, z, yaw }: Pole, y: number, out: number): Point3 => [
    x + Math.sin(yaw) * out,
    y,
    z + Math.cos(yaw) * out,
  ];
  const string = (a: Pole, b: Pole) => {
    const flip = Math.cos(a.yaw - b.yaw) < 0 ? -1 : 1;
    [-0.75, -0.4, 0.4, 0.75].forEach((out) =>
      wire(
        arm(a, WALK_Y + POLE_TOP + 0.24, out),
        arm(b, WALK_Y + POLE_TOP + 0.24, out * flip),
        0.45 + random() * 0.25,
        0.014,
        at,
        "detail"
      )
    );
    if (share < 0.5) return;
    // Phone and television cables: thicker, lower and slacker.
    for (let k = 0; k < 3; k += 1) {
      wire(
        arm(a, 6.7 + k * 0.17, 0.1),
        arm(b, 6.65 + random() * 0.5, 0.1),
        0.6 + random() * 0.7,
        0.02 + random() * 0.012,
        k ? trimAt : at
      );
    }
  };
  const drop = (p: Pole, b: Building) => {
    const u = (random() - 0.5) * b.width * 0.7;
    const sin = Math.sin(b.heading);
    const cos = Math.cos(b.heading);
    const v = b.depth / 2 + 0.05;
    const y = Math.min(b.height - 0.3, 3.6 + random() * 2.6);
    wire(
      arm(p, 6.9 + random() * 0.6, 0),
      [b.x + u * cos + v * sin, y, b.z - u * sin + v * cos],
      0.3 + random() * 0.5,
      0.014,
      trimAt
    );
  };
  world.roads.forEach((road, index) => {
    const { length } = world.roadPath(road);
    const side = index % 2 ? 1 : -1;
    const spot = beside(world, road, side);
    let last: (Pole & { s: number }) | null = null;
    const mine: Pole[] = [];
    for (let s = 11; s < length - 9; s += last?.s === s ? 23 + random() * 5 : 2) {
      const { x, z, yaw } = spot(s, 0.42);
      const kerbside = Math.abs(field.edgeAt(x, z) - 0.42) < 0.8 && !world.onRoad(x, z, 0.2);
      if (!kerbside || !field.free(x, z, 0.5, 0, CROSSING | SITE | PROP)) continue;
      const current: Pole & { s: number } = { x, z, yaw, s };
      const batch = at(x, z);
      batch.within(x, WALK_Y, z, yaw, () => pole(batch, random() < 0.16));
      field.mark(x, z, 0.6, PROP);
      light.contact(x, z, 0.7, 0.7);
      if (last) string(last, current);
      if (share > 0.5) {
        world.buildings
          .filter((b) => Math.hypot(b.x - x, b.z - z) < 13)
          .slice(0, 3)
          .forEach((b) => drop(current, b));
      }
      last = current;
      mine.push(current);
    }
    if (mine.length) {
      [mine[0], mine[mine.length - 1]].forEach((end) => {
        const near = ends.find((other) => Math.hypot(other.x - end.x, other.z - end.z) < 34);
        if (near) string(near, end);
      });
      ends.push(mine[0], mine[mine.length - 1]);
    }
  });
};

/** Trees, lamps, benches, carts and signs along the streets. */
export const drawStreetFurniture = (scene: Scene) => {
  const { world, field, plants, shade: light, at, trimAt, atlas, share } = scene;
  const random = createSeededRandom("street-furniture");
  world.roads.forEach((road, index) => {
    const { length } = world.roadPath(road);
    const plan = TREES[road.district];
    const main = road.cls === "primary" || road.cls === "secondary";
    [1, -1].forEach((side) => {
      const spot = beside(world, road, side);
      if (main && side === (index % 2 ? -1 : 1)) {
        for (let s = 16; s < length - 8; s += 26) {
          const { x, z, yaw } = spot(s, 0.42);
          if (field.edgeAt(x, z) > 1 || world.onRoad(x, z, 0.2)) continue;
          if (!field.free(x, z, 0.5, 0, CROSSING | SITE | PROP)) continue;
          const batch = at(x, z);
          batch.within(x, WALK_Y, z, yaw, () => lampPost(batch));
          light.contact(x, z, 0.6, 0.6);
          field.mark(x, z, 0.5, PROP);
        }
      }
      // Weeds along the back of the sidewalk.
      for (let s = 3; s < length - 3; s += 1.2 + random() * 3.4) {
        const p = spot(s, SIDEWALK_WIDTH + 0.12 + random() * 0.8);
        if (random() > share || !field.free(p.x, p.z, 0.3, SIDEWALK_WIDTH)) continue;
        const size = 0.5 + random() * 0.7;
        plants.add("tuft", p.x, p.z, size, random() * 6, 0.8 + random() * 0.35, LAND_Y);
      }
      for (let s = 7; s < length - 7; s += 5 + random() * 5) {
        const roll = random();
        const keep = random() < share;
        const put = (out: number, r: number, draw: (b: Batch) => void, where = trimAt) => {
          const p = spot(s, SIDEWALK_WIDTH + out);
          if (!field.free(p.x, p.z, r, SIDEWALK_WIDTH + Math.min(out, r) - 0.4)) return false;
          const batch = where(p.x, p.z);
          batch.within(p.x, LAND_Y, p.z, p.yaw, () => draw(batch));
          field.mark(p.x, p.z, r, PROP);
          light.contact(p.x, p.z, r * 1.25, 0.6);
          return true;
        };
        if (main && roll < 0.03) put(1.05, 2.2, (b) => busStop(b, atlas, 4.2), at);
        else if (main && roll < 0.05) put(3.2, 3, (b) => billboard(b, atlas, random), at);
        else if (road.district === "old-city" && roll < 0.3) {
          if (keep) put(1.25, 1.2, (b) => handcart(b, atlas, random));
        } else if (road.district === "lakefront" && roll < 0.2) {
          if (keep) put(0.5, 0.9, bench);
        } else if (roll < 0.36) {
          if (keep) put(0.35, 0.4, roll < 0.33 ? planter : bin);
        } else if (random() < plan.street) {
          const p = spot(s, SIDEWALK_WIDTH + 0.95);
          if (!field.free(p.x, p.z, 1.2, SIDEWALK_WIDTH + 0.4)) continue;
          const kind = plan.kinds[Math.floor(random() * plan.kinds.length)];
          const size = 0.8 + random() * 0.3;
          plants.add(kind, p.x, p.z, size, random() * 6.3, 0.88 + random() * 0.2, LAND_Y);
          field.mark(p.x, p.z, 2, PROP);
        }
      }
    });
  });
};

/** Landmark signs by their gates, and lake signs where a road runs beside the water. */
export const drawSigns = ({ world, field, at, atlas }: Scene) => {
  world.data.landmarks.forEach((landmark) => {
    if (!landmark.radius || !atlas.names[landmark.id]) return;
    // Walk out of the front door until the sidewalk begins, then sidestep to a free spot.
    const fx = Math.sin(landmark.heading);
    const fz = Math.cos(landmark.heading);
    for (let out = landmark.radius + 1; out < landmark.radius + 24; out += 1) {
      for (let side = -9; side <= 9; side += 3) {
        const x = landmark.p[0] + fx * out + fz * side;
        const z = landmark.p[1] + fz * out - fx * side;
        if (
          field.edgeAt(x, z) > SIDEWALK_WIDTH + 2.6 ||
          !field.free(x, z, 1.2, SIDEWALK_WIDTH + 0.4, BLOCKED & ~LANDMARK)
        )
          continue;
        const batch = at(x, z);
        batch.within(x, LAND_Y, z, landmark.heading, () => wayfinder(batch, atlas, landmark.id));
        field.mark(x, z, 1.8, PROP);
        return;
      }
    }
  });
  world.walls.forEach(({ ax, az }, index) => {
    if (index % 37) return;
    const hit = world.nearestRoad(ax, az, 16);
    if (!hit) return;
    const dx = ax - hit.x;
    const dz = az - hit.z;
    const out = (hit.road.width / 2 + SIDEWALK_WIDTH + 0.6) / (Math.hypot(dx, dz) || 1);
    const x = hit.x + dx * out;
    const z = hit.z + dz * out;
    if (!field.free(x, z, 0.8, SIDEWALK_WIDTH + 0.2)) return;
    const lower = Math.hypot(ax + 60, az + 10) < 230 && ax > -235;
    const batch = at(x, z);
    batch.within(x, LAND_Y, z, Math.atan2(-dx, -dz), () =>
      wayfinder(batch, atlas, lower ? "lower-lake" : "upper-lake", 2.2)
    );
    field.mark(x, z, 1.4, PROP);
  });
};

/** Tangled wires and festival bunting from roof to roof across the narrow lanes. */
export const drawBunting = ({ world, field, trimAt: at }: Scene) => {
  const random = createSeededRandom("wires");
  const flags = ["#b98a34", "#a5483a", "#4b7b76", "#cfc4ab", "#7d4a68"];
  world.roads.forEach((road) => {
    if (road.district !== "old-city" || road.cls === "primary") return;
    const path = world.roadPath(road);
    for (let s = 14; s < path.length - 12; s += 7 + random() * 12) {
      const { x, z, heading } = path.at(s);
      const reach = road.width / 2 + 5.4;
      const ends = [1, -1].map((side) => {
        const px = x + Math.cos(heading + side * 0.12) * reach * side;
        const pz = z - Math.sin(heading + side * 0.12) * reach * side;
        return {
          p: [px, pz] as Point2,
          wall: field.flagsAt(px, pz) & BUILT,
          height: field.tall[Math.max(0, field.cell(px, pz))],
        };
      });
      if (!ends[0].wall || !ends[1].wall) continue;
      const [a, b] = ends;
      const y = Math.min(6.6, a.height, b.height) - 0.2;
      const batch = at(x, z);
      batch.finish = FINISH.cloth;
      const from: Point3 = [a.p[0], y, a.p[1]];
      const to: Point3 = [b.p[0], y + 0.4, b.p[1]];
      const sag = 0.7;
      batch.cable(from, to, sag, 0.014, WIRE, 10);
      if (random() < 0.5) continue;
      const count = Math.floor(Math.hypot(to[0] - from[0], to[2] - from[2]) / 0.42);
      const ux = (to[0] - from[0]) / count;
      const uz = (to[2] - from[2]) / count;
      for (let k = 1; k < count; k += 1) {
        const t = k / count;
        const fx = from[0] + ux * k;
        const fz = from[2] + uz * k;
        const fy = from[1] + 0.4 * t - sag * 4 * t * (1 - t);
        const tint = flags[k % flags.length];
        const l: Point3 = [fx - ux * 0.36, fy, fz - uz * 0.36];
        const r: Point3 = [fx + ux * 0.36, fy, fz + uz * 0.36];
        const tip: Point3 = [fx + 0.04, fy - 0.36, fz + 0.05];
        batch.quad(tip, r, l, tip, tint);
        batch.quad(tip, l, r, tip, tint);
      }
    }
  });
};

/** Trees, shrubs and rubble away from the streets: thick in parks and by the lake. */
export const drawWilds = ({ world, field, plants, shade: light, at, share }: Scene) => {
  const random = createSeededRandom("wilds");
  const step = 6.4;
  const { bounds } = world.data;
  for (let gx = field.minX + 6; gx < field.minX + field.nx - 6; gx += step) {
    for (let gz = field.minZ + 6; gz < field.minZ + field.nz - 6; gz += step) {
      const x = gx + (random() - 0.5) * 5;
      const z = gz + (random() - 0.5) * 5;
      const roll = random();
      const size = random();
      const yaw = random() * 6.3;
      const which = random();
      if (random() > 0.45 + share * 0.55 || !field.free(x, z, 1, SIDEWALK_WIDTH + 0.9)) continue;
      const park = (field.flagsAt(x, z) & GREEN) > 0;
      const outside = x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ;
      const plan = TREES[field.district(x, z)];
      const chance = park || outside ? 0.55 : plan.wild;
      const tint = 0.82 + size * 0.3;
      if (roll < chance && field.free(x, z, 1.8, SIDEWALK_WIDTH + 1.2)) {
        const kind = plan.kinds[Math.floor(which * plan.kinds.length)];
        plants.add(kind, x, z, 0.85 + size * 0.45, yaw, tint, LAND_Y - 0.05);
        field.mark(x, z, 1.6, PROP);
      } else if (outside) continue;
      else if (roll < chance + 0.24) {
        const kind = which < 0.16 ? "bougainvillea" : "shrub";
        plants.add(kind, x, z, 0.7 + size * 0.7, yaw, tint, LAND_Y);
      } else if (roll < chance + 0.62) {
        for (let k = 0; k < 4; k += 1) {
          const a = yaw + k * 2.1;
          const tx = x + Math.sin(a) * 0.8 * k;
          const tz = z + Math.cos(a) * 0.8 * k;
          if (!field.free(tx, tz, 0.5, SIDEWALK_WIDTH + 0.2)) continue;
          plants.add("tuft", tx, tz, 0.7 + size * 0.7, a, tint, LAND_Y);
        }
      } else if (roll < chance + 0.68) {
        const batch = at(x, z);
        batch.finish = FINISH.wall;
        const r = 0.3 + size * 0.5;
        batch.blob(x, LAND_Y + 0.05, z, r, r * 0.65, r * 0.9, "#7f7262", { lump: 0.2 });
        light.contact(x, z, r * 1.7, 0.7);
      }
    }
  }
};
