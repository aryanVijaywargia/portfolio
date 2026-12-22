import assert from "node:assert/strict";
import test from "node:test";

import { ADULT_LOOKS, PedestrianSystem } from "./pedestrians";
import { createTestContext, createVehicle, loadWorld } from "./pedestrians/test-kit";
import { RideRequest } from "./ride-request";
import type { RidePhase, SimContext, SimInput, TrafficApi, Vehicle, VehicleKind } from "./types";

const DT = 1 / 60;
const world = loadWorld();
const lane = world.lanes.find(({ road, path }) => road.cls === "primary" && path.length > 150)!;
const QUIET: SimInput = {
  moveX: 0,
  moveY: 0,
  run: false,
  handbrake: false,
  interact: false,
  namaste: false,
  recover: false,
  cameraYaw: 0,
};

/** Follows the TrafficApi contract on one straight lane. */
class FakeTraffic implements TrafficApi {
  stuck = false;
  canStop = true;
  resumed = 0;
  private readonly targets = new Map<Vehicle, number>();

  constructor(private readonly ctx: SimContext) {}

  add(s: number, kind: VehicleKind = "hatchback", tint = this.ctx.random()) {
    const vehicle = createVehicle(this.ctx.vehicles.length, { kind, tint, speed: 4 });
    this.place(vehicle, s, 0);
    this.ctx.vehicles.push(vehicle);
    return vehicle;
  }

  place(vehicle: Vehicle, s: number, side: number) {
    const { x, z, heading } = lane.path.at(s);
    vehicle.x = x + Math.cos(heading) * side;
    vehicle.z = z - Math.sin(heading) * side;
    vehicle.heading = heading;
  }

  step(dt: number) {
    this.targets.forEach((left, vehicle) => {
      if (this.stuck) return;
      this.targets.set(vehicle, left - dt);
      if (left > 0) return;
      const { s } = lane.path.project(vehicle.x, vehicle.z);
      this.place(vehicle, s + 8, lane.road.width / 4 - 1.1);
      Object.assign(vehicle, { speed: 0, state: "parked", control: "none" });
      this.targets.delete(vehicle);
    });
  }

  findRide(x: number, z: number) {
    const near = (v: Vehicle) => Math.hypot(v.x - x, v.z - z);
    const free = this.ctx.vehicles.filter(
      (v) => v.active && v.occupied && v.control === "traffic" && !v.reservedBy && near(v) < 18
    );
    return free.sort((a, b) => near(a) - near(b))[0] ?? null;
  }

  pullOver(vehicle: Vehicle, reservedBy: string) {
    if (!this.canStop || vehicle.reservedBy) return false;
    vehicle.reservedBy = reservedBy;
    vehicle.state = "pull-over";
    this.targets.set(vehicle, 2);
    return true;
  }

  release(vehicle: Vehicle) {
    vehicle.reservedBy = null;
    this.targets.delete(vehicle);
    if (vehicle.occupied) this.resume(vehicle);
  }

  summon(_x: number, _z: number, kind: VehicleKind, reservedBy: string) {
    const vehicle = this.add(60, kind);
    this.pullOver(vehicle, reservedBy);
    return vehicle;
  }

  park() {
    return null;
  }

  resume(vehicle: Vehicle) {
    this.resumed += 1;
    Object.assign(vehicle, {
      control: "traffic",
      state: "cruise",
      occupied: true,
      consented: false,
      reservedBy: null,
      speed: 4,
    });
  }

  dispose() {}

  debug() {
    return { active: 0, pooled: 0, recovered: 0, vehicles: [] };
  }
}

