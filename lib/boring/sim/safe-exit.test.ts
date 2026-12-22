import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { WorldData } from "lib/boring/map/world-types";
import { World } from "lib/boring/world/world";

import { createPlayer } from "./player";
import { findSafeExit } from "./safe-exit";
import type { Pedestrian, SimContext, Vehicle, VehicleKind } from "./types";
import { distanceToBody, isWet } from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

const world = new World(
  JSON.parse(readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8")) as WorldData
);

const vehicleAt = (
  x: number,
  z: number,
  heading: number,
  over: Partial<Vehicle> = {}
): Vehicle => ({
  id: 1,
  active: true,
  kind: "hatchback",
  tint: 0,
  x,
  z,
  heading,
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

const personAt = (x: number, z: number): Pedestrian => ({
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
});

const contextWith = (vehicles: Vehicle[], pedestrians: Pedestrian[] = []): SimContext => ({
  world,
  random: () => 0.5,
  time: 0,
  vehicles,
  pedestrians,
  player: createPlayer(0, 0, 0),
  density: { vehicles: 0, pedestrians: 0 },
  emit: () => undefined,
});

/** Middle of the left-hand lane beside an anchor, on a straight piece of road. */
const lane = world.lanes.find((entry) => entry.road.cls === "primary" && entry.path.length > 90)!;
const spot = lane.path.at(lane.path.length / 2);
const side = (vehicle: Vehicle, exit: { x: number; z: number }) =>
  (exit.x - vehicle.x) * Math.cos(vehicle.heading) -
  (exit.z - vehicle.z) * Math.sin(vehicle.heading);

test("uses the kerb side, whichever way the vehicle faces", () => {
  const right = vehicleAt(spot.x, spot.z, spot.heading);
  assert.ok(side(right, findSafeExit(contextWith([right]), right)!) > 1);
  const wrong = vehicleAt(spot.x, spot.z, spot.heading + Math.PI);
  assert.ok(side(wrong, findSafeExit(contextWith([wrong]), wrong)!) < -1);
});

test("falls back to the other door, and never into moving traffic", () => {
  const own = vehicleAt(spot.x, spot.z, spot.heading);
  const cos = Math.cos(spot.heading);
  const sin = Math.sin(spot.heading);
  const beside = vehicleAt(spot.x + cos * 2, spot.z - sin * 2, spot.heading, {
    kind: "bus",
    id: 2,
  });
  const exit = findSafeExit(contextWith([own, beside]), own)!;
  assert.ok(side(own, exit) < -1);
  const oncoming = vehicleAt(
    spot.x - cos * 1.6 + sin * 14,
    spot.z + sin * 1.6 + cos * 14,
    spot.heading + Math.PI,
    { id: 3, speed: 13, control: "traffic", occupied: true }
  );
  const other = findSafeExit(contextWith([own, beside, oncoming]), own);
  assert.ok(!other || side(own, other) > -0.5);
});

test("steps around people instead of into them", () => {
  const own = vehicleAt(spot.x, spot.z, spot.heading);
  const first = findSafeExit(contextWith([own]), own)!;
  const next = findSafeExit(contextWith([own], [personAt(first.x, first.z)]), own)!;
  assert.ok(Math.hypot(next.x - first.x, next.z - first.z) > 0.75);
});

test("returns null when every side is taken", () => {
  const own = vehicleAt(spot.x, spot.z, spot.heading);
  const cos = Math.cos(spot.heading);
  const sin = Math.sin(spot.heading);
  const at = (left: number, along: number, id: number) =>
    vehicleAt(spot.x + cos * left + sin * along, spot.z - sin * left + cos * along, spot.heading, {
      id,
      kind: "bus",
    });
  const boxed = [own, at(2.4, 0, 2), at(-2.4, 0, 3), at(0, 7, 4), at(0, -7, 5)];
  assert.equal(findSafeExit(contextWith(boxed), own), null);
});

test("exits are dry, open and outside the vehicle all over the map", () => {
  const kinds = Object.keys(VEHICLE_SPECS) as VehicleKind[];
  let found = 0;
  world.lanes.forEach((entry, i) => {
    const kind = kinds[i % kinds.length];
    const pose = entry.path.at(entry.path.length * 0.4);
    const own = vehicleAt(pose.x, pose.z, pose.heading, { kind });
    const exit = findSafeExit(contextWith([own]), own);
    if (!exit) return;
    found += 1;
    assert.ok(world.isClear(exit.x, exit.z, 0.35) && !isWet(world, exit.x, exit.z));
    assert.ok(distanceToBody(exit.x, exit.z, own, VEHICLE_SPECS[kind]) > 0.35);
  });
  assert.equal(found, world.lanes.length);
});
