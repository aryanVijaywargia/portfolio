import type { BhopalMapData, DistrictId, Point2 } from "lib/boring/map/types";
import type { WorldAnchor, WorldData, WorldLandmark, WorldNode, WorldPolygon, WorldRoad, WorldRoadClass } from "lib/boring/map/world-types";

import { simplifyLine } from "./pipeline";

/**
 * Second pipeline stage: the projected OSM map becomes a compact, driveable world.
 *
 * Real carriageways, slip roads and flyovers sit closer together than a compressed road is
 * wide, so drawing them directly gives overlapping tarmac. Instead the main roads are painted
 * into a raster, small gaps are closed, and the result is thinned back to centre lines. That
 * merges dual carriageways and keeps the topology of the city.
 */
export const WORLD_CONFIG = {
  /** Source map units (100 real metres) to game metres. */
  sourceScale: 20,
  bounds: { minX: -1000, minZ: -470, maxX: 740, maxZ: 750 },
  cell: 2,
  brush: 5.5,
  /** Enclosed gaps smaller than this become road, which merges carriageways. */
  minBlockArea: 1500,
  minSpur: 70,
  widths: { primary: 13, secondary: 11, tertiary: 9, lane: 6.5 } as Record<WorldRoadClass, number>,
};

const BOUNDS = WORLD_CONFIG.bounds;
const CELL = WORLD_CONFIG.cell;
const COLS = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL);
const ROWS = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL);

const round = (value: number) => Math.round(value * 10) / 10;
const roundPoint = ([x, z]: Point2): Point2 => [round(x), round(z)];
const dist = (a: Point2, b: Point2) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const scalePoint = ([x, z]: Point2): Point2 => [
  x * WORLD_CONFIG.sourceScale,
  z * WORLD_CONFIG.sourceScale,
];

const segmentDistance = (p: Point2, a: Point2, b: Point2) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const lengthSquared = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / lengthSquared));
  const q: Point2 = [a[0] + dx * t, a[1] + dz * t];
  return { d: dist(p, q), q, t };
};

const inPolygon = ([x, z]: Point2, polygon: Point2[]) => {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};

const polygonArea = (pts: Point2[]) => {
  let area = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    area += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1];
  }
  return Math.abs(area / 2);
};

/** Sutherland-Hodgman against the playable rectangle, grown by `margin`. */
const clipPolygon = (pts: Point2[], margin: number): Point2[] => {
  const edges: [axis: 0 | 1, limit: number, sign: 1 | -1][] = [
    [0, BOUNDS.minX - margin, 1],
    [0, BOUNDS.maxX + margin, -1],
    [1, BOUNDS.minZ - margin, 1],
    [1, BOUNDS.maxZ + margin, -1],
  ];
  return edges.reduce<Point2[]>(
    (input, [axis, limit, sign]) => {
      const output: Point2[] = [];
      input.forEach((end, index) => {
        const start = input[(index + input.length - 1) % input.length];
        const inside = (p: Point2) => (p[axis] - limit) * sign >= 0;
        const cross = (): Point2 => {
          const t = (limit - start[axis]) / (end[axis] - start[axis]);
          return [start[0] + (end[0] - start[0]) * t, start[1] + (end[1] - start[1]) * t];
        };
        if (inside(end)) {
          if (!inside(start)) output.push(cross());
          output.push(end);
        } else if (inside(start)) output.push(cross());
      });
      return output;
    },
    pts
  );
};

type SourceRoad = { cls: WorldRoadClass; name?: string; pts: Point2[] };

/** Chowk streets that give the Old City its narrower, denser grid. */
const OLD_CITY_LANES = { minX: -215, minZ: -270, maxX: -85, maxZ: -130 };

const selectRoads = (map: BhopalMapData): SourceRoad[] =>
  map.roads.flatMap((road): SourceRoad[] => {
    const pts = road.points.map(scalePoint);
    if (["primary", "secondary", "tertiary"].includes(road.className)) {
      return [{ cls: road.className as WorldRoadClass, name: road.name, pts }];
    }
    const length = pts.slice(1).reduce((sum, p, i) => sum + dist(p, pts[i]), 0);
    const inLanes = pts.every(
      ([x, z]) =>
        x > OLD_CITY_LANES.minX &&
        x < OLD_CITY_LANES.maxX &&
        z > OLD_CITY_LANES.minZ &&
        z < OLD_CITY_LANES.maxZ
    );
    return road.className === "residential" && inLanes && length > 55
      ? [{ cls: "lane", name: road.name, pts }]
      : [];
  });

