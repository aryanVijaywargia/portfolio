import type { WorldRoad } from "lib/boring/map/world-types";
import { angleDelta } from "lib/boring/world/geometry";

import { Awareness, COMFORT, isOnFoot } from "./traffic/awareness";
import { Junctions } from "./traffic/junctions";
import { kerbLimit, TrafficNetwork, type LaneLine, type Movement } from "./traffic/network";
import { createPilot, currentTrack, isDriving, isPullingOver, LAT_EASE, seat, usualLat, type KerbSlot, type Pilot } from "./traffic/pilot";
import { footprintOverlap } from "./traffic/shape";
import { curveTrack } from "./traffic/track";
import type { PedestrianApi, SimContext, TrafficApi, TrafficDebug, Vehicle, VehicleKind } from "./types";
import { VEHICLE_SPECS } from "./vehicle-specs";

/** 34 for the high preset, plus parked, borrowed and summoned vehicles. */
export const VEHICLE_POOL_SIZE = 48;

/** Nothing appears or vanishes closer than this, nor in plain view closer than `FAR_VIEW`. */
const HIDDEN = 95;
const FAR_VIEW = 170;
const SPAWN_FAR = 210;
const DESPAWN = 230;
const FIRST_FILL = 26;
/**
 * Seconds without moving before a vehicle is recovered. Out of view it goes back to the pool;
 * in view it turns round as soon as there is space to.
 */
export const STUCK_TIMEOUT = 25;
/** The same, when the way is blocked by the player or something left on the road. */
const BLOCKED_TIMEOUT = 12;
const RIDE_REACH = 18;
const RIDE_CONE = Math.PI / 3;
/** Summoned vehicles that take longer than this start again from somewhere nearer. */
const SUMMON_RETRY = 40;

/** Seconds at a junction before trying another exit. */
const DIVERT_AFTER = 8;
/** Seconds a summoned vehicle waits behind a blockage before stopping where it is. */
const SUMMON_SETTLE = 14;

const KINDS = Object.keys(VEHICLE_SPECS) as VehicleKind[];
const TOTAL_WEIGHT = KINDS.reduce((sum, kind) => sum + VEHICLE_SPECS[kind].spawnWeight, 0);

const pose = { x: 0, z: 0, heading: 0 };
const probe = { kind: "hatchback" as VehicleKind, x: 0, z: 0, heading: 0 };

export const createVehiclePool = (): Vehicle[] =>
  Array.from({ length: VEHICLE_POOL_SIZE }, (_, id) => ({
    id,
    active: false,
    kind: "hatchback",
    tint: 0,
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    steer: 0,
    control: "none",
    state: "parked",
    occupied: false,
    consented: false,
    reservedBy: null,
    indicator: 0,
    braking: false,
  }));

/** Ambient traffic. `ctx.vehicles` must come from `createVehiclePool`: ids are pool indices. */
export class TrafficSystem implements TrafficApi {
  private readonly network: TrafficNetwork;
  private readonly pilots: Pilot[];
  private readonly junctions: Junctions;
  private readonly awareness: Awareness;
  private tick = 0;
  private recovered = 0;

  constructor(private readonly ctx: SimContext, pedestrians: () => PedestrianApi | null) {
    this.network = new TrafficNetwork(ctx.world);
    this.pilots = ctx.vehicles.map(createPilot);
    this.junctions = new Junctions(ctx, this.network, this.pilots, pedestrians, this.planAhead);
    this.awareness = new Awareness(ctx, this.pilots, this.junctions, pedestrians);
  }

  step(dt: number) {
    if (this.tick === 0) this.fill();
    if (this.tick % 15 === 0) this.populate(15 * dt);
    if (this.tick % 6 === 0) this.junctions.update();
    this.pilots.forEach((p) => {
      if (!isDriving(p)) return;
      // Nobody can see far traffic, so it looks around less often. Motion stays at full rate.
      const every = this.playerDistance(p.vehicle.x, p.vehicle.z) > 90 ? 10 : 4;
      if ((this.tick + p.vehicle.id) % every === 0) {
        this.awareness.look(p);
        this.awareness.steerAround(p);
      }
      this.drive(p, dt);
    });
    this.tick += 1;
  }

