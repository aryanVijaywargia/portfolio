import type { PedestrianApi, SimContext } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";
import type { LaneLine, Movement, TrafficNetwork } from "./network";
import { isDriving, type Pilot } from "./pilot";
import { distanceToVehicle } from "./shape";

const MAX_AT_ONCE = 3;
/** Seconds after which a waiting vehicle's path is kept free for it. */
const PRIORITY_AFTER = 4;
/** Seconds a cleared vehicle may dither before the junction is offered to others. */
const GRANT_EXPIRES = 8;
/** Seconds to wait for someone standing in the junction before entering anyway. */
const OBSTRUCTION_PATIENCE = 22;

const JAM_AFTER = 14;

type Verdict = "go" | "conflict" | "wait";

const reach = { x: 0, z: 0, heading: 0 };

/**
 * First come, first served, with up to three non-conflicting paths at once. A vehicle only gets
 * in when there is room for it beyond, and short links between junctions are claimed together
 * with the junction behind them. Nobody therefore waits inside a junction for another one, so
 * no cycle of waiting can form.
 */
export class Junctions {
  private readonly queue: Pilot[] = [];

  constructor(
    private readonly ctx: SimContext,
    private readonly network: TrafficNetwork,
    private readonly pilots: Pilot[],
    private readonly pedestrians: () => PedestrianApi | null,
    private readonly planAhead: (p: Pilot, count: number) => void
  ) {}

  update() {
    const { queue } = this;
    queue.length = 0;
    this.pilots.forEach((p) => {
      if (!isDriving(p)) return;
      this.letGo(p);
      if (p.stuckFor > JAM_AFTER && !p.turning) p.line.jammedUntil = this.ctx.time + 6;
      if (this.wantsIn(p)) {
        if (p.askedAt < 0) p.askedAt = this.ctx.time;
        queue.push(p);
      } else {
        p.askedAt = -1;
      }
    });
    queue.sort((a, b) => this.rank(a) - this.rank(b) || a.vehicle.id - b.vehicle.id);
    queue.forEach((p, index) => this.consider(p, index));
  }

  /** The junction is ours alone, so there is space to steer around something in it. */
  isAlone(p: Pilot) {
    const node = p.route[0]?.node;
    return !this.pilots.some(
      (o) => o !== p && isDriving(o) && o.holds.some((hold) => hold.node === node)
    );
  }

  revoke(p: Pilot) {
    const open = p.turning ? 1 : 0;
    const dropped = p.route.slice(open, p.granted);
    p.holds = p.holds.filter((hold) => !dropped.includes(hold));
    p.granted = Math.min(p.granted, open);
  }

  private rank(p: Pilot) {
    return p.askedAt - (p.summonedFor >= 0 ? 1000 : 0);
  }

  private letGo(p: Pilot) {
    const tail = p.s - VEHICLE_SPECS[p.vehicle.kind].length / 2;
    p.holds = p.holds.filter((hold) => {
      if (p.route.indexOf(hold) >= 0 && p.route.indexOf(hold) < p.granted) return true;
      if (p.turning) return p.route[0].from === hold.to && p.s < 6;
      return p.line === hold.to && tail < hold.to.clear;
    });
    const nose = p.s + VEHICLE_SPECS[p.vehicle.kind].length / 2;
    const idle = this.ctx.time - p.grantedAt > GRANT_EXPIRES;
    if (p.granted && !p.turning && idle && nose < p.line.stop + 0.3 && p.vehicle.speed < 1) {
      this.revoke(p);
    }
  }

  private wantsIn(p: Pilot) {
    if (p.turning || p.granted || p.merging || (p.slot && p.slot.line === p.line)) return false;
    // Finish overtaking first, or both would swing into the junction side by side.
    if (p.passing && "control" in p.passing && p.passing.control === "traffic") return false;
    const { speed } = p.vehicle;
    const nose = p.s + VEHICLE_SPECS[p.vehicle.kind].length / 2;
    if (p.line.stop - nose > 16 + (speed * speed) / 5) return false;
    return !this.pilots.some(
      (o) => o !== p && isDriving(o) && o.line === p.line && !o.turning && o.s > p.s && !o.granted
    );
  }

  private consider(p: Pilot, index: number) {
    const { length } = VEHICLE_SPECS[p.vehicle.kind];
    let count = 1;
    this.planAhead(p, 2);
    while (count < 4) {
      const { to } = p.route[count - 1];
      if (to.stop - to.clear >= length + 2 || p.slot?.line === to) break;
      count += 1;
      this.planAhead(p, count + 1);
    }
    for (let i = 0; i < count; i += 1) {
      if (this.judge(p, p.route[i], i === count - 1, index) !== "go") return;
    }
    p.granted = count;
    p.grantedAt = this.ctx.time;
    for (let i = 0; i < count; i += 1) p.holds.push(p.route[i]);
  }

