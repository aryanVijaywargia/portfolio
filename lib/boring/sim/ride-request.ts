import { hashSeed } from "lib/boring/simulation/fixed-step";
import { angleDelta } from "lib/boring/world/geometry";

import { PLACES, RIDE_LINES, RIDE_NAMES, type RideLine } from "./ride-request/lines";
import type {
  Pedestrian,
  PedestrianApi,
  RidePhase,
  RideRequestApi,
  SimContext,
  SimInput,
  TrafficApi,
  Vehicle,
  VehicleKind,
} from "./types";
import { VEHICLE_SPECS } from "./vehicle-specs";

const CLAIM = "ride-request";
/** Share of drivers who say yes. Buses keep to their route. */
const WILLING = 0.72;
/** After this many friendly declines in a row, the next driver is one with time to spare. */
const MAX_DECLINES = 2;
const WALK_AWAY = 32;
const SEARCH_REACH = 40;
const GOODWILL = 5;

const SECONDS = {
  greeting: 0.5,
  declined: 2.5,
  pullOver: 16,
  /** A summoned driver may start out of sight. */
  summoned: 110,
  /** Longest wait for a clear bit of kerb to step onto. */
  stepOut: 2.5,
  greetBack: 1.6,
  keys: 1.4,
  thanks: 1.1,
  getIn: 5,
  ready: 90,
};

type Exit = { x: number; z: number; heading: number };

/** The driver getting back in after a request was called off. */
type Return = { vehicle: Vehicle; driver: Pedestrian; door: Exit; time: number };

/**
 * The Namaste Ride Request: greet, ask, and wait for a clear yes. A vehicle only becomes free to
 * board after its own driver has stopped, stepped out and handed over the keys.
 */
export class RideRequest implements RideRequestApi {
  private current: RidePhase = "idle";
  private ride: Vehicle | null = null;
  private driver: Pedestrian | null = null;
  private door: Exit | null = null;
  private returning: Return | null = null;
  private promise: { kind: VehicleKind; by: string } | null = null;
  private keepingPromise = false;
  private summoned = false;
  /** Seconds in the current phase. */
  private time = 0;
  /** Steps out, then greets: when the greeting began. */
  private greetedAt = -1;
  /** The driver waves, then rejoins the crowd. */
  private thanked = false;
  private reach = WALK_AWAY;
  private origin = { x: 0, z: 0 };
  private declines = 0;
  private lastDeclined = -1;
  private readonly seed: number;

  constructor(
    private readonly ctx: SimContext,
    private readonly traffic: TrafficApi,
    private readonly pedestrians: PedestrianApi
  ) {
    this.seed = Math.floor(ctx.random() * 1e9);
  }

  get phase() {
    return this.current;
  }

  get vehicle() {
    return this.ride;
  }

  guarantee(kind: VehicleKind, by: string) {
    this.promise = { kind, by };
  }

  /** Ends everything at once and leaves no claim behind. */
  cancel() {
    this.promise = null;
    this.finishReturn();
    this.abandon();
    this.finishReturn();
  }

  step(dt: number, input: SimInput) {
    this.time += dt;
    this.stepReturn(dt);
    this.checkStillValid();
    if (input.namaste) this.onNamaste();
    switch (this.current) {
      case "greeting":
        if (this.time >= SECONDS.greeting) this.ask();
        return;
      case "declined":
        if (this.time >= SECONDS.declined) this.enter("idle");
        return;
      case "pulling-over":
        return this.watchPullOver();
      case "driver-exiting":
        return this.stepOut(dt);
      case "keys":
        if (this.time >= SECONDS.keys) this.handOver();
        return;
      case "ready":
        return this.waitForPlayer();
    }
  }

  // --- Asking -----------------------------------------------------------------------------------

  private onNamaste() {
    const { player } = this.ctx;
    if (player.mode === "driving") {
      // A greeting from the driving seat: a thank you, or a sorry after coming too close.
      this.gesture();
      return;
    }
    if (player.mode !== "on-foot" && player.mode !== "requesting-ride") return;
    if (player.gesture === "namaste" && player.gestureTime < 0.6) return;
    this.gesture();
    if (this.current === "ready") {
      this.say("readyAgain");
      return;
    }
    if (this.current !== "idle" && this.current !== "declined") {
      if (this.current !== "greeting") this.say("patience");
      return;
    }
    this.finishReturn();
    this.origin.x = player.x;
    this.origin.z = player.z;
    const candidate = this.findCandidate();
    if (!candidate && !this.promise) {
      this.say("nobody");
      return;
    }
    if (candidate) player.heading = Math.atan2(candidate.x - player.x, candidate.z - player.z);
    this.setMode("requesting-ride");
    this.ride = candidate;
    this.enter("greeting");
  }