const rasterize = (roads: SourceRoad[]) => {
  const grid = new Uint8Array(COLS * ROWS);
  const r = WORLD_CONFIG.brush;
  roads.forEach(({ pts }) => {
    for (let i = 1; i < pts.length; i += 1) {
      const [a, b] = [pts[i - 1], pts[i]];
      const c0 = Math.max(1, Math.floor((Math.min(a[0], b[0]) - r - BOUNDS.minX) / CELL));
      const c1 = Math.min(COLS - 2, Math.ceil((Math.max(a[0], b[0]) + r - BOUNDS.minX) / CELL));
      const r0 = Math.max(1, Math.floor((Math.min(a[1], b[1]) - r - BOUNDS.minZ) / CELL));
      const r1 = Math.min(ROWS - 2, Math.ceil((Math.max(a[1], b[1]) + r - BOUNDS.minZ) / CELL));
      for (let row = r0; row <= r1; row += 1) {
        for (let col = c0; col <= c1; col += 1) {
          const p: Point2 = [BOUNDS.minX + col * CELL, BOUNDS.minZ + row * CELL];
          if (segmentDistance(p, a, b).d <= r) grid[row * COLS + col] = 1;
        }
      }
    }
  });
  return grid;
};

const closeSmallBlocks = (grid: Uint8Array) => {
  const seen = new Uint8Array(grid.length);
  const limit = WORLD_CONFIG.minBlockArea / (CELL * CELL);
  for (let start = 0; start < grid.length; start += 1) {
    if (grid[start] || seen[start]) continue;
    const cells = [start];
    seen[start] = 1;
    for (let head = 0; head < cells.length; head += 1) {
      const cell = cells[head];
      const col = cell % COLS;
      const neighbours = [cell - COLS, cell + COLS];
      if (col > 0) neighbours.push(cell - 1);
      if (col < COLS - 1) neighbours.push(cell + 1);
      neighbours.forEach((next) => {
        if (next < 0 || next >= grid.length || grid[next] || seen[next]) return;
        seen[next] = 1;
        cells.push(next);
      });
    }
    if (cells.length < limit) cells.forEach((cell) => (grid[cell] = 1));
  }
};

/** Offsets in circular order, as Zhang-Suen expects: N, NE, E, SE, S, SW, W, NW. */
const RING = [-COLS, -COLS + 1, 1, COLS + 1, COLS, COLS - 1, -1, -COLS - 1];

const thin = (grid: Uint8Array) => {
  let changed = true;
  while (changed) {
    changed = false;
    for (let pass = 0; pass < 2; pass += 1) {
      const remove: number[] = [];
      for (let row = 1; row < ROWS - 1; row += 1) {
        for (let col = 1; col < COLS - 1; col += 1) {
          const cell = row * COLS + col;
          if (!grid[cell]) continue;
          const n = RING.map((offset) => grid[cell + offset]);
          const count = n.reduce((sum, value) => sum + value, 0);
          if (count < 2 || count > 6) continue;
          let transitions = 0;
          for (let i = 0; i < 8; i += 1) if (!n[i] && n[(i + 1) % 8]) transitions += 1;
          if (transitions !== 1) continue;
          const first = pass === 0 ? n[0] * n[2] * n[4] : n[0] * n[2] * n[6];
          const second = pass === 0 ? n[2] * n[4] * n[6] : n[0] * n[4] * n[6];
          if (first === 0 && second === 0) remove.push(cell);
        }
      }
      remove.forEach((cell) => (grid[cell] = 0));
      changed = changed || remove.length > 0;
    }
  }
};

type RawEdge = { a: number; b: number; pts: Point2[] };

const cellPoint = (cell: number): Point2 => [
  BOUNDS.minX + (cell % COLS) * CELL,
  BOUNDS.minZ + Math.floor(cell / COLS) * CELL,
];

