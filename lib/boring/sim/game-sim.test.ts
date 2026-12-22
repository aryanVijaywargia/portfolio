import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { World } from "lib/boring/world/world";

import { GameSim } from "./game-sim";
import type { SimEvent, SimInput } from "./types";

const world = new World(JSON.parse(readFileSync("public/game/maps/bhopal-v2.json", "utf8")));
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
  assert.ok(Math.hypot(auto.x - player.x, auto.z - player.z) < 30);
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
