import type { World } from "lib/boring/world/world";

type Point = readonly [number, number];

const REROUTE_SECONDS = 0.6;
/** Closer than this the way is in plain sight, and a detour by road would mislead. */
const IN_SIGHT = 25;

/** The GPS line from the player to wherever the job leads. */
export class Navigation {
  readonly route: { current: readonly Point[] } = { current: [] };
  /** Metres left along the line, or null without a marker. */
  remaining: number | null = null;
  private sinceRoute = Infinity;
  private goal = "";

  constructor(private readonly world: World) {}

  update(seconds: number, x: number, z: number, marker: Point | null) {
    this.sinceRoute += seconds;
    const goal = marker?.join() ?? "";
    if (goal === this.goal && this.sinceRoute < REROUTE_SECONDS) return;
    this.goal = goal;
    this.sinceRoute = 0;
    const route = marker ? this.wayTo(x, z, marker) : [];
    this.route.current = route;
    this.remaining = marker
      ? route
          .slice(1)
          .reduce((sum, q, i) => sum + Math.hypot(q[0] - route[i][0], q[1] - route[i][1]), 0)
      : null;
  }

  private wayTo(x: number, z: number, marker: Point): Point[] {
    if (Math.hypot(marker[0] - x, marker[1] - z) < IN_SIGHT) return [[x, z], marker];
    return this.world.findRoute([x, z], [marker[0], marker[1]]);
  }
}
