import assert from "node:assert/strict";
import test from "node:test";

import { CameraRig, type CameraTarget } from "./camera-rig";

const target = (over: Partial<CameraTarget> = {}): CameraTarget => ({
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  driving: true,
  ...over,
});

const distanceOf = ({ position, lookAt }: ReturnType<CameraRig["update"]>) =>
  Math.hypot(position[0] - lookAt[0], position[1] - lookAt[1], position[2] - lookAt[2]);

const run = (rig: CameraRig, seconds: number, at: (t: number) => CameraTarget, fps = 60) => {
  for (let i = 1; i < seconds * fps; i += 1) rig.update(1 / fps, at(i / fps));
  return structuredClone(rig.update(1 / fps, at(seconds)));
};

test("looks along the yaw from above, further from a vehicle than from a walker", () => {
  [
    { driving: true, distance: 34 },
    { driving: false, distance: 24 },
  ].forEach(({ driving, distance }) => {
    const rig = new CameraRig({ reducedMotion: false });
    rig.snap(target({ driving }));
    const pose = rig.update(1 / 60, target({ driving }));
    assert.ok(Math.abs(distanceOf(pose) - distance) < 0.01);
    assert.ok(pose.position[2] < pose.lookAt[2], "yaw 0 looks towards +Z");
    const pitch = Math.asin((pose.position[1] - pose.lookAt[1]) / distance) * (180 / Math.PI);
    assert.ok(pitch >= 52 && pitch <= 57, `${pitch}`);
  });
});

test("speed adds look-ahead, distance and field of view, except with reduced motion", () => {
  const straight = (t: number) => target({ z: 25 * t, speed: 25 });
  const lively = run(new CameraRig({ reducedMotion: false }), 6, straight);
  assert.ok(Math.abs(lively.lookAt[2] - 150 - 7) < 0.05, `${lively.lookAt[2]}`);
  assert.ok(Math.abs(distanceOf(lively) - 39) < 0.05);
  assert.ok(Math.abs(lively.fov - 41) < 0.05);
  const calm = run(new CameraRig({ reducedMotion: true }), 6, straight);
  assert.ok(Math.abs(calm.lookAt[2] - 157) < 0.05);
  assert.ok(Math.abs(distanceOf(calm) - 34) < 0.05);
  assert.equal(calm.fov, 38);
});

test("a sideways jump closes by half every 140 ms, slower with reduced motion", () => {
  const after = (reducedMotion: boolean) => {
    const rig = new CameraRig({ reducedMotion });
    rig.snap(target());
    // The jump itself is one very short frame.
    rig.update(1e-6, target({ x: 10 }));
    return run(rig, 0.14, () => target({ x: 10 })).lookAt[0];
  };
  assert.ok(Math.abs(after(false) - 5) < 0.4, `${after(false)}`);
  assert.ok(after(true) < 3.5);
});

test("the same drive looks the same at 30, 60 and 120 frames per second", () => {
  const weave = (t: number) => {
    const heading = Math.sin(t) * 1.2;
    return target({ x: 12 * Math.sin(t), z: 14 * t, heading, speed: 16 });
  };
  const [slow, normal, fast] = [30, 60, 120].map((fps) =>
    run(new CameraRig({ reducedMotion: false }), 5, weave, fps)
  );
  [slow, fast].forEach((pose) => {
    pose.position.forEach((value, i) => assert.ok(Math.abs(value - normal.position[i]) < 0.2));
    pose.lookAt.forEach((value, i) => assert.ok(Math.abs(value - normal.lookAt[i]) < 0.2));
  });
});

test("yaw swings behind a moving vehicle, slower at low speed, and holds in reverse", () => {
  const after = (speed: number) => {
    const rig = new CameraRig({ reducedMotion: false });
    rig.snap(target());
    run(rig, 1, () => target({ heading: 1, speed }));
    return rig.yaw;
  };
  assert.ok(after(15) > 0.9);
  assert.ok(after(2) > 0.3 && after(2) < 0.75);
  assert.equal(after(0), 0);
  assert.equal(after(-5), 0);
});

test("on foot the view stays put, turns in 45° steps, and drifts gently on a long run", () => {
  const rig = new CameraRig({ reducedMotion: false });
  const walker = (heading: number, speed: number) => target({ driving: false, heading, speed });
  rig.snap(walker(0, 0));
  run(rig, 3, () => walker(2, 2.2));
  assert.equal(rig.yaw, 0);
  rig.rotate(1);
  run(rig, 2, () => walker(2, 0));
  assert.ok(Math.abs(rig.yaw + Math.PI / 4) < 0.001, "right turns lower the yaw");
  rig.rotate(-1);
  run(rig, 5, () => walker(0, 0));
  assert.ok(Math.abs(rig.yaw) < 0.001);
  run(rig, 4, () => walker(0.6, 5.5));
  assert.ok(rig.yaw > 0.1 && rig.yaw < 0.4, `${rig.yaw}`);
  const before = rig.yaw;
  run(rig, 4, () => walker(rig.yaw + Math.PI, 5.5));
  assert.equal(rig.yaw, before, "running towards the camera must not spin it");
});

test("a manual rotation while driving eases back after a few seconds", () => {
  const rig = new CameraRig({ reducedMotion: false });
  rig.snap(target());
  rig.rotate(-1);
  run(rig, 2, () => target({ speed: 10 }));
  assert.ok(Math.abs(rig.yaw - Math.PI / 4) < 0.01);
  run(rig, 6, () => target({ speed: 10 }));
  assert.ok(Math.abs(rig.yaw) < 0.06);
});

test("boarding keeps the view and zoom steps are bounded", () => {
  const rig = new CameraRig({ reducedMotion: false });
  rig.snap(target({ driving: false }));
  rig.rotate(1);
  run(rig, 1, () => target({ driving: false }));
  const { yaw } = rig;
  rig.update(1 / 60, target());
  assert.ok(Math.abs(rig.yaw - yaw) < 0.01);
  for (let i = 0; i < 10; i += 1) rig.zoom(1);
  const close = distanceOf(run(rig, 4, () => target()));
  assert.ok(Math.abs(close - 34 * 0.7) < 0.1);
  for (let i = 0; i < 10; i += 1) rig.zoom(-1);
  assert.ok(distanceOf(run(rig, 4, () => target())) > 45);
});
