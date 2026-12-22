import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { SiteId } from "lib/boring/contract";
import type { Point2 } from "lib/boring/map/types";
import type { WorldData } from "lib/boring/map/world-types";
import { createSeededRandom, FixedStepClock } from "lib/boring/simulation/fixed-step";
import { angleDelta, Polyline } from "lib/boring/world/geometry";
import { World } from "lib/boring/world/world";

import { cameraRelative, createPlayer, JOG_SPEED, PlayerSystem, SPRINT_SPEED, WALK_SPEED } from "./player";
import type { Pedestrian, SimContext, SimEvent, SimInput, Vehicle, VehicleKind } from "./types";
import { bodyFits, bodyShape, distanceToBody, isWet } from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

const DT = 1 / 60;
const data = JSON.parse(
  readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8")
) as WorldData;
/** The real map has no long straight, so a test track lies to the east of it. */
const world = new World({
  ...data,
  bounds: { ...data.bounds, maxX: 520 },
  nodes: [...data.nodes, { id: "track-a", p: [180, -200] }, { id: "track-b", p: [500, -200] }],
  roads: [
    ...data.roads,
    {
      id: "track",
      from: "track-a",
      to: "track-b",
      cls: "primary",
      width: 13,
      district: "lakefront",
      pts: [
        [180, -200],
        [500, -200],
      ],
    },
  ],
});
const kinds = Object.keys(VEHICLE_SPECS) as VehicleKind[];

const makeVehicle = (over: Partial<Vehicle> = {}): Vehicle => ({
  id: 1,
  active: true,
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
  consented: true,
  reservedBy: null,
  indicator: 0,
  braking: false,
  ...over,
});

const makePerson = (x: number, z: number, over: Partial<Pedestrian> = {}): Pedestrian => ({
  id: 1,
  active: true,
  x,
  z,
  heading: 0,
  speed: 0,
  state: "idle",
  gesture: "none",
  gestureTime: 0,
  stride: 0,
  look: 0,
  ...over,
});

const press = (over: Partial<SimInput> = {}): SimInput => ({
  moveX: 0,
  moveY: 0,
  run: false,
  handbrake: false,
  interact: false,
  namaste: false,
  recover: false,
  cameraYaw: 0,
  ...over,
});

const setup = (x: number, z: number, heading = 0) => {
  const events: SimEvent[] = [];
  const ctx: SimContext = {
    world,
    random: createSeededRandom("player"),
    time: 0,
    vehicles: [],
    pedestrians: [],
    player: createPlayer(x, z, heading),
    density: { vehicles: 0, pedestrians: 0 },
    emit: (event) => events.push(event),
  };
  const system = new PlayerSystem(ctx);
  const run = (seconds: number, input: SimInput) => {
    for (let i = 0; i < Math.round(seconds * 60); i += 1) system.step(DT, input);
  };
  return { ctx, system, events, run, player: ctx.player };
};

const setupDriving = (
  pose: { x: number; z: number; heading: number },
  kind: VehicleKind = "hatchback"
) => {
  const game = setup(pose.x, pose.z, pose.heading);
  const vehicle = makeVehicle({ ...pose, kind, control: "player", occupied: true });
  game.ctx.vehicles.push(vehicle);
  game.player.vehicle = vehicle;
  game.player.mode = "driving";
  return { ...game, vehicle };
};

const modes = (events: SimEvent[]) =>
  events.flatMap((event) => (event.type === "mode" ? [event.mode] : []));

const straightLane = world.lane("track:f")!;
const start = straightLane.path.at(4);
const middle = straightLane.path.at(straightLane.path.length / 2);
const spawn = world.site("start");

test("walking is relative to the camera, with screen right opposite to left of travel", () => {
  const right = cameraRelative(1, 0, 0);
  assert.deepEqual([Math.round(right.x), Math.round(right.z)], [-1, 0]);
  const up = cameraRelative(0, 1, Math.PI / 2);
  assert.deepEqual([Math.round(up.x), Math.round(up.z)], [1, 0]);
  const diagonal = cameraRelative(1, 1, 0.3);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-9);
});