/** Skeleton pixels to graph: clusters of branching pixels become nodes, runs become edges. */
const traceGraph = (grid: Uint8Array) => {
  const neighbours = (cell: number) => RING.map((o) => cell + o).filter((next) => grid[next]);
  const nodeOf = new Map<number, number>();
  const nodes: Point2[] = [];
  const isNode = (cell: number) => neighbours(cell).length !== 2;
  for (let cell = 0; cell < grid.length; cell += 1) {
    if (!grid[cell] || nodeOf.has(cell) || !isNode(cell)) continue;
    const cluster = [cell];
    nodeOf.set(cell, nodes.length);
    for (let head = 0; head < cluster.length; head += 1) {
      neighbours(cluster[head]).forEach((next) => {
        if (nodeOf.has(next) || !isNode(next)) return;
        nodeOf.set(next, nodes.length);
        cluster.push(next);
      });
    }
    const centre = cluster.map(cellPoint).reduce((s, p) => [s[0] + p[0], s[1] + p[1]], [0, 0]);
    nodes.push([centre[0] / cluster.length, centre[1] / cluster.length]);
  }
  const edges: RawEdge[] = [];
  const used = new Set<number>();
  [...nodeOf.keys()].forEach((start) => {
    neighbours(start).forEach((first) => {
      if (nodeOf.has(first) || used.has(first)) return;
      const run = [first];
      used.add(first);
      let end: number | undefined;
      for (;;) {
        const cell = run[run.length - 1];
        const options = neighbours(cell);
        const exit = options.find((n) => nodeOf.has(n) && !(run.length === 1 && n === start));
        if (exit !== undefined) {
          end = nodeOf.get(exit);
          break;
        }
        const next = options.find((n) => !used.has(n) && !nodeOf.has(n));
        if (next === undefined) break;
        used.add(next);
        run.push(next);
      }
      const a = nodeOf.get(start)!;
      if (end !== undefined) {
        edges.push({ a, b: end, pts: [nodes[a], ...run.map(cellPoint), nodes[end]] });
      }
    });
  });
  return { nodes, edges };
};

const polylineLength = (pts: Point2[]) =>
  pts.slice(1).reduce((sum, p, index) => sum + dist(p, pts[index]), 0);

/** Removes stubs, then joins the two edges left at any node of degree two. */
const cleanGraph = (nodes: Point2[], input: RawEdge[]) => {
  let edges = input.filter((e) => e.a !== e.b || polylineLength(e.pts) > 120);
  const degree = () => {
    const count = new Array<number>(nodes.length).fill(0);
    edges.forEach((e) => {
      count[e.a] += 1;
      count[e.b] += 1;
    });
    return count;
  };
  const nearBoundary = ([x, z]: Point2) =>
    x < BOUNDS.minX + 16 || x > BOUNDS.maxX - 16 || z < BOUNDS.minZ + 16 || z > BOUNDS.maxZ - 16;

  // Contract edges too short to hold a junction at each end.
  for (;;) {
    const short = edges.find((e) => e.a !== e.b && polylineLength(e.pts) < 26);
    if (!short) break;
    const middle: Point2 = [
      (nodes[short.a][0] + nodes[short.b][0]) / 2,
      (nodes[short.a][1] + nodes[short.b][1]) / 2,
    ];
    nodes[short.a] = middle;
    edges = edges.filter((e) => e !== short);
    edges.forEach((e) => {
      if (e.a === short.b) e.a = short.a;
      if (e.b === short.b) e.b = short.a;
      if (e.a === short.a) e.pts = [middle, ...e.pts.slice(1)];
      if (e.b === short.a) e.pts = [...e.pts.slice(0, -1), middle];
    });
    edges = edges.filter((e) => e.a !== e.b || polylineLength(e.pts) > 120);
  }
  for (let changed = true; changed; ) {
    const count = degree();
    const kept = edges.filter((e) => {
      const loose = count[e.a] === 1 || count[e.b] === 1;
      const tip = count[e.a] === 1 ? nodes[e.a] : nodes[e.b];
      return !loose || (polylineLength(e.pts) > WORLD_CONFIG.minSpur && !nearBoundary(tip));
    });
    changed = kept.length !== edges.length;
    edges = kept;
    const after = degree();
    for (let node = 0; node < nodes.length; node += 1) {
      if (after[node] !== 2) continue;
      const pair = edges.filter((e) => e.a === node || e.b === node);
      if (pair.length !== 2) continue;
      const [first, second] = pair;
      const into = first.b === node ? first.pts : [...first.pts].reverse();
      const out = second.a === node ? second.pts : [...second.pts].reverse();
      const a = first.b === node ? first.a : first.b;
      const b = second.a === node ? second.b : second.a;
      if (a === b) continue;
      edges = edges.filter((e) => e !== first && e !== second);
      edges.push({ a, b, pts: [...into, ...out.slice(1)] });
      changed = true;
    }
  }
  return edges;
};

