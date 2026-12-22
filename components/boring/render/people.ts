import * as THREE from "three";

import { PEDESTRIAN_POOL_SIZE } from "lib/boring/sim/pedestrians";
import type { Gesture, Pedestrian, Player } from "lib/boring/sim/types";

import { FigureBatch, figureMaterial } from "./people/figure";
import {
  ARYAN,
  BODY,
  forearmGeometry,
  keyGeometry,
  legGeometry,
  lookOf,
  OUTFITS,
  palmsGeometry,
  phoneGeometry,
  upperArmGeometry,
  type Look,
  type OutfitId,
} from "./people/wardrobe";
import { PALETTE } from "./toon";

export type PeopleHandle = {
  group: THREE.Group;
  update(
    pedestrians: readonly Pedestrian[],
    player: Player,
    dt: number,
    reducedMotion: boolean
  ): void;
  dispose(): void;
};

export type PeopleOptions = {
  shadows: boolean;
  /** Ground height under a point. Without it people stand on the sidewalk unless crossing. */
  groundHeight?: (x: number, z: number) => number;
};

const ROAD_Y = 0.05;
const WALK_Y = 0.18;
const SCALE = 1.06;
const DRAW_DISTANCE = 120;
const STEP_LENGTH = 0.72;

type Walker = Pick<
  Pedestrian,
  "x" | "z" | "heading" | "speed" | "gesture" | "gestureTime" | "stride"
>;

/** Smoothed pose, so that gestures melt into each other. Hands are in body space. */
type Pose = {
  value: number;
  look: Look;
  fresh: boolean;
  y: number;
  swing: number;
  bow: number;
  left: THREE.Vector3;
  right: THREE.Vector3;
};

const createPose = (look: Look): Pose => ({
  value: -1,
  look,
  fresh: true,
  y: WALK_Y,
  swing: 0,
  bow: 0,
  left: new THREE.Vector3(),
  right: new THREE.Vector3(),
});

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