test("walks, jogs and sprints at the target speeds with quick starts, stops and turns", () => {
  const { player, run } = setup(middle.x, middle.z, middle.heading);
  const cameraYaw = middle.heading;
  const steps = (seconds: number, input: SimInput) => {
    const before = player.stride;
    run(seconds, input);
    return (player.stride - before) / 0.75;
  };
  run(DT, press({ moveY: 1, cameraYaw }));
  assert.ok(player.speed > 0 && player.speed < 1);
  run(0.25, press({ moveY: 1, cameraYaw }));
  assert.ok(Math.abs(player.speed - JOG_SPEED) < 0.01, `${player.speed} after a quarter second`);
  assert.ok(Math.abs(steps(1, press({ moveY: 1, cameraYaw })) - JOG_SPEED / 1.5) < 0.05);
  run(0.3, press({ moveY: 1, run: true, cameraYaw }));
  assert.ok(Math.abs(player.speed - SPRINT_SPEED) < 0.01);
  assert.ok(Math.abs(steps(1, press({ moveY: 1, run: true, cameraYaw })) - 9 / 2.3) < 0.05);
  run(0.5, press({ moveY: 0.4, run: true, cameraYaw }));
  assert.ok(Math.abs(player.speed - WALK_SPEED) < 0.01, "a light touch walks");
  assert.ok(Math.abs(steps(1, press({ moveY: 0.4, cameraYaw })) - WALK_SPEED / 0.75) < 0.05);
  run(DT, press({ moveY: -1, cameraYaw }));
  assert.ok(Math.abs(angleDelta(player.heading, cameraYaw)) < 0.24, "no instant about-turn");
  run(0.5, press({ moveY: -1, cameraYaw }));
  assert.ok(Math.abs(Math.abs(angleDelta(player.heading, cameraYaw)) - Math.PI) < 0.02);
  run(0.3, press({ cameraYaw }));
  assert.equal(player.speed, 0);
});

test("the same recorded input gives the same result at 30, 60 and 120 render FPS", () => {
  const random = createSeededRandom("recording");
  const tape = Array.from({ length: 40 }, () => ({
    moveX: Math.round(random() * 2 - 1),
    moveY: random() < 0.75 ? 1 : -1,
    handbrake: random() < 0.1,
  }));
  const play = (fps: number) => {
    const { system, vehicle } = setupDriving(start);
    const clock = new FixedStepClock();
    let time = 0;
    for (let frame = 0; frame < fps * 20; frame += 1) {
      clock.advance(1 / fps, (dt) => {
        system.step(dt, press(tape[Math.min(39, Math.floor(time / 0.5 + 1e-6))]));
        time += dt;
      });
    }
    return vehicle;
  };
  const [slow, normal, fast] = [30, 60, 120].map(play);
  assert.ok(Math.hypot(normal.x - start.x, normal.z - start.z) > 10);
  [slow, fast].forEach((result) => {
    // A frame boundary may leave one 1/60 s step pending.
    assert.ok(Math.hypot(result.x - normal.x, result.z - normal.z) < 0.5);
    assert.ok(Math.abs(angleDelta(result.heading, normal.heading)) < 0.05);
  });
});

test("boards, drives, leaves and walks again through the named states", () => {
  const { player, run, events, ctx, system } = setup(middle.x, middle.z, middle.heading);
  const left = { x: Math.cos(middle.heading), z: -Math.sin(middle.heading) };
  const vehicle = makeVehicle({ ...middle });
  ctx.vehicles.push(vehicle);
  player.x += left.x * 1.8;
  player.z += left.z * 1.8;
  assert.equal(system.boardable(), vehicle);
  run(DT, press({ interact: true }));
  assert.equal(player.mode, "entering-vehicle");
  assert.deepEqual([vehicle.control, vehicle.occupied], ["player", true]);
  run(0.52, press());
  assert.equal(player.mode, "driving");
  run(1.5, press({ moveY: 1 }));
  assert.ok(vehicle.speed > 8);
  assert.deepEqual([player.x, player.z, player.speed], [vehicle.x, vehicle.z, vehicle.speed]);
  run(DT, press({ interact: true, moveY: 1 }));
  assert.equal(player.mode, "driving", "still slowing down");
  run(2.5, press());
  assert.equal(player.mode, "on-foot");
  assert.equal(player.vehicle, null);
  assert.deepEqual([vehicle.control, vehicle.occupied, vehicle.speed], ["none", false, 0]);
  assert.equal(vehicle.consented, true);
  assert.deepEqual(modes(events), ["entering-vehicle", "driving", "exiting-vehicle", "on-foot"]);
  const { x, z } = player;
  run(1, press({ moveY: 1, cameraYaw: player.heading }));
  assert.ok(Math.hypot(player.x - x, player.z - z) > 1.5);
});

