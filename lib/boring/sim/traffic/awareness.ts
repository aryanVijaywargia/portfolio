import type { Pedestrian, PedestrianApi, Player, SimContext, Vehicle } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";
import type { Junctions } from "./junctions";
import { kerbLimit, type LaneLine } from "./network";
import { isDriving, isIrregular, latAhead, LAT_EASE, lineAhead, OFF_ROUTE, pathDistance, poseAhead, usualLat, type Blocker, type Obstacle, type Pilot } from "./pilot";
import { distanceToVehicle } from "./shape";
import type { Track } from "./track";

/** Comfortable braking, m/s². */
export const COMFORT = 3.4;
const SAMPLE = 1.2;
const SIDE_MARGIN = 0.32;
const PERSON_RADIUS = 0.3;
/** Seconds of standing still before driving around each kind of obstacle. */
const PATIENCE: Partial<Record<Obstacle, number>> = { slow: 0, parked: 0, still: 4, person: 8 };
const GAP: Record<Obstacle, number> = {
  none: 0,
  queue: 1.7,
  slow: 3,
  parked: 4.6,
  still: 4.6,
  person: 4.6,
  crossing: 0,
};

/** A person is given this much room, as a square around them. */
const PERSON_BODY = { length: 1.2, width: 1.2 };
const bodyOf = (blocker: Blocker) =>
  "kind" in blocker ? VEHICLE_SPECS[blocker.kind] : PERSON_BODY;

const point = { x: 0, z: 0, heading: 0 };

export const isOnFoot = (player: Player) =>
  player.vehicle === null || player.mode === "on-foot" || player.mode === "requesting-ride";

/** Looks along a pilot's route for whatever it has to slow down for, and plans ways around. */
export class Awareness {
  constructor(
    private readonly ctx: SimContext,
    private readonly pilots: Pilot[],
    private readonly junctions: Junctions,
    private readonly pedestrians: () => PedestrianApi | null
  ) {}

  look(p: Pilot) {
    const { vehicle } = p;
    const spec = VEHICLE_SPECS[vehicle.kind];
    const { speed } = vehicle;
    const range = 10 + speed * 1.2 + (speed * speed) / (2 * COMFORT);
    p.room = Infinity;
    p.roomSpeed = 0;
    p.obstacle = "none";
    p.blocker = null;
    const fx = Math.sin(vehicle.heading);
    const fz = Math.cos(vehicle.heading);
    for (const other of this.ctx.vehicles) {
      if (other === vehicle || !other.active) continue;
      const theirs = VEHICLE_SPECS[other.kind];
      const dx = other.x - vehicle.x;
      const dz = other.z - vehicle.z;
      const distance = Math.hypot(dx, dz);
      if (distance > range + spec.length / 2 + theirs.length) continue;
      if (other.control === "traffic") {
        this.watchTraffic(p, this.pilots[other.id], range);
      } else if (dx * fx + dz * fz > -theirs.length) {
        const margin = p.passing === other ? 0.08 : SIDE_MARGIN;
        const ahead = this.clearAhead(p, other, range, p.latTarget, margin);
        if (ahead < range) {
          const closing = other.speed * Math.cos(other.heading - vehicle.heading);
          const kind = other.control === "none" ? "parked" : closing > 1 ? "queue" : "still";
          this.note(p, ahead, Math.max(0, closing), kind, other);
        }
      }
    }
    this.watchPeople(p, range);
    this.watchCrossings(p);
  }

  /** Starts or ends going around the current blocker. */
  steerAround(p: Pilot) {
    if (p.passing) {
      if (this.isBehind(p, p.passing) || (p.waited > 6 && !this.isAlongside(p, p.passing))) {
        p.passing = null;
        p.latTarget = usualLat(p);
      }
      return;
    }
    const patience = PATIENCE[p.obstacle];
    if (patience === undefined || p.waited < patience || !p.blocker || p.merging) return;
    if (this.ctx.time < p.nextPassAt) return;
    p.nextPassAt = this.ctx.time + 0.3;
    const target = this.wayAround(p, p.blocker);
    if (target === null) return;
    p.passing = p.blocker;
    p.waited = 0;
    p.latTarget = target;
  }

  /** Nobody is about to drive through the space beside a parked vehicle that wants to leave. */
  canMerge(p: Pilot) {
    const { vehicle } = p;
    const sin = Math.sin(vehicle.heading);
    const cos = Math.cos(vehicle.heading);
    return !this.ctx.vehicles.some((other) => {
      if (other === vehicle || !other.active || Math.abs(other.speed) < 0.4) return false;
      const dx = other.x - vehicle.x;
      const dz = other.z - vehicle.z;
      const along = dx * sin + dz * cos;
      const across = Math.abs(dx * cos - dz * sin);
      const sameWay = Math.cos(other.heading - vehicle.heading) > 0.3;
      return sameWay && across < 6 && along < 7 && along > -10 - other.speed * 2.2;
    });
  }

