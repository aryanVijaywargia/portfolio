import type { World } from "lib/boring/world/world";

type Point = [number, number];

const REROUTE_SECONDS = 0.8;
/** Wide enough that the road end of every route counts as arriving. */
const ARRIVAL_MARGIN = 22;

/** GPS and sightseeing: a route to the chosen landmark, and which ones have been seen. */
export class Navigation {
  readonly route: { current: readonly Point[] } = { current: [] };
  readonly visited = new Set<string>();
  destination: string | null = null;
  /** Metres left, or null without a destination. */
  remaining: number | null = null;
  private sinceRoute = Infinity;

  constructor(private readonly world: World) {}

  setDestination(landmark: string | null) {
    this.destination = landmark;
    this.route.current = [];
    this.remaining = null;
    this.sinceRoute = Infinity;
  }

  /** Returns the landmark reached for the first time, if any. */
  update(seconds: number, x: number, z: number) {
    this.sinceRoute += seconds;
    if (this.sinceRoute < REROUTE_SECONDS) return null;
    this.sinceRoute = 0;
    const near = this.world.data.landmarks.find(
      ({ p, radius }) => radius > 0 && Math.hypot(p[0] - x, p[1] - z) < radius + ARRIVAL_MARGIN
    );
    if (near && near.id === this.destination) this.setDestination(null);
    if (this.destination) {
      const { p } = this.world.landmark(this.destination);
      const road = this.world.nearestRoad(p[0], p[1], 200);
      const route = this.world.findRoute([x, z], road ? [road.x, road.z] : p);
      this.route.current = route;
      this.remaining = route
        .slice(1)
        .reduce((sum, q, i) => sum + Math.hypot(q[0] - route[i][0], q[1] - route[i][1]), 0);
    }
    if (!near || this.visited.has(near.id)) return null;
    this.visited.add(near.id);
    return near;
  }
}