test("occupied, unconsented, driven, moving or distant vehicles cannot be entered", () => {
  const cases: Partial<Vehicle>[] = [
    { occupied: true },
    { consented: false },
    { control: "traffic" },
    { active: false },
    { speed: 3 },
    { x: middle.x + 9 },
    { occupied: true, consented: true, control: "traffic", state: "pull-over" },
  ];
  cases.forEach((over) => {
    const { ctx, system, run, player, events } = setup(middle.x, middle.z);
    ctx.vehicles.push(makeVehicle({ x: middle.x + 1.5, z: middle.z, ...over }));
    assert.equal(system.boardable(), null);
    run(DT, press({ interact: true }));
    assert.equal(player.mode, "on-foot");
    assert.equal(events.length, 0);
  });
});

test("stays in the vehicle and says so when there is no safe way out", () => {
  const { ctx, run, player, events } = setupDriving(middle);
  const cos = Math.cos(middle.heading);
  const sin = Math.sin(middle.heading);
  const around = [
    [2.4, 0],
    [-2.4, 0],
    [0, 7],
    [0, -7],
  ];
  around.forEach(([left, along], i) => {
    const x = middle.x + cos * left + sin * along;
    const z = middle.z - sin * left + cos * along;
    ctx.vehicles.push(makeVehicle({ id: i + 2, kind: "bus", x, z, heading: middle.heading }));
  });
  run(DT, press({ interact: true }));
  run(0.5, press());
  assert.equal(player.mode, "driving");
  assert.deepEqual(events, [{ type: "exit-blocked" }]);
});

test("locking stops the vehicle, ignores input and restores the previous mode", () => {
  const { system, run, player, vehicle, events } = setupDriving(start);
  run(2, press({ moveY: 1 }));
  system.setLocked(true);
  system.setLocked(true);
  run(2, press({ moveY: 1, interact: true }));
  assert.equal(player.mode, "input-locked");
  assert.equal(vehicle.speed, 0);
  system.setLocked(false);
  assert.equal(player.mode, "driving");
  assert.deepEqual(modes(events), ["input-locked", "driving"]);

  const walker = setup(middle.x, middle.z);
  walker.player.mode = "requesting-ride";
  walker.system.setLocked(true);
  walker.system.setLocked(false);
  assert.equal(walker.player.mode, "requesting-ride");
});

test("a gesture runs for 1.6 seconds and then clears", () => {
  const { player, run } = setup(middle.x, middle.z);
  player.gesture = "namaste";
  run(1.5, press());
  assert.equal(player.gesture, "namaste");
  run(0.2, press());
  assert.deepEqual([player.gesture, player.gestureTime], ["none", 0]);
});

const insideBuilding = (x: number, z: number) =>
  world.buildingsNear(x, z).some((b) => {
    const dx = x - b.x;
    const dz = z - b.z;
    const u = dx * Math.cos(b.heading) - dz * Math.sin(b.heading);
    const v = dx * Math.sin(b.heading) + dz * Math.cos(b.heading);
    return Math.abs(u) < b.width / 2 && Math.abs(v) < b.depth / 2;
  });

const inBounds = (x: number, z: number, margin: number) => {
  const { minX, minZ, maxX, maxZ } = world.data.bounds;
  return x > minX + margin && x < maxX - margin && z > minZ + margin && z < maxZ - margin;
};

const FUZZ_SITES: SiteId[] = ["start", "overlook", "stop-2", "handoff-1"];