const setUp = (seed = "ride") => {
  const { ctx, events } = createTestContext(world, seed, 12);
  const start = lane.path.at(50);
  const side = lane.road.width / 4 + 1.5;
  ctx.player.x = start.x + Math.cos(start.heading) * side;
  ctx.player.z = start.z - Math.sin(start.heading) * side;
  const traffic = new FakeTraffic(ctx);
  const people = new PedestrianSystem(ctx);
  const ride = new RideRequest(ctx, traffic, people);
  const step = (input: Partial<SimInput> = {}) => {
    ctx.time += DT;
    ctx.player.gestureTime += DT;
    if (ctx.player.gestureTime > 1.6) ctx.player.gesture = "none";
    ride.step(DT, { ...QUIET, ...input });
    traffic.step(DT);
    people.step(DT);
    // The rule that matters most: no yes, no boarding.
    ctx.vehicles.forEach((vehicle) => {
      const boardable = vehicle.control === "none" && !vehicle.occupied && vehicle.consented;
      if (boardable && vehicle === ride.vehicle) assert.equal(ride.phase, "ready");
      if (vehicle.occupied) assert.equal(vehicle.consented, false);
    });
  };
  const until = (phase: RidePhase, seconds = 20) => {
    for (let i = 0; i < seconds * 60 && ride.phase !== phase; i += 1) step();
    assert.equal(ride.phase, phase);
  };
  const run = (seconds: number) => {
    for (let i = 0; i < seconds * 60; i += 1) step();
  };
  const phases = () => events.flatMap((e) => (e.type === "ride" ? [e.phase] : []));
  const captions = () => events.flatMap((e) => (e.type === "caption" ? [e.text] : []));
  const scripted = () =>
    ctx.pedestrians.filter((p) => p.active && (p.state === "driver-exit" || p.gesture === "keys"));
  const assertReleased = () => {
    assert.ok(
      ctx.vehicles.every((vehicle) => vehicle.reservedBy === null),
      "claim left behind"
    );
    assert.equal(ctx.player.mode, ctx.player.vehicle ? "driving" : "on-foot");
    assert.equal(scripted().length, 0);
    assert.equal(ride.vehicle, null);
  };
  /** A vehicle in front whose driver has this answer. Seeds are searched, not forced. */
  const driverWho = (answer: "accept" | "decline") => {
    const probe = traffic.add(45);
    for (let i = 0; i < 100; i += 1) {
      probe.tint = i / 100;
      if (
        (ride as unknown as { isWilling(v: Vehicle): boolean }).isWilling(probe) ===
        (answer === "accept")
      ) {
        return probe;
      }
    }
    throw new Error("No such driver");
  };
  return {
    ctx,
    events,
    traffic,
    people,
    ride,
    step,
    until,
    run,
    phases,
    captions,
    assertReleased,
    driverWho,
  };
};

test("greet, accept, pull over, step out, keys, board: twenty times over", () => {
  const game = setUp();
  const { ctx, events, ride } = game;
  for (let round = 0; round < 20; round += 1) {
    events.length = 0;
    const car = game.driverWho("accept");
    game.step({ namaste: true });
    assert.equal(ctx.player.mode, "requesting-ride");
    assert.equal(ctx.player.gesture, "namaste");
    game.until("driver-exiting");
    assert.equal(car.reservedBy, "ride-request");
    assert.ok(car.occupied && !car.consented);
    game.until("keys");
    const driver = ctx.pedestrians.find((p) => p.gesture === "keys")!;
    assert.ok(driver && !world.onRoad(driver.x, driver.z));
    assert.ok(driver.look < ADULT_LOOKS);
    // The kerb side, which is the left.
    const left =
      (driver.x - car.x) * Math.cos(car.heading) - (driver.z - car.z) * Math.sin(car.heading);
    assert.ok(left > 0.8);
    game.until("ready");
    assert.ok(!car.occupied && car.consented && car.control === "none");
    assert.equal(ctx.player.mode, "on-foot");
    game.run(2);
    assert.notEqual(driver.state, "driver-exit");
    ctx.player.vehicle = car;
    ctx.player.mode = "driving";
    Object.assign(car, { control: "player", occupied: true, consented: false });
    game.step();
    assert.equal(ride.phase, "idle");
    game.assertReleased();
    assert.deepEqual(game.phases(), [
      "greeting",
      "pulling-over",
      "driver-exiting",
      "keys",
      "ready",
      "idle",
    ]);
    assert.equal(events.filter((e) => e.type === "goodwill").length, 1);
    assert.equal(events.filter((e) => e.type === "namaste").length, 1);
    ctx.player.vehicle = null;
    ctx.player.mode = "on-foot";
    ctx.player.gesture = "none";
    car.active = false;
  }
});

test("a decline is friendly, costs nothing and points to someone who can help", () => {
  const game = setUp();
  const refusing = game.driverWho("decline");
  const helper = game.driverWho("accept");
  helper.kind = "auto";
  while (!(game.ride as unknown as { isWilling(v: Vehicle): boolean }).isWilling(helper)) {
    helper.tint += 0.001;
  }
  game.traffic.place(helper, 75, 0);
  game.step({ namaste: true });
  game.until("declined");
  assert.equal(refusing.reservedBy, null);
  assert.match(game.captions()[0], /auto/);
  assert.ok(!game.events.some((e) => e.type === "goodwill"));
  assert.equal(game.ctx.player.mode, "on-foot");
  game.until("idle");
  game.assertReleased();
});

test("no more than two declines in a row, and buses keep to their route", () => {
  const game = setUp();
  for (let round = 0; round < 2; round += 1) {
    const car = game.driverWho("decline");
    game.step({ namaste: true });
    game.until("declined");
    car.active = false;
    game.run(3);
  }
  const bus = game.traffic.add(45, "bus");
  game.step({ namaste: true });
  game.until("declined");
  bus.active = false;
  game.run(3);
  game.traffic.add(45, "scooter");
  game.step({ namaste: true });
  game.until("ready");
});

test("nobody nearby gives advice and changes nothing", () => {
  const game = setUp();
  game.step({ namaste: true });
  assert.equal(game.ride.phase, "idle");
  assert.equal(game.captions().length, 1);
  assert.equal(game.ctx.player.gesture, "namaste");
  game.assertReleased();
});