  findRide(x: number, z: number, heading: number): Vehicle | null {
    let best: Vehicle | null = null;
    let bestScore = Infinity;
    this.pilots.forEach((p) => {
      const { vehicle } = p;
      if (!this.canOffer(p)) return;
      const dx = vehicle.x - x;
      const dz = vehicle.z - z;
      const distance = Math.hypot(dx, dz);
      const angle = Math.abs(angleDelta(heading, Math.atan2(dx, dz)));
      if (distance > RIDE_REACH || (angle > RIDE_CONE && distance > 1.5)) return;
      const score = distance + angle * 6;
      if (score < bestScore && this.slotAhead(p)) {
        bestScore = score;
        best = vehicle;
      }
    });
    return best;
  }

  pullOver(vehicle: Vehicle, reservedBy: string) {
    const p = this.pilots[vehicle.id];
    if (vehicle.reservedBy !== null && vehicle.reservedBy !== reservedBy) return false;
    if (!isDriving(p) || p.turning || p.passing || p.slot || p.granted) return false;
    const slot = this.slotAhead(p);
    if (!slot) return false;
    vehicle.reservedBy = reservedBy;
    p.slot = slot;
    return true;
  }

  release(vehicle: Vehicle) {
    vehicle.reservedBy = null;
    const p = this.pilots[vehicle.id];
    if (!vehicle.active || !vehicle.occupied) return;
    if (vehicle.control === "none") this.resume(vehicle);
    else if (vehicle.control === "traffic") this.forgetErrand(p);
  }

  resume(vehicle: Vehicle) {
    if (!vehicle.active || vehicle.control === "player") return;
    const p = this.pilots[vehicle.id];
    if (vehicle.control === "traffic") {
      this.forgetErrand(p);
      return;
    }
    const { x, z, heading } = vehicle;
    let best = { line: this.network.lines[0], s: 0, score: Infinity };
    this.network.lines.forEach((line) => {
      const { s, distance } = line.track.project(x, z);
      const score = distance + Math.abs(angleDelta(line.track.at(s, pose).heading, heading)) * 10;
      if (score < best.score) best = { line, s, score };
    });
    seat(p, best.line, best.s);
    best.line.track.at(best.s, pose);
    p.lat = (x - pose.x) * Math.cos(pose.heading) - (z - pose.z) * Math.sin(pose.heading);
    p.yaw = angleDelta(pose.heading, heading);
    p.merging = true;
    this.planAhead(p, 3);
    vehicle.control = "traffic";
    vehicle.occupied = true;
    vehicle.consented = false;
    vehicle.reservedBy = null;
    vehicle.state = "cruise";
    vehicle.speed = 0;
  }

  summon(x: number, z: number, kind: VehicleKind, reservedBy: string): Vehicle | null {
    const slot = this.slotNear(x, z, kind, 90);
    if (!slot) return null;
    const p = this.freePilot(true);
    if (!p || !this.enterTowards(p, slot, kind)) return null;
    p.goal = { x, z };
    p.vehicle.reservedBy = reservedBy;
    return p.vehicle;
  }

  /**
   * On the carriageway the vehicle is moved to the nearest kerb slot, so that traffic can still
   * pass. Off it, the pose is used as given.
   */
  park(kind: VehicleKind, x: number, z: number, heading: number): Vehicle | null {
    Object.assign(probe, { kind, x, z, heading });
    if (this.ctx.world.onRoad(x, z, VEHICLE_SPECS[kind].width / 2)) {
      const slot = this.slotNear(x, z, kind, 16, heading);
      if (!slot) return null;
      this.kerbPose(slot, kind);
    } else if (!this.ctx.world.isClear(x, z, VEHICLE_SPECS[kind].width / 2)) {
      return null;
    }
    const { player } = this.ctx;
    const tooClose = VEHICLE_SPECS[kind].length / 2 + 0.6;
    if (isOnFoot(player) && Math.hypot(player.x - probe.x, player.z - probe.z) < tooClose) {
      return null;
    }
    if (this.overlapsVehicle(0.3)) return null;
    const p = this.freePilot(true);
    if (!p) return null;
    const { vehicle } = p;
    const spot = { x: probe.x, z: probe.z, heading: probe.heading };
    this.reset(vehicle, kind);
    Object.assign(vehicle, spot, { control: "none", state: "parked", consented: true });
    p.visited = false;
    return vehicle;
  }

  dispose() {
    this.ctx.vehicles.forEach((vehicle) => (vehicle.active = false));
    this.pilots.forEach((p) => {
      p.route.length = 0;
      p.holds.length = 0;
    });
  }