test("no vehicle gets into water, a building or out of bounds at any speed", () => {
  kinds.forEach((kind) => {
    const { offsets } = bodyShape(VEHICLE_SPECS[kind]);
    FUZZ_SITES.forEach((id) => {
      const random = createSeededRandom(`fuzz:${kind}:${id}`);
      const site = world.site(id);
      const [x, z] = site.roadP;
      const { system, vehicle, events } = setupDriving({ x, z, heading: site.heading }, kind);
      let input = press();
      let travelled = 0;
      for (let i = 0; i < 3600; i += 1) {
        if (i % 45 === 0) {
          input = press({
            moveX: Math.round(random() * 2 - 1),
            moveY: random() < 0.85 ? 1 : -1,
            handbrake: random() < 0.05,
          });
        }
        if (i % 900 === 0) vehicle.speed = VEHICLE_SPECS[kind].topSpeed;
        system.step(DT, input);
        travelled += Math.abs(vehicle.speed) * DT;
        offsets.forEach((offset) => {
          const px = vehicle.x + Math.sin(vehicle.heading) * offset;
          const pz = vehicle.z + Math.cos(vehicle.heading) * offset;
          const where = `${kind} from ${id} at step ${i}: ${px.toFixed(1)}, ${pz.toFixed(1)}`;
          assert.ok(!isWet(world, px, pz), `in water, ${where}`);
          assert.ok(!insideBuilding(px, pz), `in a building, ${where}`);
          assert.ok(inBounds(px, pz, 0.3), `out of bounds, ${where}`);
        });
      }
      assert.ok(!events.some((event) => event.type === "recovered"));
      assert.ok(travelled > 60, `${kind} from ${id} got stuck after ${travelled.toFixed(0)} m`);
    });
  });
});

test("nobody can walk into water, a building or out of bounds", () => {
  FUZZ_SITES.forEach((id) => {
    const random = createSeededRandom(`walk:${id}`);
    const site = world.site(id);
    const { system, player } = setup(site.p[0], site.p[1]);
    let input = press();
    for (let i = 0; i < 6000; i += 1) {
      if (i % 200 === 0) input = press({ moveY: 1, run: true, cameraYaw: random() * 7 });
      system.step(DT, input);
      assert.ok(!isWet(world, player.x, player.z));
      assert.ok(!insideBuilding(player.x, player.z));
      assert.ok(inBounds(player.x, player.z, 0.3));
    }
  });
});

test("a sprint never passes through a wall, a barricade or a parked vehicle", () => {
  const random = createSeededRandom("walls");
  const { system, player, ctx } = setup(middle.x, middle.z);
  const aim = (x: number, z: number) => Math.atan2(x - player.x, z - player.z);
  const sprintAt = (x: number, z: number, angle: number, gap: number) => {
    system.place({ x: x + Math.sin(angle) * gap, z: z + Math.cos(angle) * gap, heading: 0 }, null);
    for (let i = 0; i < 90; i += 1) {
      const from = [player.x, player.z];
      system.step(DT, press({ moveY: 1, run: true, cameraYaw: aim(x, z) }));
      const moved = Math.hypot(player.x - from[0], player.z - from[1]);
      // The first steps may still be leaving a wall that the starting point was put against.
      assert.ok(i < 3 || moved < 0.3, `jumped ${moved.toFixed(2)} m`);
      assert.ok(!insideBuilding(player.x, player.z));
    }
    const { x: endX, z: endZ } = player;
    const wayOut = [2, 1, 3, 0].some((quarter) => {
      const cameraYaw = aim(x, z) + (quarter * Math.PI) / 2;
      for (let i = 0; i < 45; i += 1) system.step(DT, press({ moveY: 1, run: true, cameraYaw }));
      return Math.hypot(player.x - endX, player.z - endZ) > 1;
    });
    assert.ok(wayOut, "wedged in");
  };
  world.buildings.forEach((b) => sprintAt(b.x, b.z, random() * 7, 14));
  data.closures.forEach(({ p, heading }) => {
    const beyond = [p[0] + Math.sin(heading) * 5, p[1] + Math.cos(heading) * 5];
    sprintAt(beyond[0], beyond[1], heading + Math.PI, 9);
    const past = (player.x - p[0]) * Math.sin(heading) + (player.z - p[1]) * Math.cos(heading);
    assert.ok(past < 0, `through the barricade at ${p}`);
  });
  const car = makeVehicle({ ...middle });
  ctx.vehicles.push(car);
  sprintAt(car.x, car.z, 0.3, 8);
  assert.ok(distanceToBody(player.x, player.z, car, VEHICLE_SPECS.hatchback) > 0.3);
});