export const createPeople = ({ shadows, groundHeight }: PeopleOptions): PeopleHandle => {
  const group = new THREE.Group();
  group.name = "people";
  const material = figureMaterial();
  const capacity = PEDESTRIAN_POOL_SIZE + 1;
  const batch = (geometry: THREE.BufferGeometry, count: number, cast = shadows) => {
    const created = new FigureBatch(geometry, material, count, cast);
    group.add(created.mesh);
    return created;
  };
  const bodies = {} as Record<OutfitId, FigureBatch>;
  (Object.keys(OUTFITS) as OutfitId[]).forEach((id) => {
    bodies[id] = batch(OUTFITS[id](), id === "aryan" ? 1 : capacity);
  });
  const legs = batch(legGeometry(), capacity * 2);
  const upperArms = batch(upperArmGeometry(), capacity * 2);
  const forearms = batch(forearmGeometry(), capacity * 2);
  const phones = batch(phoneGeometry(), capacity, false);
  const keys = batch(keyGeometry(), 4, false);
  const palms = batch(palmsGeometry(), capacity, false);
  const batches = [...Object.values(bodies), legs, upperArms, forearms, phones, keys, palms];

  const flat = {
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  };
  const shade = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.34, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.ink, opacity: shadows ? 0.2 : 0.34, ...flat }),
    capacity
  );
  shade.frustumCulled = false;
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.56, 0.72, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: PALETTE.mustard, opacity: 0.85, ...flat })
  );
  ring.renderOrder = 1;
  group.add(shade, ring);

  const poses = Array.from({ length: PEDESTRIAN_POOL_SIZE }, () => createPose(ARYAN));
  const playerPose = createPose(ARYAN);
  let clock = 0;

  const root = new THREE.Matrix4();
  const body = new THREE.Matrix4();
  const part = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const turn = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const size = new THREE.Vector3();
  const goalLeft = new THREE.Vector3();
  const goalRight = new THREE.Vector3();
  const shoulder = new THREE.Vector3();
  const elbow = new THREE.Vector3();
  const along = new THREE.Vector3();
  const out = new THREE.Vector3();
  const euler = new THREE.Euler();

  /** Where the hands want to be, and how far the body leans, for a gesture. */
  const aim = (gesture: Gesture, time: number, swing: number, run: number, calm: boolean) => {
    const reach = swing * (0.24 + run * 0.1);
    goalLeft.set(0.3, 0.76 + run * 0.2 + Math.abs(reach) * 0.15, 0.05 - reach + run * 0.12);
    goalRight.set(-0.3, 0.76 + run * 0.2 + Math.abs(reach) * 0.15, 0.05 + reach + run * 0.12);
    const beat = calm ? 0 : 1;
    switch (gesture) {
      case "namaste":
        goalLeft.set(0.045, 1.13, 0.31);
        goalRight.set(-0.045, 1.13, 0.31);
        // One slow bow and back up.
        return 0.24 * Math.sin(Math.min(1, time / 1.5) * Math.PI);
      case "wave":
        goalRight.set(-0.38 - Math.sin(time * 9) * 0.1 * beat, 1.58, 0.1);
        return 0;
      case "phone":
        goalRight.set(-0.07, 1.2, 0.34);
        return 0.07;
      case "chat":
        goalRight.set(-0.24, 1.02 + Math.sin(time * 3.1) * 0.08 * beat, 0.3);
        goalLeft.set(0.24, 0.94 + Math.max(0, Math.sin(time * 1.7 + 1)) * 0.14 * beat, 0.24);
        return 0.02;
      case "look":
        goalLeft.set(0.05, 0.84, -0.24);
        goalRight.set(-0.05, 0.84, -0.24);
        return -0.05;
      case "keys":
        goalRight.set(-0.13, 1.1, 0.47);
        return 0.08;
      default:
        return run * 0.16;
    }
  };

  /** Two-bone arm: the elbow falls down, back and outwards from the line to the hand. */
  const drawArm = (side: 1 | -1, hand: THREE.Vector3, look: Look) => {
    shoulder.set(side * BODY.shoulder.x, BODY.shoulder.y, 0);
    along.subVectors(hand, shoulder);
    const { upperArm, forearm } = BODY;
    const gap = Math.min(along.length(), upperArm + forearm - 0.005);
    along.normalize();
    const toElbow = (upperArm ** 2 - forearm ** 2 + gap ** 2) / (2 * gap);
    // Elbows only spread when the hands come together.
    const spread = 0.2 + 0.6 * Math.max(0, 1 - Math.abs(hand.x) / 0.2);
    out.set(side * spread, -0.8, -0.35);
    out.addScaledVector(along, -out.dot(along)).normalize();
    const bend = Math.sqrt(Math.max(0, upperArm ** 2 - toElbow ** 2));
    elbow.copy(shoulder).addScaledVector(along, toElbow).addScaledVector(out, bend);
    out.subVectors(elbow, shoulder).normalize();
    part.compose(shoulder, quaternion.setFromUnitVectors(DOWN, out), ONE).premultiply(body);
    upperArms.push(part, look.arms);
    position.copy(shoulder).addScaledVector(along, gap);
    out.subVectors(position, elbow).normalize();
    part.compose(elbow, quaternion.setFromUnitVectors(DOWN, out), ONE).premultiply(body);
    forearms.push(part, look.arms);
  };

  const drawProp = (batchOf: FigureBatch, hand: THREE.Vector3, look: Look, tilt: number) => {
    quaternion.setFromEuler(euler.set(tilt, 0, 0));
    part.compose(position.copy(hand), quaternion, ONE).premultiply(body);
    batchOf.push(part, look.body);
  };

  const drawPerson = (person: Walker, pose: Pose, ground: number, dt: number, calm: boolean) => {
    const { look } = pose;
    const { gesture } = person;
    const ease = pose.fresh ? 1 : 1 - Math.exp(-dt * 11);
    pose.fresh = false;
    const run = Math.max(0, Math.min(1, (person.speed - 2.4) / 2));
    const effort = Math.min(1, person.speed / 1.1) * look.step;
    pose.y += (ground - pose.y) * ease;
    pose.swing += (effort - pose.swing) * ease;
    const phase = (person.stride / (STEP_LENGTH * (1 + run * 0.5))) * Math.PI;
    const swing = Math.sin(phase) * pose.swing;
    const bow = aim(gesture, person.gestureTime, swing, run, calm);
    pose.bow += (bow - pose.bow) * ease;
    pose.left.lerp(goalLeft, ease);
    pose.right.lerp(goalRight, ease);

    const bob = calm ? 0 : Math.abs(Math.cos(phase)) * 0.035 * pose.swing;
    turn.setFromAxisAngle(UP, person.heading);
    size.setScalar(SCALE * look.height);
    root.compose(position.set(person.x, pose.y, person.z), turn, size);
    // Lean from the hips.
    const sway = calm ? 0 : swing * 0.045;
    part.makeRotationFromEuler(euler.set(pose.bow, swing * 0.12, sway));
    part.setPosition(0, BODY.hip.y + bob, 0);
    body.multiplyMatrices(root, part);
    part.makeTranslation(0, -BODY.hip.y, 0);
    body.multiply(part);
    bodies[look.outfit].push(body, look.body);

    [1, -1].forEach((side) => {
      const angle = -side * swing * (0.6 + run * 0.35);
      quaternion.setFromEuler(euler.set(angle, 0, 0));
      position.set(side * BODY.hip.x, BODY.hip.y + bob * 0.5, 0);
      part.compose(position, quaternion, ONE).premultiply(root);
      legs.push(part, look.legs);
    });
    drawArm(1, pose.left, look);
    drawArm(-1, pose.right, look);
    if (gesture === "phone") drawProp(phones, pose.right, look, -0.75);
    if (gesture === "namaste" && pose.left.x - pose.right.x < 0.16) {
      drawProp(palms, goalLeft.set(0, pose.left.y, pose.left.z + 0.02), look, 0);
    }
    if (gesture === "keys") drawProp(keys, pose.right, look, -0.35);

    root.compose(position.set(person.x, pose.y + 0.012, person.z), turn, size);
    shade.setMatrixAt(shade.count, root);
    shade.count += 1;
  };

  return {
    group,
    update(pedestrians, player, dt, reducedMotion) {
      clock += dt;
      batches.forEach((one) => one.begin());
      shade.count = 0;
      pedestrians.forEach((person, i) => {
        const pose = poses[i];
        if (!person.active) {
          pose.fresh = true;
          return;
        }
        if (Math.hypot(person.x - player.x, person.z - player.z) > DRAW_DISTANCE) return;
        if (pose.value !== person.look) {
          pose.value = person.look;
          pose.look = lookOf(person.look);
          pose.fresh = true;
        }
        const usual = person.state === "cross" ? ROAD_Y : WALK_Y;
        drawPerson(person, pose, groundHeight?.(person.x, person.z) ?? usual, dt, reducedMotion);
      });

      const boarding = player.mode === "entering-vehicle" || player.mode === "exiting-vehicle";
      const shown = !player.vehicle || boarding;
      ring.visible = shown;
      if (shown) {
        const ground = groundHeight?.(player.x, player.z) ?? WALK_Y;
        drawPerson(player, playerPose, ground, dt, reducedMotion);
        const pulse = reducedMotion ? 1 : 1 + Math.sin(clock * 2.6) * 0.05;
        ring.position.set(player.x, playerPose.y + 0.02, player.z);
        ring.scale.setScalar(pulse);
      } else playerPose.fresh = true;

      batches.forEach((one) => one.end());
      shade.visible = shade.count > 0;
      shade.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      batches.forEach((one) => one.dispose());
      material.dispose();
      [shade, ring].forEach((mesh) => {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
      });
      shade.dispose();
      group.clear();
    },
  };
};