  private judge(p: Pilot, movement: Movement, last: boolean, index: number): Verdict {
    let company = 0;
    for (const other of this.pilots) {
      if (other === p || !isDriving(other)) continue;
      for (const hold of other.holds) {
        if (hold.node !== movement.node) continue;
        company += 1;
        if (this.clash(p, movement, other, hold)) return "conflict";
      }
    }
    if (company >= MAX_AT_ONCE) return "conflict";
    if (!this.hasRoom(p, movement.to, last)) return "wait";
    if (this.crossingBusy(movement)) return "wait";
    if (this.exitNeedsBothLanes(p, movement)) return "wait";
    const waited = this.ctx.time - p.askedAt;
    if (waited < OBSTRUCTION_PATIENCE && this.obstructed(p, movement)) return "wait";
    // Someone who has waited long enough, and could go, is not overtaken by a clashing path.
    for (let i = 0; i < index; i += 1) {
      const other = this.queue[i];
      const next = other.route[0];
      if (other.granted || !next || next.node !== movement.node) continue;
      if (this.ctx.time - other.askedAt < PRIORITY_AFTER) continue;
      if (this.clash(p, movement, other, next) && this.hasRoom(other, next.to, true)) {
        return "conflict";
      }
    }
    return "go";
  }

  private clash(p: Pilot, a: Movement, other: Pilot, b: Movement) {
    if (a.from === b.from) return a.uTurn || b.uTurn;
    const mine = VEHICLE_SPECS[p.vehicle.kind];
    const theirs = VEHICLE_SPECS[other.vehicle.kind];
    // Long vehicles swing wide of their line in a bend.
    const swing = (mine.length > 6 ? 0.8 : 0) + (theirs.length > 6 ? 0.8 : 0);
    return this.network.separation(a, b) < (mine.width + theirs.width) / 2 + 0.5 + swing;
  }

  private hasRoom(p: Pilot, line: LaneLine, last: boolean) {
    let end = line.stop;
    let promised = 0;
    for (const other of this.pilots) {
      if (other === p || !isDriving(other)) continue;
      const { length } = VEHICLE_SPECS[other.vehicle.kind];
      if (!other.turning && other.line === line) {
        if (!last && !other.granted && other.vehicle.speed < 3) return false;
        end = Math.min(end, other.s - length / 2 + other.vehicle.speed * 1.5);
      } else if (other.holds.some((hold) => hold.to === line)) {
        promised += length + 1.5;
      }
    }
    if (!last) return true;
    // A lane too short for this vehicle is left at once, so its length does not matter.
    const need = Math.min(VEHICLE_SPECS[p.vehicle.kind].length + 1.2, line.stop - line.clear - 0.1);
    return end - line.clear - promised >= need;
  }

  private crossingBusy({ from, to }: Movement) {
    const people = this.pedestrians();
    if (!people) return false;
    return (
      from.crossings.some(({ id, s }) => s > from.stop && people.crossingBusy(id)) ||
      to.crossings.some(({ id, s }) => s < to.clear && people.crossingBusy(id))
    );
  }

  /**
   * Something parked just past the junction means swinging into the oncoming lane at once. With
   * someone waiting there, both would stand nose to nose, so they come out first.
   */
  private exitNeedsBothLanes(p: Pilot, { to }: Movement) {
    const { length, width } = VEHICLE_SPECS[p.vehicle.kind];
    const reachable = Math.min(to.track.length, to.clear + length + 10);
    const parked = this.ctx.vehicles.some((other) => {
      if (!other.active || other.control === "traffic" || Math.abs(other.speed) > 1) return false;
      for (let s = 0; s < reachable; s += 2) {
        to.track.at(s, reach);
        if (distanceToVehicle(reach.x, reach.z, other) < width / 2 + 0.3) return true;
      }
      return false;
    });
    if (!parked) return false;
    const { opposite } = to;
    const from = opposite.track.length - reachable - 14;
    return this.pilots.some((o) => o !== p && isDriving(o) && o.line === opposite && o.s > from);
  }

  private obstructed(p: Pilot, movement: Movement) {
    const side = VEHICLE_SPECS[p.vehicle.kind].width / 2 + 0.3;
    return this.ctx.vehicles.some((other) => {
      if (!other.active || other.control === "traffic" || Math.abs(other.speed) > 1) return false;
      if (Math.hypot(other.x - p.vehicle.x, other.z - p.vehicle.z) > 60) return false;
      for (let s = 0; s <= movement.track.length; s += 1.5) {
        movement.track.at(s, reach);
        if (distanceToVehicle(reach.x, reach.z, other) < side) return true;
      }
      return false;
    });
  }
}