  /** Free of vehicles and people for `side` metres either way of the curve. */
  isCurveFree(p: Pilot, track: Track) {
    const side = VEHICLE_SPECS[p.vehicle.kind].width / 2 + 0.3;
    for (let s = 0; s <= track.length + 1; s += 1) {
      track.at(s, point);
      if (!this.ctx.world.onRoad(point.x, point.z, 0.2 - side)) return false;
      const { x, z } = point;
      const reach = s > track.length - 1 ? 8 : side + (s > 1.5 ? 0.3 : 0);
      const blocked = this.ctx.vehicles.some(
        (other) => other !== p.vehicle && other.active && distanceToVehicle(x, z, other) < reach
      );
      if (blocked || this.someoneWithin(x, z, side + 1)) return false;
    }
    return true;
  }

  private note(p: Pilot, distance: number, speed: number, kind: Obstacle, blocker: Blocker | null) {
    const room = distance - (p.passing === blocker && blocker ? 0.7 : GAP[kind]);
    const safe = speed * speed + 2 * COMFORT * room;
    if (safe >= p.roomSpeed * p.roomSpeed + 2 * COMFORT * p.room) return;
    p.room = room;
    p.roomSpeed = speed;
    p.obstacle = kind;
    p.blocker = blocker;
  }

  private watchTraffic(p: Pilot, other: Pilot, range: number) {
    if (p.merging || other.passing === p.vehicle) return;
    const mine = VEHICLE_SPECS[p.vehicle.kind];
    const theirs = VEHICLE_SPECS[other.vehicle.kind];
    const leaving = (other.slot !== null && other.lat > 0.5) || other.merging;
    const kind =
      leaving && other.vehicle.speed < 2
        ? "parked"
        : other.vehicle.kind === "bicycle" &&
          p.vehicle.kind !== "bicycle" &&
          other.vehicle.speed > 1 &&
          !other.turning
        ? "slow"
        : "queue";
    const distance = pathDistance(p, other, range + 10);
    if (distance > 0) {
      const beside = Math.abs(other.lat - latAhead(p, distance, p.latTarget));
      if (beside > (mine.width + theirs.width) / 2 + 0.2) return;
      const gap = distance - (mine.length + theirs.length) / 2;
      this.note(p, gap, other.vehicle.speed, kind, other.vehicle);
      return;
    }
    if (distance > OFF_ROUTE) return;
    const from = p.turning ? p.route[0].from : p.line;
    const parting = other.holds.some((hold) => hold.from === from && hold !== p.route[0]);
    if (!parting && !isIrregular(other) && !isIrregular(p)) return;
    const dx = other.vehicle.x - p.vehicle.x;
    const dz = other.vehicle.z - p.vehicle.z;
    const { heading } = p.vehicle;
    if (dx * Math.sin(heading) + dz * Math.cos(heading) < 0) return;
    const margin = parting ? 0.55 : SIDE_MARGIN;
    const gap = this.clearAhead(p, other.vehicle, range, p.latTarget, margin);
    if (gap >= range) return;
    const facing = Math.cos(other.vehicle.heading - heading);
    this.note(
      p,
      gap - (facing < 0 ? 3 : 0),
      Math.max(0, facing) * other.vehicle.speed,
      "queue",
      other.vehicle
    );
  }

  private watchPeople(p: Pilot, range: number) {
    this.ctx.pedestrians.forEach((person) => {
      if (person.active) this.watchPerson(p, person, range);
    });
    if (isOnFoot(this.ctx.player)) this.watchPerson(p, this.ctx.player, range);
  }

  private watchPerson(p: Pilot, person: Player | Pedestrian, range: number) {
    const { vehicle } = p;
    const dx = person.x - vehicle.x;
    const dz = person.z - vehicle.z;
    if (dx * dx + dz * dz > (range + 6) * (range + 6)) return;
    if (dx * Math.sin(vehicle.heading) + dz * Math.cos(vehicle.heading) < 0) return;
    const spec = VEHICLE_SPECS[vehicle.kind];
    const side = spec.width / 2 + PERSON_RADIUS + (p.passing === person ? 0.2 : p.slot ? 0.1 : 0.4);
    const nx = person.x + Math.sin(person.heading) * person.speed * 0.8;
    const nz = person.z + Math.cos(person.heading) * person.speed * 0.8;
    for (let d = spec.length / 2; d < range + spec.length / 2; d += SAMPLE) {
      this.sample(p, d, p.latTarget);
      const now = Math.hypot(person.x - point.x, person.z - point.z);
      const soon = Math.hypot(nx - point.x, nz - point.z);
      if (Math.min(now, soon) < side) {
        this.note(p, d - spec.length / 2, 0, "person", person);
        return;
      }
    }
  }