const smooth = (pts: Point2[]) => {
  let current = simplifyLine(pts, 2.6);
  for (let pass = 0; pass < 2; pass += 1) {
    const next: Point2[] = [current[0]];
    for (let i = 1; i < current.length; i += 1) {
      const [a, b] = [current[i - 1], current[i]];
      if (i > 1) next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]);
      if (i < current.length - 1) next.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(current[current.length - 1]);
    current = next;
  }
  return simplifyLine(current, 0.25).map(roundPoint);
};

const districtAt = ([x, z]: Point2): DistrictId => {
  if (x > -265 && x < 90 && z < -100) return "old-city";
  if (x < -265 && z < 60) return "lakefront";
  if (x < -215 && z >= 60 && z < 420) return "shyamla-hills";
  if (x < -480) return "shyamla-hills";
  if (x < -120 && z < 60) return "lakefront";
  return "new-bhopal";
};

const LANDMARK_RADIUS: Record<string, number> = {
  "upper-lake": 0,
  "lower-lake": 0,
  "kamla-park": 15,
  "taj-ul-masajid": 27,
  "gohar-mahal": 14,
  "chowk-bazaar": 14,
  "moti-masjid": 15,
  "bharat-bhavan": 20,
  "tribal-museum": 22,
  "manav-sangrahalaya": 22,
  "van-vihar": 18,
  "new-market": 17,
  "birla-mandir": 18,
  "shaurya-smarak": 20,
  "rani-kamlapati-station": 26,
  "db-mall": 21,
};

type AnchorSpec = {
  id: string;
  label: string;
  kind: WorldAnchor["kind"];
  /** Landmark to sit near, or an explicit target for places with none. */
  near: string | Point2;
};

/** All of these are fictional stops on public sidewalks, outside every landmark boundary. */
const ANCHORS: AnchorSpec[] = [
  { id: "spawn-kamla-park", label: "Portfolio Dispatch", kind: "spawn", near: "kamla-park" },
  { id: "mission-home-circuit", label: "Home Circuit kiosk", kind: "mission", near: [-262, -60] },
  { id: "ride-kamla-park", label: "Kamla Park ride bay", kind: "vehicle", near: [-265, 20] },
  { id: "learning-pavilion", label: "Learning Pavilion", kind: "mission", near: "tribal-museum" },
  { id: "green-overlook", label: "Green edge overlook", kind: "overlook", near: "van-vihar" },
  { id: "mission-runtime-relay", label: "Relay forecourt", kind: "mission", near: "db-mall" },
  { id: "relay-agentic", label: "Relay A", kind: "mission", near: "shaurya-smarak" },
  { id: "relay-search", label: "Relay B", kind: "mission", near: "new-market" },
  { id: "relay-cdc", label: "Relay C data depot", kind: "mission", near: [180, 560] },
  {
    id: "station-overlook",
    label: "Modern city overlook",
    kind: "overlook",
    near: "rani-kamlapati-station",
  },
  {
    id: "mission-continue-long-run",
    label: "Workflow Studio",
    kind: "mission",
    near: "bharat-bhavan",
  },
  { id: "long-run-record", label: "Record terminal", kind: "mission", near: [-420, 125] },
  { id: "long-run-replay", label: "Replay terminal", kind: "mission", near: [-20, 110] },
  { id: "long-run-recover", label: "Recover terminal", kind: "mission", near: [-120, -60] },
  { id: "project-promenade", label: "Project Promenade", kind: "mission", near: "gohar-mahal" },
  { id: "lake-overlook-finale", label: "Lake overlook", kind: "overlook", near: [-420, -170] },
  { id: "recovery-old-city", label: "Old City", kind: "recovery", near: "chowk-bazaar" },
  { id: "recovery-shyamla-hills", label: "Shyamla Hills", kind: "recovery", near: "bharat-bhavan" },
  { id: "recovery-new-bhopal", label: "New Bhopal", kind: "recovery", near: "new-market" },
];

const nearestRoad = (p: Point2, roads: WorldRoad[], endClearance = 0) => {
  let best = { d: Infinity, q: p, road: roads[0], dir: [0, 1] as Point2 };
  roads.forEach((road) => {
    const last = road.pts[road.pts.length - 1];
    for (let i = 1; i < road.pts.length; i += 1) {
      const hit = segmentDistance(p, road.pts[i - 1], road.pts[i]);
      const clear = dist(hit.q, road.pts[0]) >= endClearance && dist(hit.q, last) >= endClearance;
      if (hit.d < best.d && clear) {
        const length = dist(road.pts[i - 1], road.pts[i]) || 1;
        const dir: Point2 = [
          (road.pts[i][0] - road.pts[i - 1][0]) / length,
          (road.pts[i][1] - road.pts[i - 1][1]) / length,
        ];
        best = { d: hit.d, q: hit.q, road, dir };
      }
    }
  });
  return best;
};

