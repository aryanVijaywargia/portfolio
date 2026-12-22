import type { DistrictId } from "lib/boring/map/types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";

import { inPolygon, Polyline } from "./geometry";
import type { World } from "./world";

export type BuildingStyle = "shop" | "house" | "apartment" | "office";

export type Building = {
  id: number;
  district: DistrictId;
  style: BuildingStyle;
  x: number;
  z: number;
  /** The front faces this way, towards the road. */
  heading: number;
  /** Along the frontage. */
  width: number;
  depth: number;
  height: number;
  /** 0 to 1, for picking colours and details without another random stream. */
  tint: number;
};

type Range = [number, number];
type DistrictPlan = {
  width: Range;
  depth: Range;
  height: Range;
  gap: Range;
  /** Chance that a plot on the street front is built. */
  fill: number;
  rows: number;
  styles: BuildingStyle[];
};

const PLANS: Record<DistrictId, DistrictPlan> = {
  "old-city": {
    width: [6, 11],
    depth: [8, 12],
    height: [5, 10],
    gap: [0.9, 1.8],
    fill: 0.94,
    rows: 2,
    styles: ["shop", "shop", "shop", "house"],
  },
  lakefront: {
    width: [9, 15],
    depth: [9, 13],
    height: [5, 11],
    gap: [1, 4],
    fill: 0.9,
    rows: 2,
    styles: ["house", "house", "apartment", "shop"],
  },
  "shyamla-hills": {
    width: [10, 15],
    depth: [9, 13],
    height: [4.5, 8],
    gap: [10, 26],
    fill: 0.45,
    rows: 1,
    styles: ["house", "house", "apartment"],
  },
  "new-bhopal": {
    width: [12, 21],
    depth: [11, 17],
    height: [7, 22],
    gap: [3.5, 10],
    fill: 0.82,
    rows: 2,
    styles: ["apartment", "office", "shop", "apartment"],
  },
};

const pick = (random: () => number, [low, high]: Range) => low + (high - low) * random();

const SETBACK = 4.2;
/** Clear pavement around every place a job uses. */
const SITE_ROOM = 2;
/** Between two buildings: never a crack that someone could get wedged in. */
const ALLEY = 0.85;

/** From a point to the walls of a building; 0 inside it. */
const distanceTo = (b: Building, x: number, z: number) => {
  const sin = Math.sin(b.heading);
  const cos = Math.cos(b.heading);
  const u = (x - b.x) * cos - (z - b.z) * sin;
  const v = (x - b.x) * sin + (z - b.z) * cos;
  return Math.hypot(Math.max(0, Math.abs(u) - b.width / 2), Math.max(0, Math.abs(v) - b.depth / 2));
};

