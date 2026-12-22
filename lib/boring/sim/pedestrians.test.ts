import assert from "node:assert/strict";
import test from "node:test";

import type { Point2 } from "lib/boring/map/types";
import { Polyline } from "lib/boring/world/geometry";

import { PEDESTRIAN_POOL_SIZE, PedestrianSystem } from "./pedestrians";
import { SidewalkNetwork } from "./pedestrians/sidewalks";
import { createTestContext, createVehicle, LaneTraffic, loadWorld } from "./pedestrians/test-kit";
import type { PedestrianState } from "./types";

const DT = 1 / 60;
const world = loadWorld();
const network = new SidewalkNetwork(world);

test("pavement lines are dry, off the road and mostly joined into rings", () => {
  let length = 0;
  network.walks.forEach((walk) => {
    length += walk.length;
    walk.segments((_, ax, az, bx, bz) => {
      assert.ok(!world.onRoad(ax, az, 0.6), `on the road at ${ax}, ${az}`);
      assert.ok(world.isClear(ax, az, 0.25), `blocked at ${ax}, ${az}`);
      assert.ok(Math.hypot(bx - ax, bz - az) < 1.1);
    });
  });
  const kerbs = world.roads.reduce((sum, road) => sum + 2 * world.roadPath(road).length, 0);
  assert.ok(length > kerbs * 0.8);
  assert.ok(network.walks.filter((walk) => walk.closed).length > network.walks.length * 0.7);
  assert.ok(network.crossings.length > 150);
});

test("ten minutes across all four districts stays on valid ground without growth", () => {
  const { ctx, events } = createTestContext(world, "soak");
  const stops: Point2[] = ["taj-ul-masajid", "kamla-park", "tribal-museum", "db-mall"].map(
    (id) => world.landmark(id).p
  );
  const tour = new Polyline(
    stops.slice(1).flatMap((stop, i) => world.findRoute(stops[i], stop).slice(i ? 1 : 0))
  );
  const start = tour.at(0);
  Object.assign(ctx.player, { x: start.x, z: start.z });
  const people = new PedestrianSystem(ctx);
  const traffic = new LaneTraffic(ctx, people, 20);
  const seen = new Set<PedestrianState>();
  const districts = new Map<string, number>();
  const crossedIn = new Set<string>();
  let spent = 0;
  let longestQueue = 0;
  const steps = 600 * 60;
  for (let i = 0; i < steps; i += 1) {
    // Walk through a neighbourhood, then travel quickly to the next one.
    const leg = (i / steps) * 4;
    const along = (Math.floor(leg) + Math.max(0, (leg % 1) - 0.8) * 5) / 4;
    const pose = tour.at(Math.min(1, along * (4 / 3)) * tour.length);
    const wander = Math.sin(i / 900) * 30;
    ctx.player.x = pose.x + wander;
    ctx.player.z = pose.z;
    traffic.step(DT);
    const before = performance.now();
    people.step(DT);
    spent += performance.now() - before;
    longestQueue = Math.max(longestQueue, ...traffic.stopped);
    if (i % 6) continue;
    const district = world.districtAt(ctx.player.x, ctx.player.z);
    let active = 0;
    ctx.pedestrians.forEach((person) => {
      if (!person.active) return;
      active += 1;
      seen.add(person.state);
      const where = `${person.state} at ${person.x.toFixed(1)}, ${person.z.toFixed(1)}`;
      if (person.state === "cross") crossedIn.add(world.districtAt(person.x, person.z));
      else assert.ok(!world.onRoad(person.x, person.z), `on the carriageway: ${where}`);
      assert.ok(world.isClear(person.x, person.z, 0.1), `invalid ground: ${where}`);
      assert.ok(Number.isFinite(person.heading));
    });
    if (i > 600) districts.set(district, Math.max(districts.get(district) ?? 0, active));
  }
  assert.equal(ctx.pedestrians.length, PEDESTRIAN_POOL_SIZE);
  assert.ok(events.length < 200);
  assert.equal(districts.size, 4);
  districts.forEach((most, district) => assert.ok(most >= 15, `${district} only had ${most}`));
  assert.equal(crossedIn.size, 4);
  (["walk-route", "wait-crossing", "cross", "idle"] as const).forEach((state) =>
    assert.ok(seen.has(state), `never saw ${state}`)
  );
  assert.ok(longestQueue < 25, `traffic was held for ${longestQueue.toFixed(1)} s`);
  console.log(
    `  ${(spent / steps).toFixed(4)} ms per step, longest hold ${longestQueue.toFixed(1)} s`
  );
  console.log(" ", Object.fromEntries(districts), [...seen].join(" "));

  people.dispose();
  assert.ok(ctx.pedestrians.every((person) => !person.active));
});