  debug(): TrafficDebug {
    const active = this.pilots.filter((p) => p.vehicle.active);
    return {
      active: active.length,
      pooled: this.pilots.length,
      recovered: this.recovered,
      vehicles: active.map((p) => ({
        id: p.vehicle.id,
        kind: p.vehicle.kind,
        lane: p.vehicle.control === "traffic" ? p.line.lane.id : null,
        state: p.vehicle.state,
        stuckFor: p.vehicle.control === "traffic" ? p.stuckFor : 0,
      })),
    };
  }

  /** Internals for the debug overlay and tests: route, junction and obstacle of one vehicle. */
  inspect(id: number) {
    const p = this.pilots[id];
    return {
      lane: p.line?.lane.id ?? null,
      turning: p.turning,
      next: p.route[0]?.to.lane.id ?? null,
      granted: p.granted,
      obstacle: p.obstacle,
      blocker: p.blocker && "id" in p.blocker ? p.blocker.id : null,
      room: p.room,
      passing: p.passing !== null,
      merging: p.merging,
      waited: p.waited,
    };
  }

  // --- driving -----------------------------------------------------------------------------

  private drive(p: Pilot, dt: number) {
    const { vehicle } = p;
    const spec = VEHICLE_SPECS[vehicle.kind];
    if (p.slot && this.tryPark(p)) return;
    if (p.merging && (p.waited > 0.8 || vehicle.speed > 0.5)) {
      if (this.awareness.canMerge(p)) p.merging = false;
    }
    if (!p.merging) p.latTarget = this.aim(p);
    const target = p.merging ? 0 : this.targetSpeed(p);
    const wanted = (target - vehicle.speed) / 0.22;
    const pull = Math.min(3.2, spec.acceleration * 0.38);
    const rate = Math.max(-spec.braking * 0.85, Math.min(pull, wanted));
    vehicle.speed = Math.max(0, vehicle.speed + rate * dt);
    if (target < 0.05 && vehicle.speed < 0.08) vehicle.speed = 0;
    // Lamps should not flicker on every small correction.
    if (rate < -1.1 || vehicle.speed < 0.05) vehicle.braking = true;
    else if (rate > -0.4) vehicle.braking = false;

    const moved = vehicle.speed * dt;
    if (p.room < Infinity) p.room -= (vehicle.speed - p.roomSpeed) * dt;
    this.advance(p, moved);
    this.settle(p, moved);
    this.signal(p);
    this.watchTheClock(p, dt);
  }

  private aim(p: Pilot) {
    if (p.passing) return p.latTarget;
    if (!p.slot || p.slot.line !== p.line || p.turning) return usualLat(p);
    return p.slot.s - p.s < 17 ? kerbLimit(p.line, p.vehicle.kind) : usualLat(p);
  }

  private targetSpeed(p: Pilot) {
    const { vehicle, line } = p;
    const spec = VEHICLE_SPECS[vehicle.kind];
    const track = currentTrack(p);
    let speed = Math.min(line.lane.speedLimit * spec.cruise * p.pace, track.limitAt(p.s));
    if (p.passing) speed = Math.max(Math.min(speed, 6), Math.min(speed, p.passing.speed + 4));
    const within = (distance: number, end: number, ease = COMFORT) => {
      speed = Math.min(speed, Math.sqrt(end * end + 2 * ease * Math.max(0, distance)));
    };
    const next = p.route[0];
    if (!p.turning && next) {
      within(next.start - p.s, next.track.limitAt(0));
      if (!p.granted) within(line.stop - p.s - spec.length / 2 - 0.2, 0);
    } else if (next) {
      within(next.track.length - p.s, next.to.track.limitAt(next.end));
    }
    if (p.slot && p.slot.line === line && !p.turning) within(p.slot.s - p.s, 0, 2.6);
    if (p.room < Infinity) within(p.room - vehicle.speed * 0.45, p.roomSpeed);
    return speed < 0.15 ? 0 : speed;
  }

  private advance(p: Pilot, moved: number) {
    p.s += moved;
    if (!p.turning) {
      const next = p.route[0];
      if (!next || p.s < next.start) return;
      if (!p.granted) {
        p.s = next.start;
        return;
      }
      p.s -= next.start;
      p.turning = true;
    }
    const movement = p.route[0];
    if (p.s < movement.track.length) return;
    p.s += movement.end - movement.track.length;
    p.line = movement.to;
    p.turning = false;
    p.route.shift();
    p.granted = Math.max(0, p.granted - 1);
    this.planAhead(p, 3);
  }