/** Fills street fronts with plots. The same map always gives the same city. */
export const layoutBuildings = (world: World): Building[] => {
  const random = createSeededRandom(`blocks:${world.data.source.checksum}`);
  const placed: Building[] = [];
  const cells = new Map<string, Building[]>();
  const cell = 24;
  const closed = world.data.closures.map(({ pts, width }) => ({ path: new Polyline(pts), width }));

  const outline = (b: Building) => {
    const sin = Math.sin(b.heading);
    const cos = Math.cos(b.heading);
    const points: [number, number][] = [];
    [-0.5, -0.25, 0, 0.25, 0.5].forEach((fu) => {
      [-0.5, 0, 0.5].forEach((fv) => {
        const u = fu * b.width;
        const v = fv * b.depth;
        points.push([b.x + u * cos + v * sin, b.z - u * sin + v * cos]);
      });
    });
    return points;
  };

  const separated = (a: Building, b: Building) => {
    const axes = [a.heading, a.heading + Math.PI / 2, b.heading, b.heading + Math.PI / 2];
    const reach = (c: Building, ax: number, az: number) =>
      (Math.abs(Math.cos(c.heading) * ax - Math.sin(c.heading) * az) * c.width) / 2 +
      (Math.abs(Math.sin(c.heading) * ax + Math.cos(c.heading) * az) * c.depth) / 2;
    return axes.some((angle) => {
      const ax = Math.sin(angle);
      const az = Math.cos(angle);
      const gap = Math.abs((b.x - a.x) * ax + (b.z - a.z) * az);
      return gap > reach(a, ax, az) + reach(b, ax, az) + ALLEY;
    });
  };

  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  const fits = (b: Building) => {
    if (b.x < minX + 14 || b.x > maxX - 14 || b.z < minZ + 14 || b.z > maxZ - 14) return false;
    const reach = Math.hypot(b.width, b.depth) / 2;
    if (
      world.data.landmarks.some(
        (l) => l.radius && Math.hypot(l.p[0] - b.x, l.p[1] - b.z) < l.radius + reach + 2
      ) ||
      world.data.sites.some(({ p }) => distanceTo(b, p[0], p[1]) < SITE_ROOM) ||
      closed.some(
        ({ path, width }) => path.project(b.x, b.z).distance < width / 2 + SETBACK + b.depth / 2
      )
    ) {
      return false;
    }
    const points = outline(b);
    if (
      points.some(
        ([x, z]) =>
          world.onRoad(x, z, SETBACK - 0.3) ||
          world.inWater(x, z) ||
          world.data.greens.some((green) => inPolygon(x, z, green.pts))
      )
    ) {
      return false;
    }
    if (
      world.data.rails.some((rail) =>
        rail.some((p, i) => {
          if (i === 0) return false;
          const q = rail[i - 1];
          const dx = p[0] - q[0];
          const dz = p[1] - q[1];
          const t = Math.max(
            0,
            Math.min(1, ((b.x - q[0]) * dx + (b.z - q[1]) * dz) / (dx * dx + dz * dz || 1))
          );
          return Math.hypot(b.x - q[0] - dx * t, b.z - q[1] - dz * t) < reach + 3;
        })
      )
    ) {
      return false;
    }
    const ci = Math.floor(b.x / cell);
    const cj = Math.floor(b.z / cell);
    for (let i = ci - 1; i <= ci + 1; i += 1) {
      for (let j = cj - 1; j <= cj + 1; j += 1) {
        if (cells.get(`${i}:${j}`)?.some((other) => !separated(b, other))) return false;
      }
    }
    return true;
  };

  const place = (b: Building) => {
    if (!fits(b)) return;
    placed.push(b);
    const key = `${Math.floor(b.x / cell)}:${Math.floor(b.z / cell)}`;
    cells.set(key, [...(cells.get(key) ?? []), b]);
  };

  world.roads.forEach((road) => {
    const plan = PLANS[road.district];
    const path = world.roadPath(road);
    [1, -1].forEach((side) => {
      let s = 8;
      while (s < path.length - 8) {
        const width = pick(random, plan.width);
        const front = path.at(s + width / 2);
        // Left of the road is [cos, -sin]; the building looks back across it.
        const heading = front.heading + (side === 1 ? -Math.PI / 2 : Math.PI / 2);
        let back = road.width / 2 + SETBACK;
        for (let row = 0; row < plan.rows; row += 1) {
          const depth = pick(random, plan.depth);
          const height = pick(random, plan.height) * (row ? 0.85 : 1);
          const style = plan.styles[Math.floor(random() * plan.styles.length)];
          const tint = random();
          const built = random() < plan.fill * (row ? 0.75 : 1);
          const offset = (back + depth / 2) * side;
          if (built) {
            place({
              id: placed.length,
              district: road.district,
              style: row && style === "shop" ? "house" : style,
              x: front.x + Math.cos(front.heading) * offset,
              z: front.z - Math.sin(front.heading) * offset,
              heading,
              width,
              depth,
              height,
              tint,
            });
          }
          back += depth + 1.5 + random() * 3;
        }
        s += width + pick(random, plan.gap);
      }
    });
  });
  return placed;
};
