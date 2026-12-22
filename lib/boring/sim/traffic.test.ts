import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import { Polyline } from "lib/boring/world/geometry";
import { World } from "lib/boring/world/world";

import { createVehiclePool, STUCK_TIMEOUT, TrafficSystem, VEHICLE_POOL_SIZE } from "./traffic";
import { distanceToVehicle, footprintOverlap } from "./traffic/shape";
import type { PedestrianApi, Player, SimContext, Vehicle } from "./types";
import { VEHICLE_SPECS } from "./vehicle-specs";

const world = new World(JSON.parse(readFileSync("public/game/maps/bhopal-v2.json", "utf8")));
const DT = 1 / 60;
const NEW_MARKET = world.landmark("new-market").p;

const createPlayer = (x: number, z: number): Player => ({
  mode: "on-foot",
  x,
  z,
  heading: 0,
  speed: 0,
  vehicle: null,
  gesture: "none",
  gestureTime: 0,
  stride: 0,
  safe: { x, z, heading: 0 },
});

type Options = { seed?: string; vehicles?: number; busy?: (id: string, time: number) => boolean };

const setup = (x: number, z: number, { seed = "traffic", vehicles = 0, busy }: Options = {}) => {
  const ctx: SimContext = {
    world,
    random: createSeededRandom(seed),
    time: 0,
    vehicles: createVehiclePool(),
    pedestrians: [],
    player: createPlayer(x, z),
    density: { vehicles, pedestrians: 0 },
    emit: () => undefined,
  };
  const people = { crossingBusy: (id: string) => busy?.(id, ctx.time) ?? false } as PedestrianApi;
  const traffic = new TrafficSystem(ctx, () => people);
  const step = () => {
    ctx.time += DT;
    traffic.step(DT);
  };
  const runUntil = (done: () => boolean, seconds: number) => {
    for (let i = 0; i < seconds * 60; i += 1) {
      if (done()) return i * DT;
      step();
    }
    return done() ? seconds : Infinity;
  };
  return { ctx, traffic, step, runUntil };
};

/** Out of everyone's way: neither on foot nor in a vehicle that traffic can see. */
const makeGhost = (player: Player) => {
  player.mode = "driving";
  player.vehicle = { id: -1 } as Vehicle;
};

/** A summoned vehicle that has just been sent on its way, driving along a chosen spot. */
const driverNear = (sim: ReturnType<typeof setup>, x: number, z: number, kind: Vehicle["kind"]) => {
  const vehicle = sim.traffic.summon(x, z, kind, "test")!;
  assert.ok(vehicle, "a vehicle was sent");
  const near = () => Math.hypot(vehicle.x - x, vehicle.z - z) < 60 && vehicle.state === "cruise";
  assert.ok(sim.runUntil(near, 60) < 60, "it came near");
  sim.traffic.release(vehicle);
  return vehicle;
};

const crossingRhythm = (id: string, time: number) => {
  let hash = 0;
  for (const letter of id) hash = (hash * 31 + letter.charCodeAt(0)) | 0;
  return (time + (Math.abs(hash) % 40)) % 40 < 7;
};

test("the same seed drives the same lanes and turns", () => {
  const run = (seed: string) => {
    const { traffic, step, ctx } = setup(...NEW_MARKET, { seed, vehicles: 34 });
    const log: string[] = [];
    for (let i = 0; i < 60 * 60; i += 1) {
      step();
      if (i % 60) continue;
      ctx.vehicles.forEach((v) => {
        if (v.active) log.push(`${v.id} ${v.kind} ${traffic.inspect(v.id).lane} ${v.x.toFixed(4)}`);
      });
    }
    return log.join("\n");
  };
  const first = run("one");
  assert.equal(first, run("one"));
  assert.notEqual(first, run("two"));
});