  /** Writes the pose, easing sideways and in heading by distance so nothing slides on the spot. */
  private settle(p: Pilot, moved: number) {
    const { vehicle } = p;
    const steepest = vehicle.speed < 4.5 ? 0.7 : 0.24;
    const wanted = Math.max(-steepest, Math.min(steepest, (p.latTarget - p.lat) / LAT_EASE));
    p.slope += (wanted - p.slope) * Math.min(1, moved / 0.6);
    p.lat += p.slope * moved;
    const lean = Math.atan(p.slope);
    p.yaw += (lean - p.yaw) * Math.min(1, moved / 0.6);
    const track = currentTrack(p);
    track.at(p.s, pose);
    vehicle.x = pose.x + Math.cos(pose.heading) * p.lat;
    vehicle.z = pose.z - Math.sin(pose.heading) * p.lat;
    vehicle.heading = angleDelta(0, pose.heading + p.yaw);
    const wheelbase = VEHICLE_SPECS[vehicle.kind].length * 0.62;
    const bend = track.curvature(p.s) + (wanted - p.slope) * 0.25;
    const steer = Math.max(-0.6, Math.min(0.6, Math.atan(bend * wheelbase)));
    vehicle.steer += (steer - vehicle.steer) * Math.min(1, moved / 0.7);
  }

  private signal(p: Pilot) {
    const { vehicle, line } = p;
    const next = p.route[0];
    const toStop = line.stop - p.s - VEHICLE_SPECS[vehicle.kind].length / 2;
    const near = p.turning || p.granted > 0 || toStop < 14;
    vehicle.indicator = 0;
    if (p.merging || p.passing) {
      vehicle.indicator = p.latTarget < usualLat(p) - 0.2 || p.merging ? 1 : -1;
    } else if (isPullingOver(p)) {
      vehicle.indicator = -1;
    } else if (near && next && Math.abs(next.angle) > 0.4) {
      vehicle.indicator = next.angle > 0 && !next.uTurn ? -1 : 1;
    }
    if (isPullingOver(p)) vehicle.state = "pull-over";
    else if (p.turning) vehicle.state = "turn";
    else if (p.stuckFor > STUCK_TIMEOUT) vehicle.state = "recover";
    else if (p.obstacle === "crossing" && p.room < 4) vehicle.state = "yield";
    else if (!p.granted && toStop < 1.5 && vehicle.speed < 0.5) vehicle.state = "yield";
    else vehicle.state = near ? "approach-junction" : "cruise";
  }

  private watchTheClock(p: Pilot, dt: number) {
    const { vehicle } = p;
    if (p.summonedFor >= 0) p.summonedFor += dt;
    if (vehicle.speed > 0.6) {
      p.waited = 0;
      if (vehicle.speed > 1.2) p.stuckFor = 0;
      return;
    }
    p.waited += dt;
    p.stuckFor += dt;
    const shutOut = p.askedAt >= 0 && this.ctx.time - p.askedAt > DIVERT_AFTER;
    if (shutOut && !p.granted && vehicle.reservedBy === null && this.tick % 180 === vehicle.id) {
      this.divert(p);
    }
    const blocked = p.obstacle === "still" || p.obstacle === "parked" || p.obstacle === "person";
    if (p.stuckFor < (blocked ? BLOCKED_TIMEOUT : STUCK_TIMEOUT)) return;
    if (this.tick % 60 === vehicle.id) this.recover(p);
  }

  private recover(p: Pilot) {
    const { vehicle } = p;
    if (p.slot) return;
    if (vehicle.reservedBy === null && this.isUnseen(vehicle.x, vehicle.z)) {
      if (p.stuckFor < STUCK_TIMEOUT) return;
      this.free(p);
      this.recovered += 1;
      return;
    }
    if (p.turning || p.granted) return;
    if (this.turnRound(p)) {
      this.recovered += 1;
    }
  }

  /** Tries another way out when the first choice stays shut. */
  private divert(p: Pilot) {
    const avoid = p.route[0];
    p.route.length = 0;
    this.planAhead(p, 1, avoid);
    this.planAhead(p, 3);
  }