test("repeated presses never start a second request", () => {
  const game = setUp();
  game.driverWho("accept");
  game.traffic.add(48);
  for (let i = 0; i < 400; i += 1) game.step({ namaste: i % 3 === 0 });
  assert.equal(game.ctx.vehicles.filter((v) => v.reservedBy !== null).length, 1);
  game.until("ready");
  assert.equal(game.phases().filter((phase) => phase === "greeting").length, 1);
});

test("walking away cancels in every phase and the driver drives on", () => {
  (["greeting", "pulling-over", "driver-exiting", "keys", "ready"] as const).forEach((phase) => {
    const game = setUp(`leave-${phase}`);
    const car = game.driverWho("accept");
    game.step({ namaste: true });
    game.until(phase);
    game.ctx.player.x += Math.cos(lane.path.at(50).heading) * 60;
    game.ctx.player.z -= Math.sin(lane.path.at(50).heading) * 60;
    game.run(8);
    assert.equal(game.ride.phase, "idle", phase);
    assert.equal(car.control, "traffic", phase);
    assert.ok(car.occupied && !car.consented, phase);
    game.assertReleased();
  });
});

test("cancel() lets go at once in every phase", () => {
  (["greeting", "pulling-over", "driver-exiting", "keys", "ready"] as const).forEach((phase) => {
    const game = setUp(`cancel-${phase}`);
    const car = game.driverWho("accept");
    game.step({ namaste: true });
    game.until(phase);
    game.ride.cancel();
    assert.equal(game.ride.phase, "idle");
    assert.ok(car.occupied && !car.consented && car.control === "traffic", phase);
    game.assertReleased();
    game.run(1);
    game.assertReleased();
  });
});

test("a blocked route, or nowhere to stop, ends kindly", () => {
  const stuck = setUp();
  stuck.driverWho("accept");
  stuck.traffic.stuck = true;
  stuck.step({ namaste: true });
  stuck.until("pulling-over");
  stuck.until("idle", 20);
  stuck.assertReleased();
  assert.match(stuck.captions().pop()!, /couldn't stop/);

  const full = setUp();
  full.driverWho("accept");
  full.traffic.canStop = false;
  full.step({ namaste: true });
  full.until("idle");
  full.assertReleased();
});

test("a vehicle that disappears, or loses its claim, releases everything", () => {
  (["pulling-over", "driver-exiting", "keys", "ready"] as const).forEach((phase) => {
    (["despawn", "claim"] as const).forEach((loss) => {
      const game = setUp(`${loss}-${phase}`);
      const car = game.driverWho("accept");
      game.step({ namaste: true });
      game.until(phase);
      if (phase === "driver-exiting") game.run(0.3);
      if (loss === "despawn") car.active = false;
      car.reservedBy = null;
      game.step();
      assert.equal(game.ride.phase, "idle");
      game.assertReleased();
    });
  });
});

test("boarding something else calls the request off", () => {
  const game = setUp();
  const car = game.driverWho("accept");
  game.step({ namaste: true });
  game.until("keys");
  const own = game.traffic.add(20, "scooter");
  Object.assign(own, { control: "player", state: "parked" });
  Object.assign(game.ctx.player, { vehicle: own, mode: "driving" });
  game.run(6);
  assert.equal(car.control, "traffic");
  assert.equal(game.ride.phase, "idle");
  game.assertReleased();
});

test("pausing changes nothing, and a restored asking mode is cleaned up", () => {
  const game = setUp();
  game.driverWho("accept");
  game.step({ namaste: true });
  game.until("pulling-over");
  // No steps while paused, however long that takes.
  game.ctx.time += 600;
  game.until("ready");
  game.ctx.player.mode = "requesting-ride";
  game.ride.cancel();
  game.ctx.player.mode = "requesting-ride";
  game.step();
  assert.equal(game.ctx.player.mode, "on-foot");
});

test("a mission can guarantee a ride, even on an empty road", () => {
  const game = setUp();
  game.ride.guarantee("scooter", "mission-one");
  game.step({ namaste: true });
  game.until("pulling-over");
  assert.equal(game.ride.vehicle!.reservedBy, "mission-one");
  game.until("ready", 40);
  assert.equal(game.ride.vehicle!.kind, "scooter");

  // The driver in front would have declined, and still fits the promise.
  const near = setUp();
  const car = near.driverWho("decline");
  near.ride.guarantee("hatchback", "mission-two");
  near.step({ namaste: true });
  near.until("ready");
  assert.equal(near.ride.vehicle, car);
});

test("a greeting from the driving seat is only a greeting", () => {
  const game = setUp();
  const own = game.traffic.add(20, "scooter");
  Object.assign(own, { control: "player" });
  game.driverWho("accept");
  Object.assign(game.ctx.player, { vehicle: own, mode: "driving" });
  game.step({ namaste: true });
  assert.equal(game.ride.phase, "idle");
  assert.equal(game.ctx.player.gesture, "namaste");
});
