import assert from "node:assert/strict";
import test from "node:test";

import type { Pedestrian, VehicleKind } from "./types";
import {
  applyControls,
  bodyShape,
  distanceToBody,
  integrate,
  maxSteer,
  pathToPerson,
  yawRate,
  type DriveControl,
  type VehicleBody,
} from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

const DT = 1 / 60;
const kinds = Object.keys(VEHICLE_SPECS) as VehicleKind[];
const still = (): VehicleBody => ({ x: 0, z: 0, heading: 0, speed: 0, slip: 0, steer: 0 });

const drive = (
  body: VehicleBody,
  kind: VehicleKind,
  control: Partial<DriveControl>,
  seconds: number
) => {
  const full = { throttle: 0, turn: 0, handbrake: false, offRoad: false, ...control };
  for (let i = 0; i < seconds * 60; i += 1) {
    applyControls(body, VEHICLE_SPECS[kind], full, DT);
    integrate(body, VEHICLE_SPECS[kind], yawRate(body, VEHICLE_SPECS[kind], full.handbrake), DT);
  }
  return body;
};

test("each vehicle approaches but never exceeds its top speed, and is slower off road", () => {
  kinds.forEach((kind) => {
    const { topSpeed } = VEHICLE_SPECS[kind];
    const road = drive(still(), kind, { throttle: 1 }, 20);
    assert.ok(road.speed > topSpeed * 0.97 && road.speed <= topSpeed, `${kind} ${road.speed}`);
    const rough = drive(road, kind, { throttle: 1, offRoad: true }, 6);
    assert.ok(rough.speed < topSpeed * 0.55, `${kind} off road ${rough.speed}`);
  });
});

test("pulling back brakes to a stop first and then reverses", () => {
  const body = drive(still(), "hatchback", { throttle: 1 }, 3);
  const forward = body.speed;
  drive(body, "hatchback", { throttle: -1 }, 0.5);
  assert.ok(body.speed > 0 && body.speed < forward - 7);
  drive(body, "hatchback", { throttle: -1 }, 4);
  assert.ok(body.speed < -4 && body.speed >= -VEHICLE_SPECS.hatchback.reverseSpeed);
});

test("coasting and the handbrake both bring the vehicle to rest", () => {
  const coasting = drive(drive(still(), "hatchback", { throttle: 1 }, 3), "hatchback", {}, 14);
  assert.equal(coasting.speed, 0);
  const held = drive(still(), "hatchback", { throttle: 1 }, 3);
  drive(held, "hatchback", { handbrake: true, turn: 1 }, 4);
  assert.equal(held.speed, 0);
  assert.ok(Math.abs(held.slip) < 0.01);
});

test("a right turn lowers the heading, and reversing mirrors it", () => {
  const right = drive(still(), "hatchback", { throttle: 1, turn: 1 }, 1);
  assert.ok(right.heading < -0.1);
  assert.ok(right.x < 0, "screen right is -X when facing +Z");
  assert.ok(right.steer < 0);
  const back = drive(still(), "hatchback", { throttle: -1, turn: 1 }, 1);
  assert.ok(back.heading > 0.1);
  assert.ok(back.x < 0, "the tail still goes to the right");
});

test("steering tightens at low speed and opens up at high speed", () => {
  kinds.forEach((kind) => {
    const spec = VEHICLE_SPECS[kind];
    assert.ok(maxSteer(spec, 0) > maxSteer(spec, spec.topSpeed) * 1.4);
    const wheelbase = spec.length * 0.62;
    assert.ok(Math.abs(wheelbase / Math.tan(maxSteer(spec, 0)) - spec.turnRadius) < 1e-9);
  });
});

test("the handbrake lets the tail step out and grip recovers it", () => {
  const grip = drive(still(), "hatchback", { throttle: 1 }, 2);
  const slide = { ...grip };
  drive(grip, "hatchback", { turn: 1 }, 0.5);
  drive(slide, "hatchback", { turn: 1, handbrake: true }, 0.5);
  assert.ok(Math.abs(slide.slip) > Math.abs(grip.slip) * 1.5);
  drive(slide, "hatchback", { throttle: 1 }, 1);
  assert.ok(Math.abs(slide.slip) < 0.05);
});

test("footprint circles overlap and reach both bumpers", () => {
  kinds.forEach((kind) => {
    const spec = VEHICLE_SPECS[kind];
    const { offsets, radius } = bodyShape(spec);
    assert.ok(Math.abs(offsets[0] - radius + spec.length / 2) < 1e-9);
    offsets.slice(1).forEach((o, i) => assert.ok(o - offsets[i] <= radius * 1.5 + 1e-9));
    const nose = distanceToBody(0, spec.length / 2 + 1, still(), spec);
    assert.ok(Math.abs(nose - 1) < 1e-9);
  });
});

const person = (x: number, z: number, heading = 0, speed = 0): Pedestrian => ({
  id: 1,
  active: true,
  x,
  z,
  heading,
  speed,
  state: "idle",
  gesture: "none",
  gestureTime: 0,
  stride: 0,
  look: 0,
});

test("people on the path are seen ahead, behind, around bends and stepping in", () => {
  const spec = VEHICLE_SPECS.hatchback;
  const body = { ...still(), speed: 10 };
  assert.ok(Math.abs(pathToPerson(body, spec, person(0, 12), 1) - (12 - 1.95 - 0.3)) < 1e-9);
  assert.equal(pathToPerson(body, spec, person(4, 12), 1), Infinity);
  assert.equal(pathToPerson(body, spec, person(0, 12), -1), Infinity);
  assert.ok(pathToPerson(body, spec, person(0, -6), -1) < 5);
  assert.ok(pathToPerson(body, spec, person(3, 12, -Math.PI / 2, 1.5), 1) < 12);
  // On a 10 m left-hand bend the path passes near (10, 10) and misses (0, 14).
  const bend = { ...body, steer: Math.atan((spec.length * 0.62) / 10) };
  assert.ok(pathToPerson(bend, spec, person(10, 10), 1) < 16);
  assert.equal(pathToPerson(bend, spec, person(0, 14), 1), Infinity);
});