const placeLandmarks = (map: BhopalMapData, roads: WorldRoad[], waters: WorldPolygon[]) => {
  const placed: WorldLandmark[] = [];
  map.landmarks.forEach((landmark) => {
    const radius = LANDMARK_RADIUS[landmark.id];
    let origin = scalePoint(landmark.position);
    // A site whose OSM centre is deep inside its grounds moves out to the road that serves it.
    const access = nearestRoad(origin, roads);
    const reach = radius + access.road.width / 2 + 12;
    if (radius && access.d > reach) {
      const t = 1 - reach / access.d;
      origin = [
        origin[0] + (access.q[0] - origin[0]) * t,
        origin[1] + (access.q[1] - origin[1]) * t,
      ];
    }
    const fits = (p: Point2) =>
      roads.every((road) =>
        road.pts.every(
          (_, i) =>
            i === 0 ||
            segmentDistance(p, road.pts[i - 1], road.pts[i]).d > radius + road.width / 2 + 4
        )
      ) &&
      placed.every((other) => !other.radius || dist(other.p, p) > other.radius + radius + 6) &&
      waters.every(
        (water) =>
          !inPolygon(p, water.pts) &&
          water.pts.every((q, i) => i === 0 || segmentDistance(p, water.pts[i - 1], q).d > radius)
      );
    let p = origin;
    if (radius) {
      // Spiral outwards, so the closest free spot to the real position wins.
      search: for (let ring = 0; ring < 90; ring += 1) {
        const steps = Math.max(1, ring * 6);
        for (let step = 0; step < steps; step += 1) {
          const angle = (step / steps) * Math.PI * 2;
          const candidate: Point2 = [
            origin[0] + Math.cos(angle) * ring * 3,
            origin[1] + Math.sin(angle) * ring * 3,
          ];
          if (fits(candidate)) {
            p = candidate;
            break search;
          }
        }
      }
    }
    const road = nearestRoad(p, roads);
    placed.push({
      id: landmark.id,
      name: landmark.name,
      kind: landmark.kind,
      district: landmark.districtId,
      p: roundPoint(p),
      heading: Math.round(Math.atan2(road.q[0] - p[0], road.q[1] - p[1]) * 1000) / 1000,
      radius,
      sensitive: landmark.sensitive,
    });
  });
  return placed;
};

const placeAnchors = (landmarks: WorldLandmark[], roads: WorldRoad[], waters: WorldPolygon[]) =>
  ANCHORS.map((spec): WorldAnchor => {
    const target =
      typeof spec.near === "string" ? landmarks.find((l) => l.id === spec.near)!.p : spec.near;
    const { q, road, dir } = nearestRoad(target, roads, 24);
    const offset = road.width / 2 + 1.7;
    // Traffic keeps left, so the kerb is on the left of the direction of travel: [dz, -dx].
    const sides: Point2[] = [
      [dir[1], -dir[0]],
      [-dir[1], dir[0]],
    ];
    const spots = sides
      .map((side) => ({ side, p: [q[0] + side[0] * offset, q[1] + side[1] * offset] as Point2 }))
      .sort((a, b) => dist(a.p, target) - dist(b.p, target));
    const dry = spots.find(({ p }) => waters.every((w) => !inPolygon(p, w.pts))) ?? spots[0];
    const forward: Point2 = [-dry.side[1], dry.side[0]];
    return {
      id: spec.id,
      label: spec.label,
      kind: spec.kind,
      district: districtAt(q),
      p: roundPoint(dry.p),
      roadP: roundPoint(q),
      heading: Math.round(Math.atan2(forward[0], forward[1]) * 1000) / 1000,
      road: road.id,
    };
  });