  private gesture() {
    this.ctx.player.gesture = "namaste";
    this.ctx.player.gestureTime = 0;
    this.ctx.emit({ type: "namaste" });
  }

  /** The driver in front, or someone else who may agree when that driver has just declined. */
  private findCandidate() {
    const { x, z, heading } = this.ctx.player;
    const found = this.traffic.findRide(x, z, heading);
    if (!found || this.driverKey(found) !== this.lastDeclined) return found;
    return this.anotherDriver(found, 20) ?? found;
  }

  private ask() {
    const vehicle = this.ride;
    if (this.promise) return this.keepPromise(vehicle);
    if (!vehicle || !this.isAvailable(vehicle)) return this.fail("nobody");
    if (!this.isWilling(vehicle)) return this.decline(vehicle);
    if (!this.traffic.pullOver(vehicle, CLAIM)) return this.fail("noSpace");
    this.accepted(vehicle, false);
  }

  /** A mission needs this one: use the driver in front if they fit, or bring someone who does. */
  private keepPromise(nearby: Vehicle | null) {
    const { kind, by } = this.promise!;
    this.keepingPromise = true;
    if (nearby?.kind === kind && this.isAvailable(nearby) && this.traffic.pullOver(nearby, by)) {
      return this.accepted(nearby, false);
    }
    const coming = this.traffic.summon(this.origin.x, this.origin.z, kind, by);
    if (coming) return this.accepted(coming, true);
    if (nearby && this.isAvailable(nearby) && this.traffic.pullOver(nearby, by)) {
      return this.accepted(nearby, false);
    }
    this.fail("noSpace");
  }

  private accepted(vehicle: Vehicle, summoned: boolean) {
    this.ride = vehicle;
    this.summoned = summoned;
    this.declines = 0;
    this.lastDeclined = -1;
    this.reach = summoned ? 90 : 55;
    this.say(summoned ? "onTheWay" : "accept");
    this.enter("pulling-over");
  }

  private decline(vehicle: Vehicle) {
    this.declines += 1;
    this.lastDeclined = this.driverKey(vehicle);
    const other = this.anotherDriver(vehicle, SEARCH_REACH);
    const reply = this.line(vehicle.kind === "bus" ? "busDecline" : "decline", vehicle);
    this.ctx.emit({
      type: "caption",
      text: `${reply} ${this.line(other ? "another" : "walkOn", other)}`,
    });
    this.setMode("on-foot");
    this.enter("declined");
    this.ride = null;
  }

  private fail(line: RideLine) {
    this.say(line);
    this.reset();
  }

  /** Same driver, same answer: it depends on who they are, never on how the player has behaved. */
  private isWilling(vehicle: Vehicle) {
    if (vehicle.kind === "bus") return false;
    if (this.declines >= MAX_DECLINES && this.driverKey(vehicle) !== this.lastDeclined) return true;
    return this.driverKey(vehicle) / 0xffffffff < WILLING;
  }

  /** Pool slots are reused, so the tint drawn at each spawn is part of a driver's identity. */
  private driverKey({ id, tint, kind }: Vehicle) {
    return hashSeed(`${this.seed}:${id}:${kind}:${tint}`) >>> 0;
  }

  private isAvailable(vehicle: Vehicle) {
    return (
      vehicle.active &&
      vehicle.occupied &&
      vehicle.control === "traffic" &&
      vehicle.reservedBy === null
    );
  }

  private anotherDriver(not: Vehicle, reach: number) {
    let best: Vehicle | null = null;
    let bestGap = reach;
    this.ctx.vehicles.forEach((vehicle) => {
      if (vehicle === not || !this.isAvailable(vehicle) || !this.isWilling(vehicle)) return;
      const gap = this.playerGap(vehicle);
      if (gap >= bestGap) return;
      best = vehicle;
      bestGap = gap;
    });
    return best as Vehicle | null;
  }