  /** Gives way for good: back the way it came, when there is space to turn. */
  private turnRound(p: Pilot) {
    const { opposite } = p.line;
    if (p.vehicle.kind === "bus" || p.lat < -1) return false;
    const mirrored = opposite.track.project(p.vehicle.x, p.vehicle.z).s + 2.5;
    if (mirrored < opposite.clear + 1 || mirrored > opposite.stop - 3) return false;
    const track = curveTrack(
      currentTrack(p).at(p.s, { ...pose }),
      opposite.track.at(mirrored, { ...pose })
    );
    if (!this.awareness.isCurveFree(p, track)) return false;
    const comingUp = this.pilots.some(
      (o) =>
        isDriving(o) && o.line === opposite && !o.turning && o.s < mirrored && o.s > mirrored - 30
    );
    if (comingUp) return false;
    const movement: Movement = {
      index: -1,
      node: null,
      from: p.line,
      to: opposite,
      start: p.s,
      end: mirrored,
      track,
      angle: -Math.PI,
      uTurn: true,
      comfortable: true,
    };
    p.route = [movement];
    p.turning = true;
    p.granted = 1;
    p.s = 0;
    p.passing = null;
    p.stuckFor = 0;
    if (p.goal) this.routeTo(p, p.slot);
    return true;
  }

  // --- routes ------------------------------------------------------------------------------

  /** Keeps at least `count` junction movements decided. */
  private readonly planAhead = (p: Pilot, count: number, avoid?: Movement) => {
    while (p.route.length < count) {
      const line = p.route.length ? p.route[p.route.length - 1].to : p.line;
      p.route.push(this.chooseExit(line, p.vehicle.kind, avoid));
    }
  };

  private chooseExit(line: LaneLine, kind: VehicleKind, avoid?: Movement) {
    const { world, random } = this.ctx;
    const weight = (m: Movement) => {
      if (m.uTurn || !m.comfortable || m === avoid) return 0;
      const deadEnd = world.roadsAt(m.to.lane.to).length === 1;
      const narrow = m.to.lane.road.cls === "lane";
      if (narrow && (deadEnd || kind === "bus")) return 0.001;
      const jammed = m.to.jammedUntil > this.ctx.time;
      if (jammed) return 0.01;
      return (Math.abs(m.angle) < 0.5 ? 1.5 : 1) * (deadEnd ? 0.2 : 1);
    };
    const total = line.exits.reduce((sum, m) => sum + weight(m), 0);
    if (total === 0) return line.exits.find((m) => !m.uTurn) ?? line.exits[0];
    let pick = random() * total;
    return line.exits.find((m) => (pick -= weight(m)) <= 0 && weight(m) > 0) ?? line.exits[0];
  }

  private routeTo(p: Pilot, slot: KerbSlot | null) {
    if (!slot) return;
    const { next } = this.network.routesTo(slot.line);
    let line = p.route.length ? p.route[p.route.length - 1].to : p.line;
    while (line !== slot.line || (p.route.length === 0 && p.s > slot.s - 8)) {
      const movement = next[line.index];
      if (!movement) return;
      p.route.push(movement);
      line = movement.to;
    }
  }

  // --- kerb slots --------------------------------------------------------------------------

  private canOffer(p: Pilot) {
    const { vehicle } = p;
    if (!isDriving(p) || !vehicle.occupied || vehicle.reservedBy !== null) return false;
    return !p.turning && !p.passing && !p.slot && !p.merging && p.granted === 0;
  }

  private slotAhead(p: Pilot): KerbSlot | null {
    const { vehicle, line } = p;
    const nearest = p.s + Math.max(8, (vehicle.speed * vehicle.speed) / (2 * 2.6) + 4);
    for (let s = nearest; s < nearest + 22; s += 1.5) {
      if (!this.isSlotFree(line, s, vehicle)) continue;
      const queued = this.pilots.some(
        (o) =>
          isDriving(o) &&
          o !== p &&
          o.line === line &&
          !o.turning &&
          o.s > p.s &&
          o.s < s + 6 &&
          o.vehicle.speed < 1
      );
      return queued ? null : { line, s };
    }
    return null;
  }