  private watchCrossings(p: Pilot) {
    const people = this.pedestrians();
    if (!people) return;
    const { length } = VEHICLE_SPECS[p.vehicle.kind];
    const check = (id: string, distance: number) => {
      const room = distance - length / 2 - 1.8;
      const { speed } = p.vehicle;
      const needed = (speed * speed) / (2 * VEHICLE_SPECS[p.vehicle.kind].braking * 0.7);
      if (room < -0.6 || room < needed - 0.5 || room > 45 || !people.crossingBusy(id)) return;
      this.note(p, room, 0, "crossing", null);
    };
    if (!p.turning) p.line.crossings.forEach(({ id, s }) => check(id, s - p.s));
    const next = p.route[0];
    if (!next) return;
    const base = (p.turning ? 0 : next.start) + next.track.length - next.end - p.s;
    next.to.crossings.forEach(({ id, s }) => check(id, base + s));
  }

  /** Free distance from the front bumper to `other` along the planned line, up to `range`. */
  private clearAhead(p: Pilot, other: Vehicle, range: number, lat: number, margin: number) {
    const spec = VEHICLE_SPECS[p.vehicle.kind];
    const start = spec.length / 2;
    for (let d = start; d < range + start; ) {
      this.sample(p, d, lat);
      const gap = distanceToVehicle(point.x, point.z, other) - spec.width / 2 - margin;
      if (gap < 0) return d - start;
      d += Math.max(SAMPLE, gap * 0.8);
    }
    return range;
  }

  private sample(p: Pilot, ahead: number, lat: number) {
    poseAhead(p, ahead, point);
    const offset = latAhead(p, ahead, lat);
    point.x += Math.cos(point.heading) * offset;
    point.z -= Math.sin(point.heading) * offset;
  }

  private someoneWithin(x: number, z: number, r: number, except: Blocker | null = null) {
    const { player, pedestrians } = this.ctx;
    if (player !== except && isOnFoot(player) && Math.hypot(player.x - x, player.z - z) < r)
      return true;
    return pedestrians.some((q) => q !== except && q.active && Math.hypot(q.x - x, q.z - z) < r);
  }

  private isBehind(p: Pilot, other: Blocker) {
    if ("active" in other && !other.active) return true;
    const along = this.alongside(p, other);
    const reach = (VEHICLE_SPECS[p.vehicle.kind].length + bodyOf(other).length) / 2;
    return along < -reach - 0.8 || along > 45;
  }

  private isAlongside(p: Pilot, other: Blocker) {
    const reach = (VEHICLE_SPECS[p.vehicle.kind].length + bodyOf(other).length) / 2;
    return this.alongside(p, other) < reach + 0.5;
  }

  private alongside({ vehicle }: Pilot, other: Blocker) {
    return (
      (other.x - vehicle.x) * Math.sin(vehicle.heading) +
      (other.z - vehicle.z) * Math.cos(vehicle.heading)
    );
  }