test("a sprint veers past someone standing in the way", () => {
  const { ctx, run, player } = setup(middle.x, middle.z, middle.heading);
  const ahead = straightLane.path.at(straightLane.path.length / 2 + 10);
  const person = makePerson(ahead.x, ahead.z);
  ctx.pedestrians.push(person);
  let closest = Infinity;
  for (let i = 0; i < 120; i += 1) {
    run(DT, press({ moveY: 1, run: true, cameraYaw: middle.heading }));
    closest = Math.min(closest, Math.hypot(player.x - person.x, player.z - person.z));
  }
  assert.ok(closest > 0.59, `${closest}`);
  assert.ok(Math.hypot(player.x - middle.x, player.z - middle.z) > 16, "hardly slowed down");
});

test("an auto and a hatchback pull away and corner briskly", () => {
  (["auto", "hatchback"] as const).forEach((kind) => {
    const { run, vehicle } = setupDriving(start, kind);
    run(1, press({ moveY: 1 }));
    assert.ok(vehicle.speed > 9, `${kind} ${vehicle.speed.toFixed(1)} m/s after a second`);
    run(1.5, press({ moveY: 1 }));
    assert.ok(vehicle.speed > VEHICLE_SPECS[kind].topSpeed * 0.8, `${kind} ${vehicle.speed}`);
    const before = vehicle.heading;
    vehicle.speed = 11;
    run(1, press({ moveY: 0.5, moveX: 1 }));
    assert.ok(angleDelta(before, vehicle.heading) < -1.1, `${kind} turns a corner in a second`);
  });
});

test("a vehicle driven nose-first into a wall can always reverse out", () => {
  let tried = 0;
  kinds.forEach((kind) => {
    const spec = VEHICLE_SPECS[kind];
    const targets = world.buildings.filter((b) => b.width > 9 && b.id % 12 === 0).slice(0, 8);
    targets.forEach((building) => {
      const gap = building.depth / 2 + spec.length / 2 + 1.5;
      const x = building.x + Math.sin(building.heading) * gap;
      const z = building.z + Math.cos(building.heading) * gap;
      const { run, vehicle, events } = setupDriving(
        { x, z, heading: building.heading + Math.PI + 0.2 },
        kind
      );
      if (!bodyFits(world, vehicle, spec, 0.3)) return;
      tried += 1;
      vehicle.speed = 6;
      run(2, press({ moveY: 1 }));
      assert.equal(events.filter((event) => event.type === "bump").length, 1, "one fresh bump");
      const stopped = { x: vehicle.x, z: vehicle.z };
      run(2.5, press({ moveY: -1, moveX: 1 }));
      const back = Math.hypot(vehicle.x - stopped.x, vehicle.z - stopped.z);
      assert.ok(back > 1.5, `${kind} at building ${building.id} moved ${back.toFixed(2)} m`);
    });
  });
  assert.ok(tried > 20, `${tried} walls tried`);
});

test("other vehicles stop the player softly and are never moved", () => {
  const { ctx, run, vehicle, events } = setupDriving(start);
  const parked = straightLane.path.at(45);
  const bus = makeVehicle({ id: 2, kind: "bus", ...parked });
  ctx.vehicles.push(bus);
  run(5, press({ moveY: 1 }));
  assert.deepEqual([bus.x, bus.z, bus.heading], [parked.x, parked.z, parked.heading]);
  const { offsets, radius } = bodyShape(VEHICLE_SPECS.hatchback);
  offsets.forEach((offset) => {
    const x = vehicle.x + Math.sin(vehicle.heading) * offset;
    const z = vehicle.z + Math.cos(vehicle.heading) * offset;
    assert.ok(distanceToBody(x, z, bus, VEHICLE_SPECS.bus) > radius - 0.05);
  });
  assert.ok(events.some((event) => event.type === "bump"));
});