  /** Clear of junctions, crossings, sharp bends and other parked vehicles. */
  private isSlotFree(line: LaneLine, s: number, self: Vehicle | null, kind = self!.kind) {
    const half = VEHICLE_SPECS[kind].length / 2;
    if (s - half < line.clear + 1.5 || s + half > line.stop - 1.5) return false;
    if (Math.abs(line.track.curvature(s)) > 0.07) return false;
    this.kerbPose({ line, s }, kind);
    const { player, vehicles } = this.ctx;
    if (isOnFoot(player) && Math.hypot(player.x - probe.x, player.z - probe.z) < half + 0.3) {
      return false;
    }
    if (
      this.pilots.some(
        (o) =>
          o.vehicle !== self &&
          isDriving(o) &&
          o.slot?.line === line &&
          Math.abs(o.slot.s - s) < half + VEHICLE_SPECS[o.vehicle.kind].length / 2 + 2
      )
    ) {
      return false;
    }
    return !vehicles.some(
      (other) =>
        other !== self &&
        other.active &&
        other.control !== "traffic" &&
        Math.hypot(other.x - probe.x, other.z - probe.z) < 16 &&
        footprintOverlap(probe, other) > -1.4
    );
  }

  /** Kerb slot closest to a point, preferring that point's side of the road. */
  private slotNear(x: number, z: number, kind: VehicleKind, within: number, heading?: number) {
    let best: KerbSlot | null = null;
    let bestScore = Infinity;
    this.network.lines.forEach((line) => {
      const { s, distance } = line.track.project(x, z);
      if (distance > within) return;
      const facing = angleDelta(line.track.at(s, pose).heading, heading ?? pose.heading);
      if (Math.abs(facing) > Math.PI / 2) return;
      for (let shift = 0; shift < within; shift += 1.5) {
        for (const at of shift ? [s - shift, s + shift] : [s]) {
          if (at < 0 || at > line.track.length) continue;
          line.track.at(at, pose);
          const side =
            (x - pose.x) * Math.cos(pose.heading) - (z - pose.z) * Math.sin(pose.heading);
          const gap = Math.hypot(x - pose.x, z - pose.z);
          const score = gap + (side < -line.lane.road.width / 4 ? 6 : 0);
          if (gap > within || score >= bestScore || !this.isSlotFree(line, at, null, kind))
            continue;
          best = { line, s: at };
          bestScore = score;
        }
      }
    });
    return best as KerbSlot | null;
  }

  private kerbPose({ line, s }: KerbSlot, kind: VehicleKind) {
    line.track.at(s, pose);
    const lat = kerbLimit(line, kind);
    probe.kind = kind;
    probe.x = pose.x + Math.cos(pose.heading) * lat;
    probe.z = pose.z - Math.sin(pose.heading) * lat;
    probe.heading = angleDelta(0, pose.heading);
  }

  /** Finishes, or repairs, an approach to a kerb slot. True once parked. */
  private tryPark(p: Pilot) {
    const { vehicle } = p;
    const slot = p.slot!;
    if (this.tick % 30 === vehicle.id % 30 && !this.reviseSlot(p)) return false;
    if (p.slot!.line !== p.line || p.turning) return false;
    const left = slot.s - p.s;
    const kerbed = Math.abs(p.lat - kerbLimit(p.line, vehicle.kind)) < 0.35;
    const arrived = left < 0.5 && vehicle.speed < 0.3;
    // Someone is standing just ahead: close enough, and better than creeping up on them.
    const nearlyThere = kerbed && p.waited > 1.5 && left < 9;
    // The way on is blocked, but the caller is only a short walk off: stop here instead.
    const closeEnough =
      p.goal !== null &&
      p.waited > SUMMON_SETTLE &&
      p.s > p.line.clear &&
      Math.hypot(vehicle.x - p.goal.x, vehicle.z - p.goal.z) < 25;
    if (!arrived && !nearlyThere && !closeEnough) return false;
    vehicle.speed = 0;
    vehicle.steer = 0;
    vehicle.indicator = 0;
    vehicle.braking = false;
    vehicle.state = "parked";
    vehicle.control = "none";
    p.slot = null;
    p.goal = null;
    p.summonedFor = -1;
    p.holds.length = 0;
    p.waited = 0;
    p.visited = true;
    return true;
  }

