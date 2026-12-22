import type { Site, SiteId, Vec3 } from "lib/boring/contract";
import type { DistrictId, Point2 } from "lib/boring/map/types";
import type { WorldClosure, WorldData, WorldLandmark, WorldRoad } from "lib/boring/map/world-types";

import { layoutBuildings, type Building } from "./buildings";
import { closestOnSegment, inPolygon, Polyline, SegmentGrid } from "./geometry";

export type Pose = { x: number; z: number; heading: number };

/** One direction of travel. Traffic keeps left, as it does in India. */
export type Lane = {
  id: string;
  road: WorldRoad;
  /** 1 runs along `road.pts`, -1 against it. */
  dir: 1 | -1;
  from: string;
  to: string;
  /** Lane centre, already trimmed clear of both junctions. */
  path: Polyline;
  speedLimit: number;
};

/** A zebra crossing over the whole carriageway, near one end of a road. */
export type Crossing = {
  id: string;
  road: WorldRoad;
  node: string;
  /** Distance along the road centre line. */
  s: number;
  /** Kerb points on either side; `a` is left of the road's own direction. */
  a: Point2;
  b: Point2;
  heading: number;
};

export type RoadHit = {
  road: WorldRoad;
  /** Distance along the centre line. */
  s: number;
  /** Distance from the query point to the centre line. */
  distance: number;
  x: number;
  z: number;
  /** Heading of the road in its own direction at `s`. */
  heading: number;
};

export type CircleHit = { x: number; z: number; hit: boolean; nx: number; nz: number };

const SPEED_LIMITS = { primary: 15, secondary: 13, tertiary: 11, lane: 7 };
export const SIDEWALK_WIDTH = 3;

type Box = { x: number; z: number; heading: number; width: number; depth: number; height: number };

/** Landmark bodies, as boxes on the landmark's centre and heading. */
export const LANDMARK_SOLIDS: Record<string, { width: number; depth: number; height: number }> = {
  "gohar-mahal": { width: 22, depth: 18, height: 9 },
  "moti-masjid": { width: 20, depth: 20, height: 12 },
};

/** Counters stand on these sites, so people walk round them. */
const isStall = (id: SiteId) => id === "chai-stall" || id.startsWith("stall-");
const STALL_RADIUS = 0.9;

/** Fraction of the segment at which it enters the box grown by `pad`, or 1 when it misses. */
const segmentIntoBox = (from: Vec3, to: Vec3, box: Box, pad: number) => {
  const sin = Math.sin(box.heading);
  const cos = Math.cos(box.heading);
  const dx = from[0] - box.x;
  const dz = from[2] - box.z;
  const rx = to[0] - from[0];
  const rz = to[2] - from[2];
  let enter = 0;
  let leave = 1;
  const slab = (start: number, change: number, low: number, high: number) => {
    if (Math.abs(change) < 1e-9) {
      if (start <= low || start >= high) leave = -1;
      return;
    }
    const a = (low - start) / change;
    const b = (high - start) / change;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
  };
  const halfU = box.width / 2 + pad;
  const halfV = box.depth / 2 + pad;
  slab(dx * cos - dz * sin, rx * cos - rz * sin, -halfU, halfU);
  slab(dx * sin + dz * cos, rx * sin + rz * cos, -halfV, halfV);
  slab(from[1], to[1] - from[1], -1, box.height + pad);
  return enter < leave ? enter : 1;
};

/** The barricade across a closed road, kerb to kerb. */
export const closureEnds = ({ p, heading, width }: WorldClosure): [Point2, Point2] => {
  const x = (Math.cos(heading) * width) / 2;
  const z = (-Math.sin(heading) * width) / 2;
  return [
    [p[0] - x, p[1] - z],
    [p[0] + x, p[1] + z],
  ];
};

