import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

import { SUN } from "./sun";
import { detailAt, view } from "./view";

/** Looks along +Z from eye height at the origin, with a shadow map over everything nearby. */
const look = (shadows: boolean) => {
  const camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.1, 500);
  camera.position.set(0, 2, 0);
  camera.lookAt(0, 2, 10);
  camera.updateMatrixWorld();
  const sun = new THREE.DirectionalLight();
  sun.position.copy(SUN).multiplyScalar(95);
  Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35, far: 190 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.updateMatrixWorld();
  sun.shadow.updateMatrices(sun);
  view.set(camera, shadows ? sun.shadow.getFrustum() : null);
};

test("only what is on screen is shown", () => {
  look(true);
  assert.ok(view.shows(0, 0, 12, 1.8, 0.5));
  assert.ok(!view.shows(0, 0, -6, 1.8, 0.5));
  assert.ok(!view.shows(30, 0, 5, 1.8, 0.5));
});

test("something off screen still casts a shadow that reaches into view", () => {
  look(true);
  // The sun is to the front right (-X), so shadows run left and back.
  const [x, z] = [-10, 12];
  assert.ok(!view.shows(x - 4, 0, z - 4, 4, 0.5));
  assert.ok(view.casts(x - 4, 0, z - 4, 4, 0.5));
  assert.ok(!view.casts(0, 0, -20, 1.8, 0.5), "behind the camera, shadow and all");
  assert.ok(!view.casts(60, 0, 60, 1.8, 0.5), "outside the shadow map");
  look(false);
  assert.ok(!view.casts(0, 0, 12, 1.8, 0.5), "without a shadow map");
});

test("models get simpler with distance and do not flicker at the borders", () => {
  assert.equal(detailAt(10, "far"), "full");
  assert.equal(detailAt(30, "full"), "low");
  assert.equal(detailAt(80, "full"), "far");
  [19, 41].forEach((border) => {
    (["full", "low", "far"] as const).forEach((before) => {
      const settled = detailAt(border, before);
      assert.equal(detailAt(border + 0.5, settled), settled);
      assert.equal(detailAt(border - 0.5, settled), settled);
    });
  });
});

test("a vehicle the camera is inside, or touching, is in the way", () => {
  look(false);
  const auto = [1.3, 1.8, 2.7] as const;
  assert.ok(view.blockedBy(0, 1, 0, ...auto));
  assert.ok(view.blockedBy(0, -2, 0, ...auto), "right behind");
  assert.ok(!view.blockedBy(0, 4, 0, ...auto), "further ahead");
  assert.ok(!view.blockedBy(2, 0, 0, ...auto), "alongside");
  assert.ok(view.blockedBy(2, 0, Math.PI / 2, ...auto), "across the road");
});
