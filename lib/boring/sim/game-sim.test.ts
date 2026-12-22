import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { MissionCtx, MissionSystem, MissionView } from "lib/boring/contract";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import { World } from "lib/boring/world/world";

import { GameSim } from "./game-sim";
import type { SimEvent, SimInput } from "./types";
import { distanceToBody } from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

const world = new World(
  JSON.parse(readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8"))
);
const IDLE: SimInput = {
  moveX: 0,
  moveY: 0,
  run: false,
  handbrake: false,
  interact: false,
  namaste: false,
  recover: false,
  cameraYaw: 0,
};
const STEP = 1 / 60;
const create = () =>
  new GameSim(world, { seed: "test", density: { vehicles: 24, pedestrians: 30 } });

const run = (sim: GameSim, seconds: number, input: () => SimInput = () => IDLE) => {
  for (let i = 0; i < seconds * 60; i += 1) sim.step(STEP, input());
};

test("the whole game is reproducible from its seed", () => {
  const snapshot = () => {
    const sim = create();
    run(sim, 30, () => ({ ...IDLE, moveY: 1 }));
    return JSON.stringify([sim.ctx.vehicles, sim.ctx.pedestrians, sim.ctx.player]);
  };
  assert.equal(snapshot(), snapshot());
});

test("an empty auto waits near the start, and the player can walk over and drive it", () => {
  const sim = create();
  const { player, vehicles } = sim.ctx;
  const auto = vehicles.find((v) => v.active && v.consented && !v.occupied);
  assert.ok(auto, "no starter vehicle");
  const gap = Math.hypot(auto.x - player.x, auto.z - player.z);
  assert.ok(gap > 7 && gap < 14, `the auto is ${gap.toFixed(1)} m away`);
  for (let i = 0; i < 60 * 30 && !sim.player.boardable(); i += 1) {
    // Looking along the way to the auto makes "up" lead to it.
    const cameraYaw = Math.atan2(auto.x - player.x, auto.z - player.z);
    sim.step(STEP, { ...IDLE, moveY: 1, cameraYaw });
  }
  assert.equal(sim.prompt()?.action, "interact");
  sim.step(STEP, { ...IDLE, interact: true });
  run(sim, 1);
  assert.equal(player.mode, "driving");
  assert.equal(player.vehicle, auto);
  // Long enough to have given way to someone at the first crossing.
  run(sim, 6, () => ({ ...IDLE, moveY: 1 }));
  assert.ok(player.speed > 3, `only reached ${player.speed}`);
});

test("a guaranteed Namaste ride goes from greeting to driving with the real systems", () => {
  const sim = create();
  const { player } = sim.ctx;
  const phases: string[] = [];
  sim.subscribe((event: SimEvent) => {
    if (event.type === "ride") phases.push(event.phase);
  });
  sim.rides.guarantee("hatchback", "test-mission");
  sim.step(STEP, { ...IDLE, namaste: true });
  for (let i = 0; i < 60 * 90 && sim.rides.phase !== "ready"; i += 1) sim.step(STEP, IDLE);
  assert.equal(sim.rides.phase, "ready", `stopped after ${phases.join(", ")}`);
  const car = sim.rides.vehicle!;
  assert.equal(car.kind, "hatchback");
  for (let i = 0; i < 60 * 30 && sim.player.boardable() !== car; i += 1) {
    const cameraYaw = Math.atan2(car.x - player.x, car.z - player.z);
    sim.step(STEP, { ...IDLE, moveY: 1, cameraYaw });
  }
  sim.step(STEP, { ...IDLE, interact: true });
  run(sim, 1);
  assert.equal(player.vehicle, car);
  assert.equal(car.reservedBy, null);
  assert.deepEqual(phases, ["greeting", "pulling-over", "driver-exiting", "keys", "ready", "idle"]);
});

test("disposing releases listeners", () => {
  const sim = create();
  let heard = 0;
  sim.subscribe(() => (heard += 1));
  sim.dispose();
  sim.step(STEP, { ...IDLE, namaste: true });
  assert.equal(heard, 0);
});

const EMPTY_VIEW: MissionView = {
  active: null,
  objective: "",
  marker: null,
  seconds: 0,
  meter: null,
  stamps: null,
  line: null,
  prompt: null,
  props: [],
  open: [],
  done: [],
  facts: [],
};

/** A game whose only job is to hand its context and inputs to the test. */
const createWithJob = () => {
  const view: MissionView = { ...EMPTY_VIEW };
  const heard: SimInput[] = [];
  let ctx: MissionCtx | null = null;
  const sim = new GameSim(world, {
    seed: "job",
    density: { vehicles: 0, pedestrians: 0 },
    missions: (given) => {
      ctx = given;
      return {
        view,
        step: (_, input) => heard.push(input),
        restore: () => undefined,
        snapshot: () => ({ v: 1, done: [], facts: [] }),
        quit: () => undefined,
      } as MissionSystem;
    },
  });
  return { sim, view, heard, job: ctx!, player: sim.ctx.player };
};

test("a job hears every input, and E is its own while it asks for it", () => {
  const { sim, view, heard, player } = createWithJob();
  const auto = sim.ctx.vehicles.find((v) => v.active)!;
  sim.player.place(auto, auto);
  assert.equal(player.mode, "driving");
  view.active = "first-cup";
  view.prompt = { key: "E", text: "Order again" };
  assert.equal(sim.prompt(), null);
  sim.step(STEP, { ...IDLE, interact: true, scan: true, recover: true });
  run(sim, 1);
  assert.equal(player.mode, "driving", "still seated, and R is the job's");
  assert.ok(heard[0].interact && heard[0].scan && heard[0].recover);
  view.prompt = { key: "Q", text: "Search" };
  sim.step(STEP, { ...IDLE, interact: true });
  run(sim, 1);
  assert.equal(player.mode, "on-foot");
});

test("a job can move, hold and release the player", () => {
  const { sim, job, player } = createWithJob();
  const auto = sim.ctx.vehicles.find((v) => v.active)!;
  const stop = job.site("stop-1");
  const lane = { x: stop.roadP[0], z: stop.roadP[1], heading: Math.PI / 2 };
  job.place(lane, auto);
  assert.deepEqual([player.mode, player.vehicle], ["driving", auto]);
  assert.ok(Math.hypot(auto.x - lane.x, auto.z - lane.z) < 6);
  run(sim, 1, () => ({ ...IDLE, moveY: 1 }));
  assert.ok(auto.speed > 6);
  job.hold(true);
  run(sim, 2, () => ({ ...IDLE, moveY: 1, interact: true }));
  assert.deepEqual([auto.speed, player.mode], [0, "driving"]);
  job.hold(false);
  run(sim, 1, () => ({ ...IDLE, moveY: 1 }));
  assert.ok(auto.speed > 6);

  const [x, z] = job.site("customer").p;
  job.place({ x, z, heading: 0 }, null);
  assert.deepEqual([player.mode, player.vehicle], ["on-foot", null]);
  assert.deepEqual([auto.control, auto.occupied, auto.speed], ["none", false, 0]);
  assert.deepEqual([player.x, player.z], [x, z]);
  job.hold(true);
  run(sim, 1, () => ({ ...IDLE, moveY: 1 }));
  assert.deepEqual([player.x, player.z], [x, z]);
});

test("a stalled vehicle rolls to a stop, can be left, and never drives or opens again", () => {
  const { sim, job, player } = createWithJob();
  const auto = sim.ctx.vehicles.find((v) => v.active)!;
  const { p, heading } = job.site("relief-auto");
  const relief = job.park("auto", p[0], p[1], heading)!;
  assert.ok(Math.hypot(relief.x - p[0], relief.z - p[1]) < 3, "the relief auto is at its site");
  const stop = job.site("stop-2").roadP;
  job.place({ x: stop[0], z: stop[1], heading }, auto);
  run(sim, 0.3, () => ({ ...IDLE, moveY: 1 }));
  auto.stalled = true;
  run(sim, 5, () => ({ ...IDLE, moveY: 1 }));
  assert.equal(auto.speed, 0);
  sim.step(STEP, { ...IDLE, interact: true });
  run(sim, 1);
  assert.equal(player.mode, "on-foot");
  assert.equal(sim.player.boardable(), null);
  for (let i = 0; i < 60 * 10 && !sim.player.boardable(); i += 1) {
    const cameraYaw = Math.atan2(relief.x - player.x, relief.z - player.z);
    sim.step(STEP, { ...IDLE, moveY: 1, run: true, cameraYaw });
  }
  assert.equal(sim.player.boardable(), relief);
});

test("ten minutes of wild driving and sprinting touches nobody", () => {
  const sim = new GameSim(world, { seed: "soak", density: { vehicles: 14, pedestrians: 40 } });
  const { player, pedestrians } = sim.ctx;
  const auto = sim.ctx.vehicles.find((v) => v.active)!;
  // Or traffic takes it back while the player is on foot at the other end of the map.
  auto.reservedBy = "soak";
  const random = createSeededRandom("wild");
  const stops = ["start", "chai-stall", "stop-1", "stop-3", "stall-4", "handoff-3"] as const;
  let input = IDLE;
  let stale = 0;
  let blocked = 0;
  let closest = Infinity;
  for (let i = 0; i < 600 * 60; i += 1) {
    if (i % (50 * 60) === 0) {
      const { p, roadP, heading } = world.site(stops[(i / 3000) % stops.length]);
      const driving = (i / 3000) % 2 === 0;
      const [x, z] = driving ? roadP : p;
      sim.player.place({ x, z, heading: heading + Math.PI / 2 }, driving ? auto : null);
    }
    if (i % 40 === 0) {
      input = {
        ...IDLE,
        moveX: Math.round(random() * 2 - 1) * (player.vehicle ? 1 : 0),
        moveY: stale > 20 && player.vehicle ? -1 : 1,
        run: true,
        cameraYaw: stale > 20 ? random() * 7 : player.heading + random() - 0.5,
      };
      if (stale > 20) stale = 0;
    }
    sim.step(STEP, input);
    if (Math.abs(player.speed) < 1) stale += 1;
    if (Math.abs(player.speed) < 1) blocked += 1;
    pedestrians.forEach((person) => {
      if (!person.active) return;
      const gap = player.vehicle
        ? distanceToBody(person.x, person.z, player.vehicle, VEHICLE_SPECS.auto) - 0.3
        : Math.hypot(person.x - player.x, person.z - player.z) - 0.5;
      closest = Math.min(closest, gap);
    });
  }
  assert.ok(closest > -0.02, `someone was touched by ${closest.toFixed(2)} m`);
  assert.ok(blocked < 600 * 60 * 0.4, `stood still for ${(blocked / 60).toFixed(0)} s`);
});