/** Runtime queries over the committed map. Pure data: no Three.js and no React. */
export class World {
  readonly data: WorldData;
  readonly roads: WorldRoad[];
  readonly buildings: Building[];
  readonly lanes: Lane[] = [];
  readonly crossings: Crossing[] = [];
  private readonly centre = new Map<string, Polyline>();
  private readonly nodePositions = new Map<string, Point2>();
  private readonly nodeRoads = new Map<string, WorldRoad[]>();
  private readonly lanesFrom = new Map<string, Lane[]>();
  private readonly laneById = new Map<string, Lane>();
  private readonly roadGrid = new SegmentGrid<WorldRoad>(24);
  private readonly wallGrid = new SegmentGrid<null>(16);
  private readonly barrierGrid = new SegmentGrid<null>(16);
  private readonly buildingGrid = new Map<string, Building[]>();
  private readonly landmarkSolids: Box[];
  private readonly stalls: Site[];
  private readonly waterBounds: { minX: number; minZ: number; maxX: number; maxZ: number }[];

  constructor(data: WorldData) {
    this.data = data;
    this.roads = data.roads;
    data.nodes.forEach((node) => this.nodePositions.set(node.id, node.p));
    this.waterBounds = data.waters.map(({ pts }) => ({
      minX: Math.min(...pts.map((p) => p[0])),
      minZ: Math.min(...pts.map((p) => p[1])),
      maxX: Math.max(...pts.map((p) => p[0])),
      maxZ: Math.max(...pts.map((p) => p[1])),
    }));
    this.roads.forEach((road) => {
      this.centre.set(road.id, new Polyline(road.pts));
      [road.from, road.to].forEach((node) => {
        this.nodeRoads.set(node, [...(this.nodeRoads.get(node) ?? []), road]);
      });
      for (let i = 1; i < road.pts.length; i += 1) {
        this.roadGrid.insert(road.pts[i - 1], road.pts[i], road);
      }
    });
    this.buildLanes();
    this.buildCrossings();
    this.buildWalls();
    data.closures.forEach((closure) => this.barrierGrid.insert(...closureEnds(closure), null));
    this.stalls = data.sites.filter(({ id }) => isStall(id));
    this.landmarkSolids = data.landmarks.flatMap(({ id, p, heading }) =>
      LANDMARK_SOLIDS[id] ? [{ x: p[0], z: p[1], heading, ...LANDMARK_SOLIDS[id] }] : []
    );
    this.buildings = layoutBuildings(this);
    this.buildings.forEach((building) => {
      const reach = Math.hypot(building.width, building.depth) / 2;
      this.cellsAround(building.x, building.z, reach).forEach((key) => {
        const list = this.buildingGrid.get(key);
        if (list) list.push(building);
        else this.buildingGrid.set(key, [building]);
      });
    });
  }

  roadPath(road: WorldRoad) {
    return this.centre.get(road.id)!;
  }

  node(id: string): Point2 {
    const position = this.nodePositions.get(id);
    if (!position) throw new Error(`Unknown road node "${id}"`);
    return position;
  }

  roadsAt(node: string): readonly WorldRoad[] {
    return this.nodeRoads.get(node) ?? [];
  }

  /** Distance from a node at which lanes stop and the junction begins. */
  junctionRadius(node: string) {
    const roads = this.roadsAt(node);
    const widest = Math.max(...roads.map((road) => road.width));
    return roads.length < 3 ? 3 : widest / 2 + 4.5;
  }

  lane(id: string) {
    return this.laneById.get(id);
  }

  lanesLeaving(node: string): readonly Lane[] {
    return this.lanesFrom.get(node) ?? [];
  }

  site(id: SiteId): Site {
    const site = this.data.sites.find((entry) => entry.id === id);
    if (!site) throw new Error(`Unknown site "${id}"`);
    return site;
  }

  landmark(id: string): WorldLandmark {
    const landmark = this.data.landmarks.find((entry) => entry.id === id);
    if (!landmark) throw new Error(`Unknown landmark "${id}"`);
    return landmark;
  }

  nearestRoad(x: number, z: number, maxDistance = 60): RoadHit | null {
    const hit = this.roadGrid.nearest(x, z, maxDistance);
    if (!hit) return null;
    const { s, heading } = this.roadPath(hit.value).project(hit.x, hit.z);
    return { road: hit.value, s, distance: hit.distance, x: hit.x, z: hit.z, heading };
  }

  /** True on tarmac, `margin` metres beyond the kerb included. */
  onRoad(x: number, z: number, margin = 0) {
    return this.roadGrid.some(x, z, 12 + margin, (road, d) => d <= road.width / 2 + margin);
  }