test("vehicles stop short of people at full speed, standing still or stepping out", () => {
  kinds.forEach((kind) => {
    const spec = VEHICLE_SPECS[kind];
    [
      { pace: 0, trigger: 0 },
      { pace: 1.4, trigger: 32 },
      { pace: 1.4, trigger: 9 },
    ].forEach(({ pace, trigger }) => {
      const { ctx, system, vehicle, events } = setupDriving(start, kind);
      vehicle.speed = spec.topSpeed;
      const ahead = straightLane.path.at(60);
      const side = pace && trigger > 10 ? 2.4 : pace;
      const person = makePerson(
        ahead.x + Math.cos(ahead.heading) * side,
        ahead.z - Math.sin(ahead.heading) * side,
        { heading: ahead.heading - Math.PI / 2, speed: pace }
      );
      ctx.pedestrians.push(person);
      let closest = Infinity;
      for (let i = 0; i < 900; i += 1) {
        // Walks into the lane as the vehicle nears, then stays there.
        const near = Math.hypot(person.x - vehicle.x, person.z - vehicle.z) < trigger;
        const aside =
          (person.x - ahead.x) * Math.cos(ahead.heading) -
          (person.z - ahead.z) * Math.sin(ahead.heading);
        person.speed = near && aside > 0 ? pace : 0;
        person.x += Math.sin(person.heading) * person.speed * DT;
        person.z += Math.cos(person.heading) * person.speed * DT;
        system.step(DT, press({ moveY: 1 }));
        closest = Math.min(closest, distanceToBody(person.x, person.z, vehicle, spec) - 0.3);
      }
      assert.ok(
        closest > 0.2,
        `${kind}, step out at ${trigger} m, came within ${closest.toFixed(2)} m`
      );
      assert.equal(vehicle.speed, 0);
      assert.ok(!events.some((event) => event.type === "bump" || event.type === "caption"));
    });
  });
});

test("erratic driving through a crowd never touches anyone", () => {
  kinds.forEach((kind) => {
    const spec = VEHICLE_SPECS[kind];
    const random = createSeededRandom(`crowd:${kind}`);
    const { ctx, system, vehicle } = setupDriving(start, kind);
    for (let i = 0; i < 40; i += 1) {
      const pose = straightLane.path.at(15 + random() * 70);
      const aside = random() * 12 - 6;
      const x = pose.x + Math.cos(pose.heading) * aside;
      const z = pose.z - Math.sin(pose.heading) * aside;
      ctx.pedestrians.push(makePerson(x, z, { id: i }));
    }
    let input = press();
    for (let i = 0; i < 2400; i += 1) {
      if (i % 40 === 0) {
        input = press({ moveX: Math.round(random() * 2 - 1), moveY: random() < 0.7 ? 1 : -1 });
      }
      system.step(DT, input);
      ctx.pedestrians.forEach((p) => {
        assert.ok(distanceToBody(p.x, p.z, vehicle, spec) > 0.3, `${kind} touched ${p.id}`);
      });
    }
  });
});

test("recovery returns the vehicle to its last safe road pose", () => {
  const { system, run, vehicle, player, events } = setupDriving(start);
  run(3, press({ moveY: 1 }));
  const safe = { ...player.safe };
  assert.ok(world.onRoad(safe.x, safe.z));
  assert.ok(Math.hypot(safe.x - vehicle.x, safe.z - vehicle.z) < 30);
  system.recover();
  run(DT, press());
  assert.equal(player.mode, "recovering");
  run(1, press());
  assert.equal(player.mode, "driving");
  assert.deepEqual([vehicle.x, vehicle.z, vehicle.heading], [safe.x, safe.z, safe.heading]);
  assert.equal(vehicle.speed, 0);
  assert.equal(events.filter((event) => event.type === "recovered").length, 1);
});

test("recovery avoids a safe spot that someone else has taken", () => {
  const { ctx, run, vehicle, player } = setupDriving(start);
  run(1.2, press());
  ctx.vehicles.push(makeVehicle({ id: 2, kind: "bus", ...player.safe }));
  run(1, press({ recover: true }));
  const gap = distanceToBody(vehicle.x, vehicle.z, ctx.vehicles[1], VEHICLE_SPECS.bus);
  assert.ok(gap > 1.9, `${gap}`);
  assert.ok(world.onRoad(vehicle.x, vehicle.z));
});

