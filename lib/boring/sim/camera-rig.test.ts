import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { CameraPose } from "lib/boring/contract";
import type { WorldData } from "lib/boring/map/world-types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import { LANDMARK_SOLIDS, World } from "lib/boring/world/world";

import { CameraRig, type CameraTarget } from "./camera-rig";

const DEGREES = Math.PI / 180;
const world = new World(
  JSON.parse(readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8")) as WorldData
);
/** The same place with nothing built on it. */
const open = new World({ ...world.data, roads: [], nodes: [], landmarks: [], closures: [] });

const target = (over: Partial<CameraTarget> = {}): CameraTarget => ({
  x: -300,
  z: 0,
  heading: 0,
  speed: 0,
  driving: true,
  ...over,
});
const walker = (over: Partial<CameraTarget> = {}) => target({ driving: false, ...over });

const create = (reducedMotion = false, on = open) => new CameraRig({ world: on, reducedMotion });
const distanceOf = ({ position, lookAt }: CameraPose) =>
  Math.hypot(position[0] - lookAt[0], position[1] - lookAt[1], position[2] - lookAt[2]);
const pitchOf = (pose: CameraPose) =>
  Math.asin((pose.position[1] - pose.lookAt[1]) / distanceOf(pose)) / DEGREES;
const near = (value: number, wanted: number, within: number) =>
  assert.ok(Math.abs(value - wanted) < within, `${value} is not ${wanted}`);

const run = (rig: CameraRig, seconds: number, at: (t: number) => CameraTarget, fps = 60) => {
  for (let i = 1; i < seconds * fps; i += 1) rig.update(1 / fps, at(i / fps));
  return structuredClone(rig.update(1 / fps, at(seconds)));
};

test("sits behind the shoulder on foot and centred behind a vehicle", () => {
  const foot = structuredClone(create().update(1 / 60, walker()));
  near(distanceOf(foot), 3.6, 0.01);
  near(pitchOf(foot), 10, 0.01);
  assert.equal(foot.lookAt[1], 1.55);
  near(foot.lookAt[0], -300.45, 0.001);
  assert.ok(foot.position[2] < foot.lookAt[2], "yaw 0 looks towards +Z");
  assert.deepEqual([foot.fov, foot.playerFade], [58, 1]);
  const car = create().update(1 / 60, target());
  near(distanceOf(car), 6.5, 0.01);
  near(pitchOf(car), 9, 0.01);
  near(car.lookAt[0], -300, 0.001);
  assert.equal(car.fov, 60);
});

test("looking turns right and down, within limits, and stays where it was put", () => {
  const rig = create();
  rig.snap(walker());
  rig.look(0.5, 0.2);
  const pose = run(rig, 2, () => walker());
  near(rig.yaw, -0.5, 1e-9);
  near(pitchOf(pose), 10 + 0.2 / DEGREES, 0.01);
  rig.look(0, 9);
  near(pitchOf(run(rig, 0.1, () => walker())), 50, 0.01);
  rig.look(0, -9);
  const low = run(rig, 0.1, () => walker());
  near(pitchOf(low), -15, 0.01);
  assert.ok(low.position[1] > 0.3);
});

test("on foot the view comes round behind a runner, but never spins", () => {
  const rig = create();
  rig.snap(walker());
  rig.look(0.8, 0);
  run(rig, 2.4, () => walker({ speed: 5.5 }));
  near(rig.yaw, -0.8, 1e-9);
  run(rig, 4, () => walker({ speed: 5.5 }));
  near(rig.yaw, 0, 0.02);
  [Math.PI / 2, Math.PI].forEach((away) => {
    const before = rig.yaw;
    run(rig, 4, () => walker({ speed: 5.5, heading: before + away }));
    near(rig.yaw, before, 1e-6);
  });
  const still = rig.yaw;
  run(rig, 4, () => walker({ heading: 1 }));
  near(rig.yaw, still, 1e-9);
});

test("a driver's view follows the heading by half every quarter second", () => {
  const rig = create();
  rig.snap(target());
  run(rig, 0.25, () => target({ heading: 1, speed: 10 }));
  near(rig.yaw, 0.5, 0.02);
});

test("free look while driving returns after a second and a half, and C looks back", () => {
  const rig = create();
  rig.snap(target());
  rig.look(-0.9, 0.2);
  run(rig, 1.4, () => target({ speed: 10 }));
  near(rig.yaw, 0.9, 1e-6);
  run(rig, 2, () => target({ speed: 10 }));
  near(rig.yaw, 0, 0.02);
  rig.lookBack = true;
  const back = rig.update(1 / 60, target({ speed: 10 }));
  assert.ok(back.position[2] > back.lookAt[2] + 6);
  rig.lookBack = false;
  rig.update(1 / 60, target({ speed: 10 }));
  near(rig.yaw, 0, 0.02);
});

test("speed opens the view, except with reduced motion", () => {
  const sprint = (t: number) => walker({ z: 9 * t - 20, speed: 9 });
  const drive = (t: number) => target({ z: 24 * t - 60, speed: 24 });
  near(run(create(), 3, sprint).fov, 64, 0.05);
  near(run(create(), 3, drive).fov, 70, 0.05);
  assert.equal(run(create(true), 3, sprint).fov, 58);
  assert.equal(run(create(true), 3, drive).fov, 60);
});

test("the same drive looks the same at 30, 60 and 120 frames per second", () => {
  const weave = (t: number) =>
    target({ x: 12 * Math.sin(t) - 300, z: 14 * t, heading: Math.sin(t) * 1.2, speed: 16 });
  const [slow, normal, fast] = [30, 60, 120].map((fps) => run(create(), 5, weave, fps));
  [slow, fast].forEach((pose) => {
    pose.position.forEach((value, i) => near(value, normal.position[i], 0.25));
    pose.lookAt.forEach((value, i) => near(value, normal.lookAt[i], 0.05));
  });
});

test("boarding keeps the view and then comes round behind the vehicle", () => {
  const rig = create();
  rig.snap(walker({ heading: 1 }));
  rig.update(1 / 60, target());
  near(rig.yaw, 1, 0.06);
  const pose = run(rig, 2, () => target());
  near(rig.yaw, 0, 0.01);
  near(distanceOf(pose), 6.5, 0.01);
});

test("a teleport cuts to behind the player", () => {
  const rig = create();
  rig.snap(walker());
  rig.look(2, 0);
  const pose = rig.update(1 / 60, walker({ x: -250, heading: 1 }));
  assert.equal(rig.yaw, 1);
  near(Math.hypot(pose.lookAt[0] + 250, pose.lookAt[2]), 0.45, 0.001);
});

test("a scripted shot plays, holds nothing up and lands behind the player", () => {
  const rig = create();
  rig.snap(walker());
  const resting = structuredClone(rig.update(1 / 60, walker()));
  rig.cut({ from: [0, 40, 0], to: [-300, 10, -10], lookAt: [-300, 1, 0], seconds: 2 });
  assert.ok(rig.cutting);
  near(rig.update(1 / 60, walker()).position[1], 40, 0.1);
  near(run(rig, 2 - 1 / 60, () => walker()).position[1], 10, 0.1);
  const landed = run(rig, 1, () => walker());
  assert.ok(!rig.cutting);
  landed.position.forEach((value, i) => near(value, resting.position[i], 1e-6));
  rig.cut({ from: [0, 40, 0], to: [0, 40, 0], lookAt: [0, 0, 0], seconds: 60 });
  run(rig, 0.5, () => walker());
  rig.cut(null);
  run(rig, 1, () => walker());
  assert.ok(!rig.cutting);
});

const solids = [
  ...world.buildings,
  ...world.data.landmarks.flatMap(({ id, p, heading }) =>
    LANDMARK_SOLIDS[id] ? [{ x: p[0], z: p[1], heading, ...LANDMARK_SOLIDS[id] }] : []
  ),
];

const insideSolid = ([x, y, z]: readonly number[]) =>
  solids.some((b) => {
    const u = (x - b.x) * Math.cos(b.heading) - (z - b.z) * Math.sin(b.heading);
    const v = (x - b.x) * Math.sin(b.heading) + (z - b.z) * Math.cos(b.heading);
    return y < b.height && Math.abs(u) < b.width / 2 && Math.abs(v) < b.depth / 2;
  });

test("the camera is never inside a building", () => {
  const random = createSeededRandom("camera");
  const rig = create(false, world);
  let pressed = 0;
  for (let i = 0; i < 500; i += 1) {
    // Close to a random wall, where it is hardest.
    const wall = world.buildings[Math.floor(random() * world.buildings.length)];
    const angle = random() * Math.PI * 2;
    const reach = Math.hypot(wall.width, wall.depth) * (0.4 + random() * 0.4);
    const at = world.resolveCircle(
      wall.x + Math.sin(angle) * reach,
      wall.z + Math.cos(angle) * reach,
      0.35
    );
    if (!world.isClear(at.x, at.z, 0.34)) continue;
    const pose = { x: at.x, z: at.z, heading: random() * 7, driving: random() < 0.5 };
    rig.snap({ ...pose, speed: 0 });
    for (let frame = 0; frame < 20; frame += 1) {
      if (frame % 5 === 0) rig.look(random() * 2 - 1, random() - 0.5);
      const { position, lookAt, playerFade } = rig.update(1 / 60, { ...pose, speed: 0 });
      assert.ok(!insideSolid(position), `in a building near ${at.x}, ${at.z}`);
      if (playerFade < 1) pressed += 1;
      // Closer than that the view is from the eyes, and there is nobody to hide.
      if (playerFade > 0) {
        assert.equal(world.raycast(lookAt, position), 1, "a wall hides the player");
      }
    }
  }
  assert.ok(pressed > 100, `only pressed ${pressed} times`);
});

test("pulls in at once at a wall and eases out over a quarter second", () => {
  const wall = world.buildings.find(({ x, z, depth, heading }) => {
    const front = depth / 2 + 3;
    return world.isClear(x + Math.sin(heading) * front, z + Math.cos(heading) * front, 2.5);
  })!;
  const front = wall.depth / 2 + 1;
  const at = walker({
    x: wall.x + Math.sin(wall.heading) * front,
    z: wall.z + Math.cos(wall.heading) * front,
    heading: wall.heading + Math.PI,
  });
  const rig = create(false, world);
  rig.snap(at);
  near(distanceOf(rig.update(1 / 60, at)), 3.6, 0.01);
  rig.look(Math.PI, 0);
  assert.ok(distanceOf(rig.update(1 / 60, at)) < 1);
  rig.look(Math.PI, 0);
  assert.ok(distanceOf(rig.update(1 / 60, at)) < 1.6);
  const after = distanceOf(run(rig, 0.25, () => at));
  assert.ok(after > 3 && after < 3.6, `${after}`);
});