  inWater(x: number, z: number) {
    return this.data.waters.some((water, index) => {
      const box = this.waterBounds[index];
      if (x < box.minX || x > box.maxX || z < box.minZ || z > box.maxZ) return false;
      return inPolygon(x, z, water.pts);
    });
  }

  districtAt(x: number, z: number): DistrictId {
    return this.nearestRoad(x, z, 400)?.road.district ?? "lakefront";
  }

  /** Free for a circle of radius `r`: dry, in bounds and outside every solid. */
  isClear(x: number, z: number, r: number) {
    if (this.inWater(x, z) && !this.onRoad(x, z, SIDEWALK_WIDTH)) return false;
    return !this.resolveCircle(x, z, r).hit;
  }

  buildingsNear(x: number, z: number): readonly Building[] {
    return this.buildingGrid.get(this.cellKey(x, z)) ?? [];
  }

  /**
   * How much of the way from one point to another is clear of buildings and landmarks: 1 is all
   * of it, 0 means the start is already inside one. Railings and shorelines never block it.
   */
  raycast(from: Vec3, to: Vec3, pad = 0) {
    let clear = 1;
    const test = (box: Box) => {
      clear = Math.min(clear, segmentIntoBox(from, to, box, pad));
    };
    const dx = to[0] - from[0];
    const dz = to[2] - from[2];
    const length = Math.hypot(dx, dz);
    const parts = Math.max(1, Math.ceil(length / 20));
    // Outwards from the start, so that the first part with a hit has the nearest one.
    for (let i = 0; i < parts && clear === 1; i += 1) {
      const t = (i + 0.5) / parts;
      const reach = length / parts / 2 + pad;
      this.cellsAround(from[0] + dx * t, from[2] + dz * t, reach).forEach((key) =>
        this.buildingGrid.get(key)?.forEach(test)
      );
    }
    this.landmarkSolids.forEach(test);
    return clear;
  }

  /** True when a building or landmark stands between two people. */
  hides(ax: number, az: number, bx: number, bz: number) {
    return this.raycast([ax, 1.6, az], [bx, 1.6, bz]) < 1;
  }

  /**
   * Pushes a circle out of buildings, landmark grounds, stalls, lake edges, barricades and the map
   * boundary.
   * Move at most `r` between calls and nothing can be tunnelled through.
   */
  resolveCircle(x: number, z: number, r: number): CircleHit {
    const out: CircleHit = { x, z, hit: false, nx: 0, nz: 0 };
    const push = (nx: number, nz: number, depth: number) => {
      out.x += nx * depth;
      out.z += nz * depth;
      out.nx = nx;
      out.nz = nz;
      out.hit = true;
    };
    for (let pass = 0; pass < 2; pass += 1) {
      this.cellsAround(out.x, out.z, r).forEach((key) => {
        this.buildingGrid.get(key)?.forEach((building) => {
          const sin = Math.sin(building.heading);
          const cos = Math.cos(building.heading);
          const dx = out.x - building.x;
          const dz = out.z - building.z;
          // Local axes: `u` across the frontage, `v` out of the front door.
          const u = dx * cos - dz * sin;
          const v = dx * sin + dz * cos;
          const halfU = building.width / 2;
          const halfV = building.depth / 2;
          if (Math.abs(u) >= halfU + r || Math.abs(v) >= halfV + r) return;
          const cu = Math.max(-halfU, Math.min(halfU, u));
          const cv = Math.max(-halfV, Math.min(halfV, v));
          let nu = u - cu;
          let nv = v - cv;
          let depth: number;
          const gap = Math.hypot(nu, nv);
          if (gap > 1e-6) {
            if (gap >= r) return;
            nu /= gap;
            nv /= gap;
            depth = r - gap;
          } else if (halfU - Math.abs(u) < halfV - Math.abs(v)) {
            nu = Math.sign(u) || 1;
            nv = 0;
            depth = halfU - Math.abs(u) + r;
          } else {
            nu = 0;
            nv = Math.sign(v) || 1;
            depth = halfV - Math.abs(v) + r;
          }
          push(nu * cos + nv * sin, -nu * sin + nv * cos, depth);
        });
      });
      const leaveCircle = ([cx, cz]: Point2, radius: number) => {
        const dx = out.x - cx;
        const dz = out.z - cz;
        const gap = Math.hypot(dx, dz);
        const depth = radius + r - gap;
        if (depth > 0) push(gap ? dx / gap : 1, gap ? dz / gap : 0, depth);
      };
      this.data.landmarks.forEach(({ p, radius }) => radius && leaveCircle(p, radius));
      this.stalls.forEach(({ p }) => leaveCircle(p, STALL_RADIUS));
      const leaveWall = (ax: number, az: number, bx: number, bz: number) => {
        const near = closestOnSegment(out.x, out.z, ax, az, bx, bz);
        const dx = out.x - near.x;
        const dz = out.z - near.z;
        const gap = Math.hypot(dx, dz);
        if (gap < r && gap > 1e-6) push(dx / gap, dz / gap, r - gap);
      };
      this.wallGrid.visit(out.x, out.z, r, leaveWall);
      this.barrierGrid.visit(out.x, out.z, r, leaveWall);
    }
    const { minX, minZ, maxX, maxZ } = this.data.bounds;
    if (out.x < minX + r) push(1, 0, minX + r - out.x);
    if (out.x > maxX - r) push(-1, 0, out.x - (maxX - r));
    if (out.z < minZ + r) push(0, 1, minZ + r - out.z);
    if (out.z > maxZ - r) push(0, -1, out.z - (maxZ - r));
    return out;
  }