test("water, out of bounds and broken numbers recover on their own", () => {
  // Just off the first lake shore that is wet a few metres out.
  const shore = world.data.waters
    .flatMap(({ pts }) => pts)
    .map(([x, z]) => [x + 6, z + 6])
    .find(([x, z]) => isWet(world, x, z))!;
  const places = [
    [shore[0], shore[1]],
    [world.data.bounds.maxX + 50, 0],
    [NaN, NaN],
  ];
  places.forEach(([x, z]) => {
    [true, false].forEach((driving) => {
      const { run, player } = driving
        ? setupDriving(middle)
        : setup(middle.x, middle.z, middle.heading);
      run(1.1, press());
      Object.assign(player, { x, z });
      if (player.vehicle) Object.assign(player.vehicle, { x, z });
      run(DT, press());
      assert.equal(player.mode, "recovering");
      run(1, press());
      assert.equal(player.mode, driving ? "driving" : "on-foot");
      assert.ok(Math.hypot(player.x - middle.x, player.z - middle.z) < 12);
    });
  });
});

const LOOP: SiteId[] = ["start", "stop-1", "stop-3", "handoff-4", "garage", "start"];

/** Follows a line by steering at a point ahead and slowing for the bends it can see. */
const autopilot = (path: Polyline, progress: number, vehicle: Vehicle): SimInput => {
  const aim = path.at(progress + 5 + Math.abs(vehicle.speed) * 0.35);
  const bearing = Math.atan2(aim.x - vehicle.x, aim.z - vehicle.z);
  const error = angleDelta(vehicle.heading, bearing);
  let limit = 22;
  const here = path.at(progress + 2).heading;
  for (let ahead = 4; ahead <= 32; ahead += 4) {
    const bend = Math.abs(angleDelta(here, path.at(progress + ahead).heading));
    if (bend > 0.35) limit = Math.min(limit, Math.sqrt(36 + 14 * ahead) * (bend > 1 ? 0.8 : 1.1));
  }
  if (Math.abs(error) > 0.6) limit = Math.min(limit, Math.abs(error) > 1.2 ? 3 : 6);
  return press({
    moveX: Math.max(-1, Math.min(1, -error * 3)),
    moveY: vehicle.speed > limit ? -1 : 1,
  });
};

test("a hatchback drives a loop of the lakefront, parks and the player walks away", (t) => {
  const route: Point2[] = [];
  LOOP.slice(1).forEach((id, i) => {
    const from = world.site(LOOP[i]).roadP;
    route.push(...world.findRoute(from, world.site(id).roadP));
  });
  const points = route.filter(
    (p, i) => i === 0 || Math.hypot(p[0] - route[i - 1][0], p[1] - route[i - 1][1]) > 0.5
  );
  const path = new Polyline(points);
  const first = path.at(0);
  const { system, vehicle, run, player, events } = setupDriving(first);
  const districts = new Set<string>();
  let progress = 0;
  let steps = 0;
  while (progress < path.length - 6 && steps < 60 * 900) {
    while (
      progress < path.length &&
      Math.hypot(path.at(progress).x - vehicle.x, path.at(progress).z - vehicle.z) >
        Math.hypot(path.at(progress + 1).x - vehicle.x, path.at(progress + 1).z - vehicle.z)
    ) {
      progress += 1;
    }
    system.step(DT, autopilot(path, progress, vehicle));
    if (steps % 30 === 0) districts.add(world.districtAt(vehicle.x, vehicle.z));
    steps += 1;
  }
  const seconds = steps / 60;
  t.diagnostic(
    `loop ${path.length.toFixed(0)} m in ${seconds.toFixed(0)} s, ` +
      `${(path.length / seconds).toFixed(1)} m/s average, ` +
      `${events.filter((event) => event.type === "bump").length} bumps`
  );
  assert.ok(progress >= path.length - 6, `stopped at ${progress.toFixed(0)} m`);
  assert.ok(districts.size > 1);
  assert.ok(seconds < 420);
  assert.ok(!events.some((event) => event.type === "recovered"));
  run(DT, press({ interact: true }));
  run(3, press());
  assert.equal(player.mode, "on-foot");
  assert.ok(Math.hypot(player.x - spawn.p[0], player.z - spawn.p[1]) < 30);
  run(1, press({ moveY: 1, cameraYaw: player.heading }));
  assert.ok(player.speed > 1.5);
});