  /** Sideways offset that clears `other`, or null when going now would be unwise. */
  private wayAround(p: Pilot, other: Blocker): number | null {
    const spec = VEHICLE_SPECS[p.vehicle.kind];
    const theirs = bodyOf(other);
    let centre = 0;
    let nearest = Infinity;
    for (let d = 0; d < 50; d += 1) {
      poseAhead(p, d, point);
      const gap = Math.hypot(point.x - other.x, point.z - other.z);
      if (gap < nearest) {
        nearest = gap;
        centre = d;
      }
    }
    poseAhead(p, centre, point);
    const turn = other.heading - point.heading;
    const cos = Math.abs(Math.cos(turn));
    const sin = Math.abs(Math.sin(turn));
    const halfAcross = (theirs.width * cos + theirs.length * sin) / 2;
    const halfAlong = (theirs.length * cos + theirs.width * sin) / 2;
    const offset =
      (other.x - point.x) * Math.cos(point.heading) - (other.z - point.z) * Math.sin(point.heading);
    const line = lineAhead(p, centre);
    const { width } = line.lane.road;
    const clearance = spec.width / 2 + SIDE_MARGIN + 0.12;
    const right = offset - halfAcross - clearance;
    const left = offset + halfAcross + clearance;
    const kerb = kerbLimit(line, p.vehicle.kind);
    const leftFits = left <= kerb;
    const rightFits = right >= -(width * 0.75 - spec.width / 2 - 0.2);
    if (!leftFits && !rightFits) return null;
    const target = leftFits && (!rightFits || Math.abs(left) < Math.abs(right)) ? left : right;

    const alongside = centre + halfAlong + spec.length / 2 + 2;
    const cruise = Math.min(line.lane.speedLimit, spec.topSpeed) * spec.cruise;
    const moving = Math.max(0, other.speed * Math.cos(turn));
    if (cruise - moving < 1.2 || (moving > 0.5 && p.granted)) return null;
    const pace = Math.max(p.vehicle.speed, Math.min(cruise, 5));
    const seconds =
      moving > 0.5 ? alongside / Math.max(1, cruise - moving) : alongside / (pace * 0.75);
    const travel = moving > 0.5 ? seconds * cruise : alongside;
    if (p.slot?.line === p.line && !p.turning && p.s + travel + 6 > p.slot.s) return null;
    if (!this.staysOnRoad(p, travel + 2, target, moving > 0.5)) return null;
    if (!this.returnIsFree(p, other, centre + halfAlong, spec.length + 6)) return null;
    // Within our own half there is no one to meet.
    const oncoming = target - spec.width / 2 < -width / 4 + 0.15;
    if (oncoming && !this.oncomingIsClear(p, line.opposite, other, travel, seconds)) return null;
    for (let d = spec.length / 2; d < alongside; d += SAMPLE) {
      this.sample(p, d, target);
      if (this.someoneWithin(point.x, point.z, spec.width / 2 + 0.8, other)) return null;
      const { x, z } = point;
      const hit = this.ctx.vehicles.some(
        (o) =>
          o.active &&
          o !== p.vehicle &&
          (o !== other || (moving < 0.5 && d > LAT_EASE)) &&
          distanceToVehicle(x, z, o) < spec.width / 2 + 0.15
      );
      if (hit) return null;
    }
    return target;
  }

  private staysOnRoad(p: Pilot, travel: number, target: number, moving: boolean) {
    const { length, width } = VEHICLE_SPECS[p.vehicle.kind];
    if (!p.turning && p.s + travel + length / 2 < p.line.stop) return true;
    // Having waited a while, share the junction: everyone watches a vehicle off its line.
    const patient = p.waited > 10;
    if (moving || !p.granted || !(patient || this.junctions.isAlone(p))) return false;
    for (let d = 1; d < travel; d += 1.5) {
      this.sample(p, d, target);
      if (!this.ctx.world.onRoad(point.x, point.z, (patient ? 0.6 : 0.1) - width / 2)) return false;
    }
    return true;
  }

  /** Space to pull back in beyond the obstacle. */
  private returnIsFree(p: Pilot, passed: Blocker, front: number, need: number) {
    return !this.pilots.some((o) => {
      if (o === p || !isDriving(o) || o.vehicle === passed) return false;
      const distance = pathDistance(p, o, 60);
      if (distance <= 0) return false;
      const tail = distance - VEHICLE_SPECS[o.vehicle.kind].length / 2;
      return distance > 1 && tail < front + need + p.vehicle.speed && o.vehicle.speed < 5;
    });
  }

  private oncomingIsClear(
    p: Pilot,
    opposite: LaneLine,
    passed: Blocker,
    travel: number,
    seconds: number
  ) {
    const sin = Math.sin(p.vehicle.heading);
    const cos = Math.cos(p.vehicle.heading);
    return !this.ctx.vehicles.some((other) => {
      if (other === p.vehicle || other === passed || !other.active) return false;
      const dx = other.x - p.vehicle.x;
      const dz = other.z - p.vehicle.z;
      const theirSpeed = Math.max(5, Math.abs(other.speed));
      if (Math.hypot(dx, dz) > travel + theirSpeed * seconds + 10) return false;
      if (dx * sin + dz * cos < -4) return false;
      if (other.control === "none") return false;
      if (other.control === "player") return Math.abs(other.speed) > 0.5;
      const pilot = this.pilots[other.id];
      // Someone standing well beyond is waiting for us, not coming.
      const clearOfUs = dx * sin + dz * cos > travel + VEHICLE_SPECS[other.kind].length / 2 + 5;
      if (p.waited > 5 && pilot.waited > 3 && clearOfUs) return false;
      return pilot.line === opposite || pilot.holds.some((hold) => hold.to === opposite);
    });
  }
}