export const buildWorld = (map: BhopalMapData): WorldData => {
  const source = selectRoads(map);
  const grid = rasterize(source);
  closeSmallBlocks(grid);
  thin(grid);
  const traced = traceGraph(grid);
  const edges = cleanGraph(traced.nodes, traced.edges);

  const classify = (pts: Point2[]) => {
    const votes = new Map<string, { road: SourceRoad; count: number }>();
    for (let i = 1; i < pts.length; i += 1) {
      const p: Point2 = [(pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2];
      const weight = dist(pts[i], pts[i - 1]);
      let best: { d: number; road: SourceRoad } | null = null;
      source.forEach((road) => {
        for (let s = 1; s < road.pts.length; s += 1) {
          const { d } = segmentDistance(p, road.pts[s - 1], road.pts[s]);
          if (!best || d < best.d) best = { d, road };
        }
      });
      const { road } = best!;
      const key = `${road.cls}|${road.name ?? ""}`;
      const vote = votes.get(key) ?? { road, count: 0 };
      vote.count += weight;
      votes.set(key, vote);
    }
    const ranked = [...votes.values()].sort((a, b) => b.count - a.count);
    return { cls: ranked[0].road.cls, name: ranked.find((v) => v.road.name)?.road.name };
  };

  // Keep the connected city only.
  const neighbours = new Map<number, number[]>();
  edges.forEach((e) => {
    neighbours.set(e.a, [...(neighbours.get(e.a) ?? []), e.b]);
    neighbours.set(e.b, [...(neighbours.get(e.b) ?? []), e.a]);
  });
  let main = new Set<number>();
  neighbours.forEach((_, start) => {
    if (main.has(start)) return;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) {
      neighbours.get(queue.pop()!)!.forEach((next) => {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      });
    }
    if (seen.size > main.size) main = seen;
  });

  const nodeId = (index: number) => {
    const [x, z] = roundPoint(traced.nodes[index]);
    return `n${Math.round(x)}_${Math.round(z)}`;
  };
  const nodes: WorldNode[] = [...main]
    .map((index) => ({ id: nodeId(index), p: roundPoint(traced.nodes[index]) }))
    .sort((a, b) => a.id.localeCompare(b.id));
  const taken = new Set<string>();
  const roads: WorldRoad[] = edges
    .filter((e) => main.has(e.a))
    .map((e) => {
      const { cls, name } = classify(e.pts);
      const pts = smooth(e.pts);
      const base = `r:${nodeId(e.a)}:${nodeId(e.b)}`;
      const middle = pts[Math.floor(pts.length / 2)];
      return { base, e, cls, name, pts, middle };
    })
    .sort((a, b) => a.base.localeCompare(b.base) || a.middle[0] - b.middle[0])
    .map(({ base, e, cls, name, pts, middle }) => {
      let id = base;
      while (taken.has(id)) id += "'";
      taken.add(id);
      return {
        id,
        from: nodeId(e.a),
        to: nodeId(e.b),
        cls,
        width: WORLD_CONFIG.widths[cls],
        ...(name ? { name } : {}),
        district: districtAt(middle),
        pts,
      };
    });

  const polygons = (list: BhopalMapData["waters"], minArea: number, tolerance: number) =>
    list
      .map(({ id, name, points }) => ({
        id,
        ...(name ? { name } : {}),
        pts: clipPolygon(simplifyLine(points.map(scalePoint), tolerance).slice(0, -1), 160).map(
          roundPoint
        ),
      }))
      .filter(({ pts }) => pts.length >= 3 && polygonArea(pts) >= minArea);
  const waters = polygons(map.waters, 700, 1.5);
  const greens = polygons(map.greenAreas, 500, 1.5);

  const rails = map.railways
    .map((rail) => simplifyLine(rail.points.map(scalePoint), 1))
    .filter(
      (pts) =>
        polylineLength(pts) > 150 &&
        pts.some(
          ([x, z]) => x > BOUNDS.minX && x < BOUNDS.maxX && z > BOUNDS.minZ && z < BOUNDS.maxZ
        )
    )
    .map((pts) => pts.map(roundPoint));

  const landmarks = placeLandmarks(map, roads, waters);
  return {
    schema: 2,
    source: {
      date: map.metadata.sourceDate,
      checksum: map.metadata.sourceChecksum,
      attribution: map.metadata.attribution,
      licenseUrl: map.metadata.licenseUrl,
    },
    scale: map.metadata.worldScale * WORLD_CONFIG.sourceScale,
    bounds: BOUNDS,
    nodes,
    roads,
    rails,
    waters,
    greens,
    landmarks,
    anchors: placeAnchors(landmarks, roads, waters),
    districts: [
      { id: "lakefront", name: "Lakefront", accent: "#3f9a9a", label: [-560, -190] },
      { id: "old-city", name: "Old City", accent: "#df604f", label: [-150, -250] },
      { id: "shyamla-hills", name: "Shyamla Hills", accent: "#5f7f45", label: [-520, 250] },
      { id: "new-bhopal", name: "New Bhopal", accent: "#e9a83a", label: [200, 380] },
    ],
  };
};
