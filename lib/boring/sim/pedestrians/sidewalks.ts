import type { WorldRoad } from "lib/boring/map/world-types";
import { SegmentGrid } from "lib/boring/world/geometry";
import type { Crossing, World } from "lib/boring/world/world";

export const PERSON_RADIUS = 0.3;
/** For checks a metre apart: thin obstacles cannot slip between two samples. */
const WIDE_RADIUS = 0.46;
/** From the kerb to the walking line. */
const KERB_GAP = 1.5;
const SPACING = 2.5;
/** Walking lines never come closer to a carriageway than this. */
const ROAD_MARGIN = 1.2;
const LINK_MARGIN = 1;
const MIN_WALK = 24;

/** Where a walk meets one end of a zebra crossing. */
export type Stop = { s: number; crossing: number; end: 0 | 1 };

export type WalkPoint = { x: number; z: number; nx: number; nz: number };

/**
 * One continuous stretch of pavement, usually the full ring around a city block. The carriageway
 * is always on the right going forwards, so `nx, nz` always points away from traffic.
 */
export class Walk {
  readonly length: number;
  readonly stops: Stop[] = [];
  /** Checked elbow room per segment, filled in by `SidewalkNetwork.clampSide`. */
  readonly room: Uint8Array;
  private readonly step: number;

  constructor(
    private readonly xs: Float32Array,
    private readonly zs: Float32Array,
    readonly closed: boolean,
    length: number
  ) {
    this.length = length;
    this.step = length / (xs.length - 1);
    this.room = new Uint8Array(xs.length);
  }

  segmentAt(s: number) {
    return Math.min(this.xs.length - 2, Math.floor(this.clampS(s) / this.step));
  }

  /** Wraps on a ring, clamps on an open walk. */
  clampS(s: number) {
    if (this.closed) return ((s % this.length) + this.length) % this.length;
    return Math.max(0, Math.min(this.length, s));
  }

  /** Writes the point `side` metres away from the road at distance `s` into `out`. */
  at(s: number, side: number, out: WalkPoint) {
    const t = this.clampS(s) / this.step;
    const i = Math.min(this.xs.length - 2, Math.floor(t));
    const dx = this.xs[i + 1] - this.xs[i];
    const dz = this.zs[i + 1] - this.zs[i];
    const length = Math.hypot(dx, dz) || 1;
    out.nx = dz / length;
    out.nz = -dx / length;
    out.x = this.xs[i] + dx * (t - i) + out.nx * side;
    out.z = this.zs[i] + dz * (t - i) + out.nz * side;
    return out;
  }

  segments(visit: (i: number, ax: number, az: number, bx: number, bz: number) => void) {
    for (let i = 1; i < this.xs.length; i += 1) {
      visit(i - 1, this.xs[i - 1], this.zs[i - 1], this.xs[i], this.zs[i]);
    }
  }

  /** Distance along the walk of a point `t` of the way through segment `i`. */
  distanceAt(i: number, t: number) {
    return (i + t) * this.step;
  }
}

/** A crossing people can really use: both ends reach a walk. */
export type UsableCrossing = {
  source: Crossing;
  /** Kerb positions, `ends[0]` is `source.a`. */
  ends: [
    { x: number; z: number; walk: Walk; s: number },
    { x: number; z: number; walk: Walk; s: number }
  ];
  length: number;
};

const probe: WalkPoint = { x: 0, z: 0, nx: 0, nz: 0 };

type HalfEdge = { road: WorldRoad; dir: 1 | -1 };
type Spot = [number, number];
/** `corner` is the junction the pavement turns at after this spot. */
type RingSpot = Spot & { corner?: string };

/** Every walkable pavement line in the city, joined round street corners. */
export class SidewalkNetwork {
  readonly walks: Walk[] = [];
  readonly crossings: UsableCrossing[] = [];
  private readonly grid = new SegmentGrid<{ walk: Walk; i: number }>(24);

  constructor(private readonly world: World) {
    this.traceRings().forEach((ring) => this.addRing(ring));
    this.linkCrossings();
  }

  nearest(x: number, z: number, maxDistance: number) {
    const hit = this.grid.nearest(x, z, maxDistance);
    if (!hit) return null;
    const { walk, i } = hit.value;
    const start = walk.at(walk.distanceAt(i, 0), 0, { x: 0, z: 0, nx: 0, nz: 0 });
    const along = Math.hypot(hit.x - start.x, hit.z - start.z);
    return { walk, s: walk.distanceAt(i, 0) + along, distance: hit.distance, x: hit.x, z: hit.z };
  }

  /** Off the carriageway, dry and outside every solid. */
  standable(x: number, z: number, roadMargin = 0.25, radius = PERSON_RADIUS) {
    return !this.world.onRoad(x, z, roadMargin) && this.world.isClear(x, z, radius);
  }