test("the same seed gives the same crowd", () => {
  const run = () => {
    const { ctx } = createTestContext(world, "twin");
    const people = new PedestrianSystem(ctx);
    for (let i = 0; i < 900; i += 1) people.step(DT);
    return ctx.pedestrians.map(({ x, z, state }) => [x, z, state]);
  };
  assert.deepEqual(run(), run());
});

test("someone at the kerb asks for room, but leaves gaps for traffic", () => {
  const { ctx } = createTestContext(world, "kerb", 48);
  const crossing = network.crossings[20];
  const { x, z } = world.roadPath(crossing.source.road).at(crossing.source.s);
  Object.assign(ctx.player, { x, z });
  const people = new PedestrianSystem(ctx);
  // One endless stream: always a fast vehicle ten metres away, so nobody ever steps out.
  ctx.vehicles.push(
    createVehicle(0, {
      x: x - Math.sin(crossing.source.heading) * 10,
      z: z - Math.cos(crossing.source.heading) * 10,
      heading: crossing.source.heading,
      speed: 12,
    })
  );
  let busy = 0;
  let run = 0;
  let longest = 0;
  let free = 0;
  for (let i = 0; i < 300 * 60; i += 1) {
    people.step(DT);
    if (people.crossingBusy(crossing.source.id)) {
      busy += DT;
      run += DT;
    } else {
      run = 0;
      free += DT;
    }
    longest = Math.max(longest, run);
  }
  assert.ok(busy > 2, "nobody asked to cross");
  assert.ok(free > busy);
  assert.ok(longest < 6.1, `held for ${longest}`);
});

test("people step back from a close vehicle, greet, and carry on", () => {
  const { ctx, events } = createTestContext(world, "close");
  const home = network.walks[0].at(60, 0, { x: 0, z: 0, nx: 0, nz: 0 });
  Object.assign(ctx.player, { x: home.x, z: home.z });
  const people = new PedestrianSystem(ctx);
  for (let i = 0; i < 120; i += 1) people.step(DT);
  const person = ctx.pedestrians.find(
    (one) =>
      one.active && one.state === "walk-route" && Math.hypot(one.x - home.x, one.z - home.z) < 45
  )!;
  const car = createVehicle(0, { control: "player", speed: 9, heading: person.heading });
  car.x = person.x - Math.sin(car.heading) * 7;
  car.z = person.z - Math.cos(car.heading) * 7;
  ctx.vehicles.push(car);
  const states: PedestrianState[] = [];
  for (let i = 0; i < 360; i += 1) {
    if (i < 60) {
      car.x += Math.sin(car.heading) * car.speed * DT;
      car.z += Math.cos(car.heading) * car.speed * DT;
      car.speed = Math.max(0, car.speed - 14 * DT);
    } else if (i === 60) car.active = false;
    people.step(DT);
    if (states[states.length - 1] !== person.state) states.push(person.state);
  }
  assert.ok(states.includes("step-back") && states.includes("greet"), states.join(" "));
  assert.equal(states[states.length - 1], "walk-route");
  assert.equal(events.filter((event) => event.type === "close-call").length, 1);
});

test("scripted people obey their caller and then rejoin the crowd", () => {
  const { ctx } = createTestContext(world, "script");
  const people = new PedestrianSystem(ctx);
  for (let i = 0; i < 60; i += 1) people.step(DT);
  const spot = network.walks[0].at(20, 0, { x: 0, z: 0, nx: 0, nz: 0 });
  ctx.player.x = spot.x;
  ctx.player.z = spot.z;
  // Even a full pool finds room, by letting go of someone far away.
  ctx.pedestrians.forEach((person) => {
    if (!person.active) people.spawnScripted(spot.x, spot.z, 0);
  });
  people.despawn(ctx.pedestrians.find((person) => person.active)!);
  const person = people.spawnScripted(spot.x, spot.z, 0)!;
  assert.ok(person);
  const { x, z } = network.walks[0].at(24, 0, { x: 0, z: 0, nx: 0, nz: 0 });
  let arrived = false;
  for (let i = 0; i < 300 && !arrived; i += 1) {
    people.step(DT);
    arrived = people.walkTo(person, x, z, DT);
  }
  assert.ok(arrived);
  assert.ok(Math.hypot(person.x - x, person.z - z) < 0.2);
  people.releaseScripted(person);
  assert.equal(person.state, "walk-route");
  for (let i = 0; i < 120; i += 1) people.step(DT);
  assert.ok(Math.hypot(person.x - x, person.z - z) > 0.5);
});