test("ten minutes across the city stay live, clear of each other and hidden at the edges", () => {
  const { ctx, traffic, step } = setup(0, 0, { vehicles: 34, busy: crossingRhythm });
  makeGhost(ctx.player);
  const stops = [
    "taj-ul-masajid",
    "new-market",
    "db-mall",
    "rani-kamlapati-station",
    "chowk-bazaar",
  ];
  const legs = stops.slice(1).flatMap((id, i) => {
    return world.findRoute(world.landmark(stops[i]).p, world.landmark(id).p);
  });
  const tour = new Polyline(
    legs.filter((p, i) => !i || Math.hypot(p[0] - legs[i - 1][0], p[1] - legs[i - 1][1]) > 0.01)
  );
  const districts = new Map<string, Set<string>>();
  const wasActive = ctx.vehicles.map(() => false);
  let speeds = 0;
  let samples = 0;
  let longestStuck = 0;
  let deepest = 0;
  let overlapping = 0;
  let cost = 0;
  let deepOverlaps = 0;
  const steps = 10 * 60 * 60;
  for (let i = 0; i < steps; i += 1) {
    const at = tour.at((i * DT * 9) % tour.length);
    // The tour restarts with a jump, so let the city refill before judging what is visible.
    const jumped = Math.hypot(at.x - ctx.player.x, at.z - ctx.player.z) > 5;
    ctx.player.x = at.x;
    ctx.player.z = at.z;
    if (jumped) wasActive.fill(true);
    const before = performance.now();
    step();
    cost += performance.now() - before;
    ctx.vehicles.forEach((v) => {
      if (v.active && !wasActive[v.id] && i > 60) {
        const distance = Math.hypot(v.x - at.x, v.z - at.z);
        assert.ok(distance > 85, `appeared ${distance.toFixed(0)} m away`);
      }
      wasActive[v.id] = v.active;
    });
    if (i % 10) continue;
    const active = ctx.vehicles.filter((v) => v.active);
    active.forEach((v, index) => {
      speeds += v.speed;
      samples += 1;
      if (!districts.has(v.kind)) districts.set(v.kind, new Set());
      if (i % 300 === 0) districts.get(v.kind)!.add(world.districtAt(v.x, v.z));
      for (let k = index + 1; k < active.length; k += 1) {
        if (Math.hypot(v.x - active[k].x, v.z - active[k].z) > 10) continue;
        const depth = footprintOverlap(v, active[k]);
        deepest = Math.max(deepest, depth);
        if (depth > 0.15) overlapping += 1;
        if (depth > 0.6) deepOverlaps += 1;
      }
    });
    traffic.debug().vehicles.forEach((v) => (longestStuck = Math.max(longestStuck, v.stuckFor)));
  }
  const { pooled, recovered } = traffic.debug();
  const mean = speeds / samples;
  console.log(
    `soak: mean ${mean.toFixed(2)} m/s, longest stuck ${longestStuck.toFixed(1)} s, ` +
      `recoveries ${recovered}, mean active ${(samples / (steps / 10)).toFixed(1)}, ` +
      `deepest overlap ${deepest.toFixed(2)} m, ${(cost / steps).toFixed(3)} ms per step`
  );
  assert.equal(pooled, VEHICLE_POOL_SIZE);
  assert.equal(ctx.vehicles.length, VEHICLE_POOL_SIZE);
  assert.ok(mean > 4);
  assert.ok(longestStuck < STUCK_TIMEOUT + 10);
  assert.ok(recovered < 15);
  assert.ok(overlapping / samples < 0.001);
  assert.equal(deepOverlaps, 0);
  Object.keys(VEHICLE_SPECS).forEach((kind) => {
    assert.ok((districts.get(kind)?.size ?? 0) >= 2, `${kind} was seen in two districts`);
  });
});