  // --- Handing over -----------------------------------------------------------------------------

  private watchPullOver() {
    const vehicle = this.ride!;
    if (vehicle.state !== "parked" || Math.abs(vehicle.speed) > 0.1) {
      const limit = this.summoned ? SECONDS.summoned : SECONDS.pullOver;
      if (this.time > limit) this.giveUp();
      return;
    }
    // A summoned driver may have found a kerb further off than the usual walking distance.
    this.reach = Math.max(WALK_AWAY, this.playerGap(vehicle) + 10);
    this.enter("driver-exiting");
  }

  /** The driver stands on the kerb side, turns to the player and returns the greeting. */
  private stepOut(dt: number) {
    const { player } = this.ctx;
    if (!this.driver) {
      this.door ??= this.findDoor(this.ride!);
      if (this.door) {
        const { x, z, heading } = this.door;
        this.driver = this.pedestrians.spawnScripted(x, z, heading);
        if (this.driver) this.driver.state = "driver-exit";
      }
      if (!this.driver && this.time > SECONDS.stepOut) this.giveUp();
      return;
    }
    const { driver } = this;
    driver.heading = this.turned(driver.heading, player.x - driver.x, player.z - driver.z, dt);
    if (this.greetedAt < 0) {
      if (this.time < 0.6) return;
      this.greetedAt = this.time;
      driver.gesture = "namaste";
      driver.gestureTime = 0;
    } else if (this.time - this.greetedAt > SECONDS.greetBack) {
      driver.gesture = "keys";
      driver.gestureTime = 0;
      this.say("keys");
      this.enter("keys");
    }
  }

  private handOver() {
    const vehicle = this.ride!;
    vehicle.control = "none";
    vehicle.state = "parked";
    vehicle.speed = 0;
    vehicle.indicator = 0;
    vehicle.occupied = false;
    vehicle.consented = true;
    if (this.keepingPromise) this.promise = null;
    this.say("ready");
    this.setMode("on-foot");
    this.enter("ready");
    this.ctx.emit({ type: "goodwill", amount: GOODWILL, reason: "Borrowed a ride with thanks" });
  }

  private waitForPlayer() {
    const vehicle = this.ride!;
    this.sayGoodbye();
    if (this.ctx.player.vehicle === vehicle) {
      vehicle.reservedBy = null;
      this.reset();
    } else if (this.time > SECONDS.ready && this.playerGap(vehicle) > 12) {
      this.say("goodbye");
      this.abandon();
    }
  }

  private sayGoodbye() {
    const { driver } = this;
    if (!driver) return;
    if (!this.thanked) {
      this.thanked = true;
      driver.gesture = "wave";
      driver.gestureTime = 0;
    }
    if (this.time < SECONDS.thanks) return;
    this.pedestrians.releaseScripted(driver);
    this.driver = null;
  }

  /** A clear spot on the pavement beside the vehicle, by the front door if possible. */
  private findDoor({ x, z, heading, kind }: Vehicle): Exit | null {
    const { world } = this.ctx;
    const { width, length } = VEHICLE_SPECS[kind];
    const sin = Math.sin(heading);
    const cos = Math.cos(heading);
    for (const along of [0.15, 0, -0.25, 0.4, -0.5]) {
      for (let side = width / 2 + 0.55; side < width / 2 + 2.6; side += 0.3) {
        const px = x + cos * side + sin * along * length;
        const pz = z - sin * side + cos * along * length;
        if (world.onRoad(px, pz, 0.15) || !world.isClear(px, pz, 0.3)) continue;
        return { x: px, z: pz, heading: heading + Math.PI / 2 };
      }
    }
    return null;
  }

  // --- Ending -----------------------------------------------------------------------------------

  /** Notices anything that ends a request early: leaving, boarding, despawning, losing the claim. */
  private checkStillValid() {
    const { player } = this.ctx;
    if (this.current === "idle" || this.current === "declined") {
      // A pause can restore the asking mode after its request has already ended.
      this.setMode("on-foot");
      return;
    }
    const vehicle = this.ride;
    if (player.vehicle && player.vehicle !== vehicle) return this.abandon();
    if (this.current === "greeting") return;
    const claimed = this.keepingPromise
      ? vehicle!.reservedBy !== null
      : vehicle!.reservedBy === CLAIM;
    if (!vehicle!.active || !claimed) {
      this.say("blocked");
      this.dropDriver();
      this.reset();
      return;
    }
    if (this.current === "ready" && player.vehicle === vehicle) return;
    const away =
      this.current === "pulling-over"
        ? Math.hypot(player.x - this.origin.x, player.z - this.origin.z) > WALK_AWAY ||
          (!this.summoned && this.playerGap(vehicle!) > this.reach)
        : this.playerGap(vehicle!) > this.reach;
    if (!away) return;
    this.say("goodbye");
    this.abandon();
  }