  /** True when a straight stroll between two points stays on valid ground. */
  lineClear(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    roadMargin = 0.25,
    radius = PERSON_RADIUS
  ) {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.7));
    for (let i = 0; i <= count; i += 1) {
      const t = i / count;
      if (!this.standable(ax + (bx - ax) * t, az + (bz - az) * t, roadMargin, radius)) return false;
    }
    return true;
  }

  /**
   * Limits a sideways offset to checked ground. Results are cached on the walk, so the exact
   * query runs once per metre of pavement that anyone visits.
   */
  clampSide(walk: Walk, s: number, side: number) {
    const i = walk.segmentAt(s);
    if (!walk.room[i]) {
      const free = (offset: number) =>
        [0.02, 0.98].every((t) => {
          walk.at(walk.distanceAt(i, t), offset, probe);
          return this.standable(probe.x, probe.z, 0.4, WIDE_RADIUS);
        });
      const out = free(0.5) ? (free(1) ? 2 : 1) : 0;
      walk.room[i] = 8 + out + (free(-0.5) ? 4 : 0);
    }
    const room = walk.room[i];
    return Math.max(room & 4 ? -0.5 : 0, Math.min((room & 3) / 2, side));
  }

  /**
   * Walking with the road on the right, the pavement leads from the end of each road onto the
   * next road clockwise at the junction. Following that rule splits all road sides into rings.
   */
  private traceRings() {
    const key = ({ road, dir }: HalfEdge) => `${road.id}:${dir}`;
    const exits = new Map<string, { edge: HalfEdge; heading: number }[]>();
    const edges: HalfEdge[] = [];
    this.world.roads.forEach((road) => {
      const path = this.world.roadPath(road);
      const reach = Math.min(8, path.length / 2);
      ([1, -1] as const).forEach((dir) => {
        const edge = { road, dir };
        const near = path.at(dir === 1 ? 0 : path.length);
        const far = path.at(dir === 1 ? reach : path.length - reach);
        const node = dir === 1 ? road.from : road.to;
        const heading = Math.atan2(far.x - near.x, far.z - near.z);
        exits.set(node, [...(exits.get(node) ?? []), { edge, heading }]);
        edges.push(edge);
      });
    });
    exits.forEach((list) => list.sort((a, b) => a.heading - b.heading));

    const next = ({ road, dir }: HalfEdge) => {
      const list = exits.get(dir === 1 ? road.to : road.from)!;
      const back = list.findIndex(({ edge }) => edge.road === road && edge.dir === -dir);
      return list[(back + list.length - 1) % list.length].edge;
    };
    const seen = new Set<string>();
    const rings: HalfEdge[][] = [];
    edges.forEach((start) => {
      const ring: HalfEdge[] = [];
      for (let edge = start; !seen.has(key(edge)); edge = next(edge)) {
        seen.add(key(edge));
        ring.push(edge);
      }
      if (ring.length) rings.push(ring);
    });
    return rings;
  }

  private addRing(ring: HalfEdge[]) {
    const spots: RingSpot[] = [];
    ring.forEach((edge) => {
      this.offsetLine(edge).forEach((spot) => {
        if (!this.world.onRoad(spot[0], spot[1], ROAD_MARGIN)) spots.push(spot);
      });
      if (spots.length) {
        spots[spots.length - 1].corner = edge.dir === 1 ? edge.road.to : edge.road.from;
      }
    });
    if (spots.length < 2) return;

    // Start just after a break, if there is one, so that no walk is cut at an arbitrary seam.
    const count = spots.length;
    // Wide enough that nothing hides between two neighbouring spots.
    const clear = spots.map(([x, z]) => this.world.isClear(x, z, SPACING / 2 + 0.1));
    const hops = spots.map((_, index) => this.hop(spots, clear, index));
    const reached = new Set(hops.map((hop, index) => (hop ? (index + hop.step) % count : -1)));
    const firstBreak = hops.findIndex((hop, index) => !hop && reached.has(index));
    let cursor = firstBreak < 0 ? 0 : (firstBreak + 1) % count;
    let used = 0;
    let piece: Spot[] = [];
    while (used < count) {
      const spot = spots[cursor % count];
      const hop = hops[cursor % count];
      if (!piece.length) piece.push(spot);
      const step = hop?.step ?? 1;
      if (hop) piece.push(...hop.via, spots[(cursor + step) % count]);
      if (!hop || used + step >= count) {
        this.addWalk(piece);
        piece = [];
      }
      cursor += step;
      used += step;
    }
  }

  /** The next spot that can be walked to, skipping strays that landed across a sharp corner. */
  private hop(spots: RingSpot[], clear: boolean[], index: number) {
    const spot = spots[index];
    if (!clear[index]) return null;
    let corner: string | undefined;
    for (let step = 1; step <= Math.min(8, spots.length - 1); step += 1) {
      const target = spots[(index + step) % spots.length];
      corner ??= spots[(index + step - 1) % spots.length].corner;
      if (!clear[(index + step) % spots.length]) continue;
      const via = this.bridge(spot, target, corner);
      if (via) return { step, via };
    }
    return null;
  }

  private bridge(from: Spot, to: Spot, node?: string): Spot[] | null {
    const gap = Math.hypot(to[0] - from[0], to[1] - from[1]);
    // Both ends are already known to be valid, and nothing fits between neighbours.
    if (gap < SPACING * 1.4) return [];
    if (gap < 9 && this.lineClear(from[0], from[1], to[0], to[1], LINK_MARGIN, WIDE_RADIUS))
      return [];
    const detours = [
      gap < 12 ? this.roundBend(from, to) : [],
      node ? this.cornerArc(node, from, to) : [],
    ];
    return (
      detours.find((detour) => detour.length && this.routeClear([from, ...detour, to])) ?? null
    );
  }

  private routeClear(route: Spot[]) {
    return route.every(
      (p, i) =>
        !i || this.lineClear(route[i - 1][0], route[i - 1][1], p[0], p[1], LINK_MARGIN, WIDE_RADIUS)
    );
  }

  /** A few points pushed away from the kerb, for the outside of a sharp bend. */
  private roundBend(from: Spot, to: Spot): Spot[] {
    const detour: Spot[] = [];
    [0.25, 0.5, 0.75].forEach((t) => {
      const x = from[0] + (to[0] - from[0]) * t;
      const z = from[1] + (to[1] - from[1]) * t;
      const hit = this.world.nearestRoad(x, z, 20);
      if (!hit || hit.distance < 0.5) return;
      const reach = Math.max(1, (hit.road.width / 2 + KERB_GAP) / hit.distance);
      detour.push([hit.x + (x - hit.x) * reach, hit.z + (z - hit.z) * reach]);
    });
    return detour;
  }

  private offsetLine({ road, dir }: HalfEdge): Spot[] {
    const path = this.world.roadPath(road);
    const count = Math.max(1, Math.round(path.length / SPACING));
    const offset = road.width / 2 + KERB_GAP;
    return Array.from({ length: count + 1 }, (_, i) => {
      const { x, z, heading } = path.at(((dir === 1 ? i : count - i) / count) * path.length);
      return [x + Math.cos(heading) * offset * dir, z - Math.sin(heading) * offset * dir] as Spot;
    });
  }

  /** Points round the outside of a node, for dead ends and wide bends. */
  private cornerArc(node: string, last: Spot, first: Spot): Spot[] {
    const [cx, cz] = this.world.node(node);
    const start = Math.atan2(last[0] - cx, last[1] - cz);
    // Keeping the road on the right means turning clockwise seen from above.
    const turn = Math.atan2(first[0] - cx, first[1] - cz) - start;
    const sweep = -(((-turn % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
    const radius = Math.max(...this.world.roadsAt(node).map(({ width }) => width)) / 2 + KERB_GAP;
    const count = Math.ceil(Math.abs(sweep) / 0.35);
    return Array.from({ length: count + 1 }, (_, i) => {
      const angle = start + (sweep * i) / count;
      return [cx + Math.sin(angle) * radius, cz + Math.cos(angle) * radius] as Spot;
    });
  }

  private addWalk(points: Spot[]) {
    const [first, last] = [points[0], points[points.length - 1]];
    const closed = Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.1;
    const starts = [0];
    points.forEach((p, i) => {
      if (i)
        starts.push(starts[i - 1] + Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]));
    });
    const length = starts[starts.length - 1];
    if (length < MIN_WALK) return;
    const count = Math.ceil(length);
    const xs = new Float32Array(count + 1);
    const zs = new Float32Array(count + 1);
    let k = 0;
    for (let i = 0; i <= count; i += 1) {
      const s = (i / count) * length;
      while (k < points.length - 2 && starts[k + 1] < s) k += 1;
      const t = (s - starts[k]) / (starts[k + 1] - starts[k] || 1);
      xs[i] = points[k][0] + (points[k + 1][0] - points[k][0]) * t;
      zs[i] = points[k][1] + (points[k + 1][1] - points[k][1]) * t;
    }
    const walk = new Walk(xs, zs, closed, length);
    this.walks.push(walk);
    walk.segments((i, ax, az, bx, bz) => this.grid.insert([ax, az], [bx, bz], { walk, i }));
  }

  private linkCrossings() {
    this.world.crossings.forEach((source) => {
      const attach = ([x, z]: readonly [number, number] | number[]) => {
        if (!this.standable(x, z)) return null;
        const near = this.nearest(x, z, 2.2);
        if (!near || !this.lineClear(x, z, near.x, near.z)) return null;
        return { x, z, walk: near.walk, s: near.s };
      };
      const a = attach(source.a);
      const b = attach(source.b);
      if (!a || !b) return;
      const crossing = this.crossings.length;
      const length = Math.hypot(a.x - b.x, a.z - b.z);
      this.crossings.push({ source, ends: [a, b], length });
      a.walk.stops.push({ s: a.s, crossing, end: 0 });
      b.walk.stops.push({ s: b.s, crossing, end: 1 });
    });
  }
}