  /** Keeps a summoned vehicle's promise when its slot is taken, missed, or out of reach. */
  private reviseSlot(p: Pilot) {
    const { vehicle, goal } = p;
    const slot = p.slot!;
    const missed = slot.line === p.line && !p.turning && p.route.length > 0 && slot.s < p.s - 1;
    const taken = !this.isSlotFree(slot.line, slot.s, vehicle);
    if (goal && p.summonedFor > SUMMON_RETRY && p.stuckFor > 4) {
      if (this.isUnseen(vehicle.x, vehicle.z)) {
        const { reservedBy, kind } = vehicle;
        const again = this.slotNear(goal.x, goal.z, kind, 90) ?? slot;
        const before = { ...goal };
        if (this.enterTowards(p, again, kind)) {
          p.goal = before;
          vehicle.reservedBy = reservedBy;
          return true;
        }
      }
    }
    if (!missed && !taken) return true;
    const passingBy = slot.line === p.line && !p.turning;
    const again =
      (goal && this.slotNear(goal.x, goal.z, vehicle.kind, 90)) ??
      (passingBy ? this.slotAhead(p) : null);
    if (!again) return true;
    p.slot = again;
    if (again.line === p.line && !p.turning && again.s > p.s + 8) return true;
    if (p.turning || p.granted) p.route.length = Math.max(p.granted, 1);
    else p.route.length = 0;
    this.routeTo(p, again);
    this.planAhead(p, 3);
    return true;
  }

  private forgetErrand(p: Pilot) {
    p.vehicle.reservedBy = null;
    p.slot = null;
    p.goal = null;
    p.summonedFor = -1;
  }

  // --- population --------------------------------------------------------------------------

  private fill() {
    for (let i = 0; i < this.ctx.density.vehicles * 25; i += 1) {
      if (this.pilots.filter(isDriving).length >= this.ctx.density.vehicles) return;
      this.spawn(FIRST_FILL, SPAWN_FAR);
    }
  }

  private populate(elapsed: number) {
    const { density, player } = this.ctx;
    let driving = 0;
    this.pilots.forEach((p) => {
      const { vehicle } = p;
      if (!vehicle.active || vehicle === player.vehicle) return;
      const distance = this.playerDistance(vehicle.x, vehicle.z);
      if (vehicle.control === "none") {
        if (distance < DESPAWN) p.visited = true;
        if (vehicle.reservedBy !== null) return;
        if (vehicle.occupied) {
          // A driver nobody is talking to any more goes on their way.
          p.waited += elapsed;
          if (p.waited > 4) this.resume(vehicle);
        } else if (p.visited && this.isUnseen(vehicle.x, vehicle.z)) {
          this.free(p);
        }
        return;
      }
      if (vehicle.control !== "traffic") return;
      driving += 1;
      const surplus = driving > density.vehicles && this.isUnseen(vehicle.x, vehicle.z);
      if (vehicle.reservedBy === null && (distance > DESPAWN || surplus)) {
        this.free(p);
        driving -= 1;
      }
    });
    for (let i = 0; i < 6 && driving < density.vehicles; i += 1) {
      if (this.spawn(HIDDEN, SPAWN_FAR)) driving += 1;
    }
  }

  private spawn(near: number, far: number) {
    const { world, random, player } = this.ctx;
    const angle = random() * Math.PI * 2;
    const distance = near + random() * (far - near);
    const x = player.x + Math.sin(angle) * distance;
    const z = player.z + Math.cos(angle) * distance;
    const along = random() < 0.5;
    const kind = this.pickKind();
    const hit = world.nearestRoad(x, z, 40);
    if (!hit || this.isQuiet(hit.road)) return false;
    const line = this.network.line(`${hit.road.id}:${along ? "f" : "b"}`)!;
    const { s } = line.track.project(hit.x, hit.z);
    if (!this.canAppear(line, s, kind, near)) return false;
    const p = this.freePilot(false);
    if (!p) return false;
    this.enter(p, line, s, kind);
    this.planAhead(p, 3);
    return true;
  }

  /** A lane that leads nowhere belongs to people on foot. */
  private isQuiet({ cls, from, to }: WorldRoad) {
    const { world } = this.ctx;
    return cls === "lane" && [from, to].some((node) => world.roadsAt(node).length === 1);
  }

  private pickKind() {
    let pick = this.ctx.random() * TOTAL_WEIGHT;
    return KINDS.find((kind) => (pick -= VEHICLE_SPECS[kind].spawnWeight) < 0) ?? "hatchback";
  }

  private canAppear(line: LaneLine, s: number, kind: VehicleKind, near: number) {
    const half = VEHICLE_SPECS[kind].length / 2;
    if (s - half < line.clear + 1 || s + half > line.stop - 6) return false;
    if (near === HIDDEN && line.jammedUntil > this.ctx.time) return false;
    line.track.at(s, pose);
    if (this.playerDistance(pose.x, pose.z) < near) return false;
    if (near === HIDDEN && !this.isUnseen(pose.x, pose.z)) return false;
    Object.assign(probe, pose, { kind });
    const { x, z } = probe;
    return !this.ctx.vehicles.some(
      (o) =>
        o.active &&
        Math.hypot(o.x - x, o.z - z) < half + VEHICLE_SPECS[o.kind].length / 2 + 9 + o.speed * 0.5
    );
  }