  private giveUp() {
    this.say("blocked");
    this.abandon();
  }

  /** Lets the vehicle go. If its driver is standing outside, they get back in first. */
  private abandon() {
    const { ride: vehicle, driver, door } = this;
    if (vehicle && this.current !== "greeting") {
      if (driver && door) {
        this.finishReturn();
        this.returning = { vehicle, driver, door, time: 0 };
        vehicle.occupied = true;
        vehicle.consented = false;
        this.driver = null;
      } else if (this.current === "ready") {
        this.traffic.resume(vehicle);
        vehicle.reservedBy = null;
      } else {
        this.traffic.release(vehicle);
      }
    }
    this.reset();
  }

  private stepReturn(dt: number) {
    if (!this.returning) return;
    const { driver, vehicle, door } = this.returning;
    this.returning.time += dt;
    const back = this.pedestrians.walkTo(driver, door.x, door.z, dt);
    if (back || !vehicle.active || this.returning.time > SECONDS.getIn) this.finishReturn();
  }

  private finishReturn() {
    if (!this.returning) return;
    const { driver, vehicle } = this.returning;
    this.returning = null;
    this.pedestrians.despawn(driver);
    if (!vehicle.active) return;
    this.traffic.resume(vehicle);
    vehicle.reservedBy = null;
  }

  private dropDriver() {
    if (this.driver) this.pedestrians.releaseScripted(this.driver);
    this.driver = null;
  }

  /** Back to idle with nothing held. */
  private reset() {
    this.dropDriver();
    this.setMode("on-foot");
    const wasActive = this.current !== "idle";
    this.ride = null;
    if (wasActive) this.enter("idle");
  }

  private enter(phase: RidePhase) {
    this.current = phase;
    this.time = 0;
    if (phase === "greeting" || phase === "idle") {
      this.door = null;
      this.greetedAt = -1;
      this.thanked = false;
      this.keepingPromise = false;
      this.summoned = false;
    }
    this.ctx.emit({ type: "ride", phase, vehicle: this.ride?.id ?? null });
  }

  // --- Helpers ----------------------------------------------------------------------------------

  /** Only ever moves between walking and asking. Boarding and recovery belong to the player. */
  private setMode(mode: "on-foot" | "requesting-ride") {
    const { player } = this.ctx;
    const from = mode === "on-foot" ? "requesting-ride" : "on-foot";
    if (player.mode !== from) return;
    player.mode = mode;
    this.ctx.emit({ type: "mode", mode });
  }

  private playerGap({ x, z }: { x: number; z: number }) {
    return Math.hypot(this.ctx.player.x - x, this.ctx.player.z - z);
  }

  private turned(heading: number, dx: number, dz: number, dt: number) {
    const turn = angleDelta(heading, Math.atan2(dx, dz));
    return heading + Math.max(-7 * dt, Math.min(7 * dt, turn));
  }

  private say(line: RideLine) {
    this.ctx.emit({ type: "caption", text: this.line(line, this.ride) });
  }

  private line(line: RideLine, vehicle: Vehicle | null) {
    const options = RIDE_LINES[line];
    const text = options[Math.floor(this.ctx.random() * options.length)];
    if (!vehicle) return text;
    return text
      .replace("{ride}", RIDE_NAMES[vehicle.kind])
      .replace("{where}", this.placeOf(vehicle));
  }

  private placeOf(vehicle: Vehicle) {
    const { x, z, heading } = this.ctx.player;
    const turn = angleDelta(heading, Math.atan2(vehicle.x - x, vehicle.z - z));
    if (Math.abs(turn) < Math.PI / 4) return PLACES.ahead;
    if (Math.abs(turn) > (Math.PI * 3) / 4) return PLACES.behind;
    return turn > 0 ? PLACES.left : PLACES.right;
  }
}