  /** Shortest drive between two points along road centre lines, ends included. */
  findRoute(from: Point2, to: Point2): Point2[] {
    const start = this.nearestRoad(from[0], from[1], 600);
    const goal = this.nearestRoad(to[0], to[1], 600);
    if (!start || !goal) return [from, to];
    if (start.road === goal.road) {
      return [from, ...this.roadPath(start.road).slice(start.s, goal.s), to];
    }
    const cost = new Map<string, number>();
    const cameBy = new Map<string, { node: string; road: WorldRoad } | null>();
    const open = new Set<string>();
    const reach = (node: string, value: number, via: { node: string; road: WorldRoad } | null) => {
      if (value >= (cost.get(node) ?? Infinity)) return;
      cost.set(node, value);
      cameBy.set(node, via);
      open.add(node);
    };
    const startLength = this.roadPath(start.road).length;
    const goalLength = this.roadPath(goal.road).length;
    reach(start.road.from, start.s, null);
    reach(start.road.to, startLength - start.s, null);
    const finish = (node: string) => {
      const base = cost.get(node) ?? Infinity;
      const viaFrom = node === goal.road.from ? base + goal.s : Infinity;
      const viaTo = node === goal.road.to ? base + goalLength - goal.s : Infinity;
      return Math.min(viaFrom, viaTo);
    };
    let best = { node: "", value: Infinity };
    while (open.size) {
      let current = "";
      open.forEach((node) => {
        if (!current || cost.get(node)! < cost.get(current)!) current = node;
      });
      open.delete(current);
      const base = cost.get(current)!;
      if (base >= best.value) break;
      const value = finish(current);
      if (value < best.value) best = { node: current, value };
      this.roadsAt(current).forEach((road) => {
        const next = road.from === current ? road.to : road.from;
        reach(next, base + this.roadPath(road).length, { node: current, road });
      });
    }
    if (!best.node) return [from, to];
    const legs: Point2[][] = [];
    let node = best.node;
    for (let via = cameBy.get(node); via; via = cameBy.get(node)) {
      legs.unshift(via.road.from === via.node ? via.road.pts : [...via.road.pts].reverse());
      node = via.node;
    }
    const leaveAtStart =
      node === start.road.from && (node !== start.road.to || start.s <= startLength - start.s);
    const enterAtStart =
      best.node === goal.road.from && (best.node !== goal.road.to || goal.s <= goalLength - goal.s);
    return [
      from,
      ...this.roadPath(start.road).slice(start.s, leaveAtStart ? 0 : startLength),
      ...legs.flat(),
      ...this.roadPath(goal.road).slice(enterAtStart ? 0 : goalLength, goal.s),
      to,
    ];
  }