  private enter(p: Pilot, line: LaneLine, s: number, kind: VehicleKind) {
    const { vehicle } = p;
    this.reset(vehicle, kind);
    vehicle.control = "traffic";
    vehicle.occupied = true;
    vehicle.state = "cruise";
    vehicle.speed =
      Math.min(line.lane.speedLimit * VEHICLE_SPECS[kind].cruise, line.track.limitAt(s)) * 0.7;
    seat(p, line, s);
    p.pace = 0.9 + this.ctx.random() * 0.15;
    this.settle(p, 0);
  }

  /** Brings a vehicle in, out of sight, at the nearest point from which it can drive to `slot`. */
  private enterTowards(p: Pilot, slot: KerbSlot, kind: VehicleKind) {
    const { cost } = this.network.routesTo(slot.line);
    let best: { line: LaneLine; s: number } | null = null;
    // Prefer clear road; settle for less spacing rather than fail.
    let bestScore = Infinity;
    this.network.lines.forEach((line) => {
      if (cost[line.index] === Infinity) return;
      for (let s = line.stop - 9; s > line.clear + 3; s -= 6) {
        const onSlotLane = line === slot.line && s < slot.s - 15;
        const loop = line === slot.line && !onSlotLane;
        if (loop) continue;
        const drive = onSlotLane ? slot.s - s : line.track.length - s + cost[line.index] + slot.s;
        if (drive >= bestScore || !this.canAppear(line, s, kind, HIDDEN)) continue;
        bestScore = drive;
        best = { line, s };
      }
    });
    if (!best) return false;
    const { line, s } = best as { line: LaneLine; s: number };
    this.enter(p, line, s, kind);
    p.slot = slot;
    p.summonedFor = 0;
    this.routeTo(p, slot);
    this.planAhead(p, 3);
    return true;
  }

  private reset(vehicle: Vehicle, kind: VehicleKind) {
    vehicle.active = true;
    vehicle.kind = kind;
    vehicle.tint = this.ctx.random();
    vehicle.speed = 0;
    vehicle.steer = 0;
    vehicle.occupied = false;
    vehicle.consented = false;
    vehicle.reservedBy = null;
    vehicle.indicator = 0;
    vehicle.braking = false;
    vehicle.stalled = false;
  }

  /** Far enough from the player, or behind something, to appear or vanish unnoticed. */
  private isUnseen(x: number, z: number) {
    const { player, world } = this.ctx;
    const distance = this.playerDistance(x, z);
    return distance > FAR_VIEW || (distance > HIDDEN && world.hides(player.x, player.z, x, z));
  }

  /** A free pool slot. `insist` takes one back from distant ambient traffic when all are used. */
  private freePilot(insist: boolean) {
    const free = this.pilots.find((p) => !p.vehicle.active);
    if (free || !insist) return free ?? null;
    let farthest: Pilot | null = null;
    let distance = HIDDEN;
    this.pilots.forEach((p) => {
      const { vehicle } = p;
      if (vehicle.reservedBy !== null || vehicle.control === "player") return;
      if (vehicle === this.ctx.player.vehicle) return;
      const d = this.playerDistance(vehicle.x, vehicle.z);
      if (d > distance && this.isUnseen(vehicle.x, vehicle.z)) {
        distance = d;
        farthest = p;
      }
    });
    if (farthest) this.free(farthest);
    return farthest as Pilot | null;
  }

  private free(p: Pilot) {
    p.vehicle.active = false;
    p.vehicle.control = "none";
    p.vehicle.reservedBy = null;
    p.vehicle.occupied = false;
    p.holds.length = 0;
    p.route.length = 0;
    p.slot = null;
  }

  private overlapsVehicle(margin: number) {
    return this.ctx.vehicles.some(
      (other) =>
        other.active &&
        Math.hypot(other.x - probe.x, other.z - probe.z) < 16 &&
        footprintOverlap(probe, other) > -margin
    );
  }

  private playerDistance(x: number, z: number) {
    return Math.hypot(x - this.ctx.player.x, z - this.ctx.player.z);
  }
}
