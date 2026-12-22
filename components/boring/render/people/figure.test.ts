import assert from "node:assert/strict";
import { test } from "node:test";
import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { Figure } from "./figure";
import { REST, Skeleton, type Bone } from "./skeleton";

const HZ = 60;
const HEEL: Vec3 = [0.09, 0, -0.06];
const BALL: Vec3 = [0.09, 0, 0.12];

/** Moves someone straight ahead and hands every settled frame to `check`. */
const travel = (speed: number, check: (skeleton: Skeleton, ahead: number) => void) => {
  const figure = new Figure(1);
  const skeleton = new Skeleton();
  for (let frame = 0; frame < 4 * HZ; frame += 1) {
    const stride = (frame * speed) / HZ;
    const walker = { heading: 0, speed, stride, gesture: "none" as const, gestureTime: 0 };
    figure.walk(skeleton, walker, 1 / HZ, false);
    if (frame > HZ) check(skeleton, stride);
  }
};

const soles = (skeleton: Skeleton) =>
  (["footL", "footR"] as Bone[]).flatMap((foot) =>
    [HEEL, BALL].map(([x, y, z]) =>
      skeleton.carry(foot, new THREE.Vector3(foot === "footL" ? x : -x, y, z))
    )
  );

[1.3, 2, 5.5, 9].forEach((speed) => {
  test(`feet stay put on the ground at ${speed} m/s`, () => {
    let before: { y: number; z: number }[] = [];
    let slid = 0;
    let touches = 0;
    travel(speed, (skeleton, ahead) => {
      const now = soles(skeleton).map(({ y, z }) => ({ y, z: z + ahead }));
      now.forEach(({ y, z }, i) => {
        assert.ok(y > -0.02, `sole ${y.toFixed(3)} m under the ground`);
        if (!before[i] || y > 0.004 || before[i].y > 0.004) return;
        slid += Math.abs(z - before[i].z) * HZ;
        touches += 1;
      });
      before = now;
    });
    assert.ok(touches > 20);
    assert.ok(slid / touches < 0.03 * speed, `slides at ${(slid / touches).toFixed(3)} m/s`);
  });
});

test("standing still keeps both feet flat", () => {
  travel(0, (skeleton) => soles(skeleton).forEach(({ y }) => assert.ok(Math.abs(y) < 0.002)));
});

test("the head tops out near 1.74 m", () => {
  travel(0, (skeleton) => {
    const crown = skeleton.carry("head", new THREE.Vector3(0, 1.745, REST.head[2]));
    assert.ok(crown.y > 1.7 && crown.y < 1.77);
  });
});