  private cellKey(x: number, z: number) {
    return `${Math.floor(x / 20)}:${Math.floor(z / 20)}`;
  }

  private cellsAround(x: number, z: number, r: number) {
    const keys: string[] = [];
    for (let i = Math.floor((x - r) / 20); i <= Math.floor((x + r) / 20); i += 1) {
      for (let j = Math.floor((z - r) / 20); j <= Math.floor((z + r) / 20); j += 1) {
        keys.push(`${i}:${j}`);
      }
    }
    return keys;
  }

  private buildLanes() {
    this.roads.forEach((road) => {
      const centre = this.roadPath(road);
      ([1, -1] as const).forEach((dir) => {
        const from = dir === 1 ? road.from : road.to;
        const to = dir === 1 ? road.to : road.from;
        const startTrim = Math.min(this.junctionRadius(from), centre.length * 0.3);
        const endTrim = Math.min(this.junctionRadius(to), centre.length * 0.3);
        const pts = centre.slice(
          dir === 1 ? startTrim : centre.length - startTrim,
          dir === 1 ? centre.length - endTrim : endTrim
        );
        const lane: Lane = {
          id: `${road.id}:${dir === 1 ? "f" : "b"}`,
          road,
          dir,
          from,
          to,
          path: new Polyline(new Polyline(pts).offsetLeft(road.width / 4)),
          speedLimit: SPEED_LIMITS[road.cls],
        };
        this.lanes.push(lane);
        this.laneById.set(lane.id, lane);
        this.lanesFrom.set(from, [...(this.lanesFrom.get(from) ?? []), lane]);
      });
    });
  }

  private buildCrossings() {
    this.nodeRoads.forEach((roads, node) => {
      if (roads.length < 3) return;
      roads.forEach((road) => {
        const centre = this.roadPath(road);
        if (centre.length < 60 || road.from === road.to) return;
        const inset = this.junctionRadius(node) + 3;
        const s = road.from === node ? inset : centre.length - inset;
        const { x, z, heading } = centre.at(s);
        const half = road.width / 2 + 0.6;
        const left: Point2 = [Math.cos(heading), -Math.sin(heading)];
        this.crossings.push({
          id: `x:${road.id}:${node}`,
          road,
          node,
          s,
          a: [x + left[0] * half, z + left[1] * half],
          b: [x - left[0] * half, z - left[1] * half],
          heading,
        });
      });
    });
  }

  /** Lake edges, minus the stretches a road crosses, plus railings along those causeways. */
  private buildWalls() {
    const step = 4;
    this.data.waters.forEach(({ pts }) => {
      pts.forEach((end, index) => {
        const start = pts[(index + pts.length - 1) % pts.length];
        const count = Math.max(
          1,
          Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1]) / step)
        );
        for (let i = 0; i < count; i += 1) {
          const at = (t: number): Point2 => [
            start[0] + (end[0] - start[0]) * t,
            start[1] + (end[1] - start[1]) * t,
          ];
          const a = at(i / count);
          const b = at((i + 1) / count);
          if (!this.onRoad((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, SIDEWALK_WIDTH)) {
            this.wallGrid.insert(a, b, null);
          }
        }
      });
    });
    this.roads.forEach((road) => {
      const centre = this.roadPath(road);
      const half = road.width / 2 + SIDEWALK_WIDTH;
      [1, -1].forEach((side) => {
        let previous: Point2 | null = null;
        const count = Math.ceil(centre.length / step);
        for (let i = 0; i <= count; i += 1) {
          const { x, z, heading } = centre.at((i / count) * centre.length);
          const p: Point2 = [
            x + Math.cos(heading) * half * side,
            z - Math.sin(heading) * half * side,
          ];
          const exposed =
            this.inWater(p[0], p[1]) && !this.onRoad(p[0], p[1], SIDEWALK_WIDTH - 0.4);
          if (exposed && previous) this.wallGrid.insert(previous, p, null);
          previous = exposed ? p : null;
        }
      });
    });
  }

  /** Railing segments, for the renderer. */
  get walls() {
    return this.wallGrid.segments;
  }
}