test("vehicles wait for a busy crossing, then carry on", () => {
  let open = false;
  const sim = setup(...NEW_MARKET, { vehicles: 24, busy: () => !open });
  makeGhost(sim.ctx.player);
  const isOnCrossing = (v: Vehicle) =>
    world.crossings.some(({ a, b }) => {
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      return (
        Math.hypot(v.x - mid[0], v.z - mid[1]) < 12 &&
        [0.25, 0.75].some(
          (t) => distanceToVehicle(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, v) < 0.2
        )
      );
    });
  sim.runUntil(() => false, 20);
  let waiting = 0;
  for (let i = 0; i < 20 * 60; i += 1) {
    sim.step();
    const onZebra = sim.ctx.vehicles.filter((v) => v.active && isOnCrossing(v) && v.speed > 0.5);
    assert.equal(onZebra.length, 0);
    waiting = Math.max(
      waiting,
      sim.ctx.vehicles.filter((v) => v.active && v.state === "yield").length
    );
  }
  assert.ok(waiting > 3);
  open = true;
  sim.runUntil(() => false, 20);
  const moving = sim.ctx.vehicles.filter((v) => v.active && v.speed > 1).length;
  assert.ok(moving > 8, `${moving} vehicles moved off`);
});

test("a driver stops for someone in the road, then eases around them", () => {
  const sim = setup(...NEW_MARKET);
  const { ctx } = sim;
  const line = world.lanes.find((l) => l.path.length > 200 && l.road.width === 11)!;
  const spot = line.path.at(line.path.length / 2);
  ctx.player.x = spot.x;
  ctx.player.z = spot.z;
  // Asked for beyond the player, so it has to come past.
  const goal = line.path.at(line.path.length / 2 + 30);
  const vehicle = sim.traffic.summon(goal.x, goal.z, "hatchback", "test")!;
  let closest = Infinity;
  let stopped = false;
  const arrived = sim.runUntil(
    () => {
      closest = Math.min(closest, distanceToVehicle(spot.x, spot.z, vehicle));
      if (vehicle.speed < 0.05 && Math.hypot(vehicle.x - spot.x, vehicle.z - spot.z) < 12)
        stopped = true;
      return vehicle.state === "parked";
    },
    90
  );
  assert.ok(stopped);
  assert.ok(arrived < 90);
  assert.ok(closest > 0.6, `kept ${closest.toFixed(2)} m away`);
});

test("traffic gets past parked vehicles, on the narrowest roads too", () => {
  (["lane", "tertiary", "primary"] as const).forEach((cls) => {
    const lane = world.lanes.find((l) => l.road.cls === cls && l.path.length > 100)!;
    const spot = lane.path.at(lane.path.length / 2);
    const sim = setup(...NEW_MARKET);
    makeGhost(sim.ctx.player);
    sim.ctx.player.x = spot.x;
    sim.ctx.player.z = spot.z;
    const parked = sim.traffic.park(
      cls === "primary" ? "bus" : "hatchback",
      spot.x,
      spot.z,
      spot.heading
    )!;
    assert.ok(parked);
    assert.equal(parked.control, "none");
    assert.ok(parked.consented && !parked.occupied);
    const beyond = lane.path.at(lane.path.length / 2 + 25);
    const passer = sim.traffic.summon(beyond.x, beyond.z, "auto", "test")!;
    let deepest = -Infinity;
    const arrived = sim.runUntil(
      () => {
        deepest = Math.max(deepest, footprintOverlap(passer, parked));
        return passer.state === "parked";
      },
      90
    );
    assert.ok(arrived < 90, `${cls}: arrived`);
    assert.ok(deepest < 0, `${cls}: overlap ${deepest}`);
  });
});

test("a ride can be found, pulled over, released and resumed", () => {
  const lane = world.lanes.find((l) => l.path.length > 250 && l.road.cls === "secondary")!;
  const spot = lane.path.at(lane.path.length / 2);
  const sim = setup(spot.x, spot.z);
  const { ctx, traffic } = sim;
  makeGhost(ctx.player);
  const vehicle = driverNear(sim, spot.x, spot.z, "auto");
  assert.equal(vehicle.reservedBy, null);
  const ahead = [
    vehicle.x + Math.sin(vehicle.heading) * 9,
    vehicle.z + Math.cos(vehicle.heading) * 9,
  ];
  assert.equal(traffic.findRide(ahead[0], ahead[1], vehicle.heading), null, "it is behind them");
  assert.equal(traffic.findRide(ahead[0], ahead[1], vehicle.heading + Math.PI), vehicle);
  assert.ok(traffic.pullOver(vehicle, "ride-request"));
  assert.equal(traffic.pullOver(vehicle, "mission"), false);
  assert.equal(
    traffic.findRide(ahead[0], ahead[1], vehicle.heading + Math.PI),
    null,
    "it is taken"
  );
  let signalled = false;
  const stopped = sim.runUntil(
    () => {
      signalled ||= vehicle.indicator === -1 && vehicle.state === "pull-over";
      return vehicle.state === "parked";
    },
    15
  );
  assert.ok(stopped < 15);
  assert.ok(signalled);
  assert.equal(vehicle.control, "none");
  assert.ok(vehicle.occupied);
  const { distance, road } = world.nearestRoad(vehicle.x, vehicle.z)!;
  const kerbGap = road.width / 2 - distance - VEHICLE_SPECS.auto.width / 2;
  assert.ok(kerbGap > 0 && kerbGap < 0.6, `${kerbGap.toFixed(2)} m from the kerb`);

  traffic.release(vehicle);
  assert.equal(vehicle.control, "traffic");
  assert.equal(vehicle.reservedBy, null);
  assert.ok(sim.runUntil(() => vehicle.speed > 4, 10) < 10, "it drives on");

  // Lent out, left empty, then handed back.
  assert.ok(sim.runUntil(() => traffic.pullOver(vehicle, "ride-request"), 60) < 60);
  assert.ok(sim.runUntil(() => vehicle.state === "parked", 20) < 20);
  vehicle.occupied = false;
  vehicle.consented = true;
  traffic.release(vehicle);
  assert.equal(vehicle.control, "none");
  traffic.resume(vehicle);
  assert.ok(vehicle.occupied && !vehicle.consented);
  assert.ok(sim.runUntil(() => vehicle.speed > 4, 10) < 10);
});

test("a summoned ride always arrives beside the caller", () => {
  const kinds = Object.keys(VEHICLE_SPECS) as Vehicle["kind"][];
  let slowest = 0;
  let farthest = 0;
  world.data.anchors.forEach((anchor, index) => {
    const sim = setup(...anchor.p, { vehicles: 34, seed: anchor.id, busy: crossingRhythm });
    sim.runUntil(() => false, 2);
    const kind = kinds[index % kinds.length];
    const vehicle = sim.traffic.summon(...anchor.p, kind, "mission")!;
    assert.ok(vehicle, anchor.id);
    assert.equal(vehicle.kind, kind);
    const start = Math.hypot(vehicle.x - anchor.p[0], vehicle.z - anchor.p[1]);
    assert.ok(start > 80, `${anchor.id}: came from out of view`);
    const seconds = sim.runUntil(() => vehicle.state === "parked", 120);
    const distance = Math.hypot(vehicle.x - anchor.p[0], vehicle.z - anchor.p[1]);
    if (process.env.VERBOSE) console.log(anchor.id, kind, seconds.toFixed(0), distance.toFixed(1));
    assert.ok(seconds < 120, `${anchor.id}: ${kind} arrived`);
    assert.equal(vehicle.reservedBy, "mission");
    assert.ok(vehicle.occupied);
    slowest = Math.max(slowest, seconds);
    farthest = Math.max(farthest, distance);
  });
  console.log(`summon: slowest ${slowest.toFixed(0)} s, farthest stop ${farthest.toFixed(1)} m`);
  assert.ok(farthest < 25);
});

test("empty vehicles return to the pool only when nobody needs them", () => {
  const sim = setup(...NEW_MARKET);
  const { x, z, heading } = world.nearestRoad(...NEW_MARKET)!;
  const parked = sim.traffic.park("scooter", x, z, heading)!;
  assert.ok(parked);
  assert.equal(
    sim.traffic.park("scooter", parked.x, parked.z, parked.heading)?.id === parked.id,
    false
  );
  sim.runUntil(() => false, 1);
  parked.reservedBy = "mission";
  sim.ctx.player.x += 400;
  sim.runUntil(() => false, 1);
  assert.ok(parked.active, "a reserved vehicle stays");
  parked.reservedBy = null;
  sim.runUntil(() => false, 1);
  assert.equal(parked.active, false);
});
