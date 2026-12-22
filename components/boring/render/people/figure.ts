import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";
import type { Gesture } from "lib/boring/sim/types";
import { angleDelta } from "lib/boring/world/geometry";

import { SIDES } from "./anatomy";
import { smooth } from "./body-builder";
import { ANKLE, createFoot, createGait, gaitAt, hipCeiling, stepFoot } from "./gait";
import { boneIndex, createBend, limb, reach, type Side, type Skeleton } from "./skeleton";

/** What the picture needs to know about someone on foot. */
export type Walker = {
  heading: number;
  speed: number;
  stride: number;
  gesture: Gesture;
  gestureTime: number;
};

/** Points in a vehicle's space that a seated person touches. Index 0 is the left. */
export type Seat = {
  hips: Vec3;
  lean: number;
  hands: [Vec3, Vec3];
  /** Ankles. */
  feet: [Vec3, Vec3];
  /** How far the knees fall outwards. */
  spread: number;
};

const TURN = Math.PI * 2;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const IDENTITY = new THREE.Quaternion();
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const other = (side: Side) => (side > 0 ? 0 : 1);

const euler = new THREE.Euler();
const turned = (out: THREE.Quaternion, x: number, y: number, z: number) =>
  out.setFromEuler(euler.set(x, y, z, "YXZ"));

/** Where a gesture wants a hand, in chest space, and how the hand is held. */
type HandGoal = {
  weight: number;
  wrist: THREE.Vector3;
  pole: THREE.Vector3;
  turn: THREE.Quaternion;
  curl: number;
};
const createGoal = (): HandGoal => ({
  weight: 0,
  wrist: new THREE.Vector3(),
  pole: new THREE.Vector3(0, -1, -0.4),
  turn: new THREE.Quaternion(),
  curl: 0.3,
});

const xAxis = new THREE.Vector3();
const yAxis = new THREE.Vector3();
const zAxis = new THREE.Vector3();
const basis = new THREE.Matrix4();
/** Turns a hand so that its fingers and its palm point the given ways. */
const holdHand = (out: THREE.Quaternion, side: Side, fingers: Vec3, palm: Vec3) => {
  yAxis
    .set(...fingers)
    .negate()
    .normalize();
  xAxis.set(...palm).multiplyScalar(-side);
  xAxis.addScaledVector(yAxis, -xAxis.dot(yAxis)).normalize();
  zAxis.crossVectors(xAxis, yAxis);
  return out.setFromRotationMatrix(basis.makeBasis(xAxis, yAxis, zAxis));
};

/** Moves one person: turns smoothed simulation state into a posed skeleton. */
export class Figure {
  private readonly gait = createGait();
  private readonly feet = [createFoot(), createFoot()];
  private readonly goals = [createGoal(), createGoal()];
  private readonly holds = [createGoal(), createGoal()];
  private fresh = true;
  private pace = 0;
  private moving = 0;
  private phase = 0;
  private shown = 0;
  private heading = 0;
  private tilt = 0;
  private surge = 0;
  private bow = 0;
  private gaze = 0;
  private clock: number;

  constructor(seed: number) {
    this.clock = seed * 7.3;
  }

  /** The next pose starts from scratch instead of blending. */
  reset() {
    this.fresh = true;
  }

  /** Poses someone on foot. `size` is their height over the model's, `short` their step length. */
  walk(skeleton: Skeleton, walker: Walker, dt: number, calm: boolean, size = 1, short = 1) {
    this.track(walker, dt, size, short);
    const { gait, moving, phase } = this;
    const { gesture, gestureTime } = walker;
    this.aim(gesture, gestureTime, calm, dt);
    const alive = calm ? 0 : 1;
    const still = 1 - moving;
    const breath = Math.sin(this.clock * 1.75) * alive;
    const shift = Math.sin(this.clock * 0.42) * alive * still;

    this.feet.forEach((foot, i) => {
      const side = SIDES[i];
      stepFoot(foot, gait, (((phase + i * 0.5) % 1) + 1) % 1);
      // Standing: feet apart, one a little ahead.
      foot.ankle.z = mix(side * 0.035, foot.ankle.z, moving);
      foot.ankle.y = mix(ANKLE, foot.ankle.y, moving);
      foot.ankle.x = side * mix(0.115, mix(0.075, 0.05, smooth(2, 9, this.pace)), moving);
      foot.pitch *= moving;
      foot.toes *= moving;
    });

    const cycle = phase * TURN;
    const crest = Math.cos(2 * (cycle - gait.crest * TURN));
    const settle = -0.012 * Math.abs(shift) - 0.004 * still;
    let hipsY = mix(0.902, gait.hips, moving) + gait.bob * crest * moving * alive + settle;
    // The hips ride over the standing foot and turn with the leading leg.
    const over = Math.cos(cycle - gait.duty * Math.PI);
    const sway = over * mix(0.018, 0.012, smooth(2, 6, this.pace)) * moving * alive;
    const hipsX = sway + shift * 0.03 + Math.sin(this.tilt) * 0.3;
    const lead = Math.cos(cycle);
    const twist = -lead * gait.twist * moving;
    const drop = (over * 0.045 * moving + shift * 0.045) * alive;
    this.feet.forEach((foot, i) => {
      if (!foot.planted) return;
      hipsY = Math.min(hipsY, hipCeiling(foot, foot.ankle.x - hipsX - SIDES[i] * 0.09));
    });

    const lean = gait.lean * moving + this.surge + this.bow;
    skeleton.at[0].set(hipsX, hipsY + 0.02, 0);
    turned(skeleton.turn[0], lean * 0.45, twist, drop - this.tilt * 0.6);
    skeleton.hang(
      "spine",
      "hips",
      turned(q, lean * 0.3, -twist * 0.7, -drop * 0.7 - this.tilt * 0.4)
    );
    const counter = -twist * (this.pace > 3 ? 1.1 : 0.9);
    skeleton.hang("chest", "spine", turned(q, lean * 0.25 - breath * 0.012, counter, -drop * 0.3));
    this.bag(skeleton, crest * moving * alive);
    this.head(skeleton, lean, still * alive, gesture, gestureTime);

    SIDES.forEach((side) => {
      const i = other(side);
      const foot = this.feet[i];
      this.leg(skeleton, side, foot.ankle, foot.pitch, foot.toes, 0.1 * side);
      const swing = -side * Math.cos(cycle - 0.25);
      const lag = -side * Math.cos(cycle - 0.55);
      this.arm(skeleton, side, {
        pitch: mix(0.04 + breath * 0.012, gait.arm + gait.swing * swing, moving),
        aside: mix(0.12, mix(0.1, 0.2, smooth(2, 5.5, this.pace)), moving) + breath * 0.008 * still,
        // Hands cross towards the middle in front and clear the hips behind.
        inward: mix(
          0.25,
          0.3 + 0.3 * swing * smooth(2, 5.5, this.pace) - 0.08 * smooth(2, 9, this.pace),
          moving
        ),
        bend: mix(0.24, gait.elbow + gait.pump * lag, moving),
        curl: mix(0.32, gait.curl, moving),
      });
    });
    skeleton.show("phone", gesture === "phone" && this.goals[1].weight > 0.4);
    skeleton.show("keys", gesture === "keys");
  }

  /** Poses someone in a seat. Hand and foot points may move from frame to frame. */
  sit(skeleton: Skeleton, seat: Seat, dt: number, look: number, calm: boolean) {
    this.clock += dt;
    const breath = calm ? 0 : Math.sin(this.clock * 1.75) * 0.012;
    skeleton.at[0].set(...seat.hips);
    turned(skeleton.turn[0], seat.lean * 0.3 - 0.12, 0, 0);
    skeleton.hang("spine", "hips", turned(q, seat.lean * 0.4 + 0.12, 0, 0));
    skeleton.hang("chest", "spine", turned(q, seat.lean * 0.3 + 0.06 - breath, 0, 0));
    skeleton.hang("bag", "chest");
    skeleton.hang("neck", "chest", turned(q, -seat.lean * 0.4 - 0.03, look * 0.4, 0));
    skeleton.hang("head", "neck", turned(q, -seat.lean * 0.4 - 0.03, look * 0.6, 0));
    SIDES.forEach((side) => {
      const i = other(side);
      this.leg(
        skeleton,
        side,
        point.set(...seat.feet[i]),
        0,
        0,
        side * (0.12 + seat.spread * 0.4),
        seat.spread
      );
      const upper = limb("upperArm", side);
      const lower = limb("forearm", side);
      skeleton.hang(upper, "chest");
      const from = skeleton.at[boneIndex[upper]];
      grip.set(...seat.hands[i]);
      // The wrist sits behind and above the grip.
      wrist.copy(grip).add(tmp.set(side * 0.012, 0.04, -0.075));
      reach(bend, "arm", from, wrist, pole.set(side * 0.75, -0.75, -0.25));
      skeleton.aim(upper, "chest", bend.upper);
      skeleton.aim(lower, upper, bend.lower);
      holdHand(q, side, [-side * 0.15, -0.35, 0.93], [-side * 0.1, -0.93, -0.35]);
      skeleton.aim(limb("hand", side), lower, q);
      skeleton.hang(limb("fingers", side), limb("hand", side), q.setFromAxisAngle(Z, -side * 1.35));
    });
    skeleton.show("phone", false);
    skeleton.show("keys", false);
    ["phone", "keys"].forEach((name) => skeleton.hang(name as "phone", "handR"));
  }

  /** Smooths speed, cadence, turning and acceleration. */
  private track(walker: Walker, dt: number, size: number, short: number) {
    this.clock += dt;
    if (this.fresh) {
      this.fresh = false;
      this.pace = walker.speed;
      this.moving = walker.speed > 0.15 ? 1 : 0;
      this.shown = walker.stride;
      this.heading = walker.heading;
      this.tilt = 0;
      this.surge = 0;
      this.bow = 0;
      this.holds.forEach((hold) => (hold.weight = 0));
    }
    if (dt <= 0) return;
    const before = this.pace;
    this.pace += (walker.speed - this.pace) * (1 - Math.exp(-dt * 9));
    const wants = smooth(0.1, 0.9, walker.speed);
    this.moving += (wants - this.moving) * (1 - Math.exp(-dt * 13));
    gaitAt(this.gait, this.pace / short);
    this.gait.step *= short;
    this.gait.land *= short;

    // Follows the simulation's distance, evened out between its steps.
    const from = this.shown;
    this.shown += walker.speed * dt;
    this.shown += (walker.stride - this.shown) * (1 - Math.exp(-dt * 10));
    if (Math.abs(walker.stride - this.shown) > 1.5) this.shown = walker.stride;
    const moved = Math.max(0, Math.min(1, this.shown - from));
    this.phase = (this.phase + moved / (2 * this.gait.step * size)) % 1;

    const rate = angleDelta(this.heading, walker.heading) / dt;
    this.heading = walker.heading;
    const cornering = Math.max(-1, Math.min(1, (rate * this.pace) / 26));
    this.tilt += (cornering * 0.24 - this.tilt) * (1 - Math.exp(-dt * 7));
    const push = Math.max(-1, Math.min(1, (this.pace - before) / dt / 16));
    this.surge += (push * 0.13 - this.surge) * (1 - Math.exp(-dt * 9));
  }

  /** Sets where each hand wants to be for a gesture and eases towards it. */
  private aim(gesture: Gesture, time: number, calm: boolean, dt: number) {
    const [left, right] = this.goals;
    left.weight = 0;
    right.weight = 0;
    const beat = calm ? 0 : 1;
    const place = (
      goal: HandGoal,
      side: Side,
      at: Vec3,
      elbow: Vec3,
      fingers: Vec3,
      palm: Vec3,
      curl: number
    ) => {
      goal.weight = 1;
      goal.wrist.set(...at);
      goal.pole.set(...elbow);
      holdHand(goal.turn, side, fingers, palm);
      goal.curl = curl;
    };
    let bow = 0;
    let gaze = 0;
    switch (gesture) {
      case "namaste":
        SIDES.forEach((side, i) =>
          place(
            this.goals[i],
            side,
            [side * 0.026, 1.2, 0.225],
            [side, -0.55, -0.1],
            [-side * 0.05, 0.93, 0.36],
            [-side, 0, 0],
            0.02
          )
        );
        // One slow bow and back up.
        bow = 0.3 * Math.sin(Math.min(1, time / 1.5) * Math.PI);
        break;
      case "wave": {
        const wag = Math.sin(time * 9) * beat;
        place(
          right,
          -1,
          [-0.36 - wag * 0.06, 1.58, 0.14],
          [-0.8, -0.6, -0.1],
          [-wag * 0.32, 1, 0.05],
          [0, 0, 1],
          0.08
        );
        break;
      }
      case "phone":
        place(
          right,
          -1,
          [-0.1, 1.16, 0.25],
          [-0.5, -0.85, -0.2],
          [0.15, 0.8, 0.5],
          [0.25, 0.45, -0.85],
          0.55
        );
        bow = 0.05;
        break;
      case "chat": {
        const talk = Math.sin(time * 3.1) * beat;
        const open = Math.max(0, Math.sin(time * 1.7 + 1)) * beat;
        place(
          right,
          -1,
          [-0.23, 1.1 + talk * 0.05, 0.25],
          [-0.5, -0.8, -0.4],
          [0.2, 0.3 + talk * 0.2, 0.9],
          [0.5, 0.8, 0],
          0.4
        );
        place(
          left,
          1,
          [0.23, 1.02 + open * 0.1, 0.22],
          [0.5, -0.8, -0.4],
          [-0.2, 0.25 + open * 0.3, 0.9],
          [-0.5, 0.8, 0],
          0.4
        );
        gaze = Math.sin(time * 0.8) * 0.12 * beat;
        break;
      }
      case "look":
        place(
          right,
          -1,
          [-0.05, 0.94, -0.2],
          [-0.7, -0.2, -0.6],
          [0.8, -0.55, 0.1],
          [0, 0.2, -1],
          0.7
        );
        place(
          left,
          1,
          [0.06, 0.97, -0.185],
          [0.7, -0.2, -0.6],
          [-0.8, -0.55, 0],
          [0, 0.2, -1],
          0.7
        );
        gaze = Math.sin(time * 0.9) * 0.55 * beat;
        break;
      case "keys":
        place(
          right,
          -1,
          [-0.15, 1.16, 0.4],
          [-0.4, -0.9, -0.2],
          [0.1, 0.1, 1],
          [0.2, -1, 0.1],
          1.1
        );
        bow = 0.06;
        break;
    }
    const ease = 1 - Math.exp(-dt * 9);
    this.bow += (bow - this.bow) * ease;
    this.gaze += (gaze - this.gaze) * ease;
    this.goals.forEach((goal, i) => {
      const hold = this.holds[i];
      // Coming from rest, the hand starts at its new place and only the weight eases in.
      const follow = hold.weight < 0.03 ? 1 : 1 - Math.exp(-dt * 14);
      if (goal.weight > 0) {
        hold.wrist.lerp(goal.wrist, follow);
        hold.pole.lerp(goal.pole, follow);
        hold.turn.slerp(goal.turn, follow);
        hold.curl += (goal.curl - hold.curl) * follow;
      }
      hold.weight += (goal.weight - hold.weight) * ease;
    });
  }

  /** The bag lags a little behind the chest. */
  private bag(skeleton: Skeleton, bounce: number) {
    const loose = smooth(1.5, 5, this.pace);
    skeleton.hang("bag", "chest", turned(q, -bounce * 0.05 * loose, 0, 0));
    skeleton.at[boneIndex["bag"]].y -= bounce * 0.012 * loose;
  }

  private head(skeleton: Skeleton, lean: number, idle: number, gesture: Gesture, time: number) {
    const drift = idle * (Math.sin(this.clock * 0.31) * 0.16 + Math.sin(this.clock * 0.83) * 0.05);
    const yaw = this.gaze + (gesture === "none" ? drift : 0) + this.tilt * 0.5;
    // Eyes stay on the horizon while the trunk leans, except for a bow or a phone.
    const down =
      gesture === "phone" ? 0.42 : gesture === "namaste" ? 0.2 * smooth(0, 0.4, time) : 0;
    const level = -(lean - this.bow) * 0.85 + down;
    skeleton.hang("neck", "chest", turned(q, level * 0.45, yaw * 0.4, 0));
    skeleton.hang("head", "neck", turned(q, level * 0.55, yaw * 0.6, this.tilt * 0.5));
  }

  private leg(
    skeleton: Skeleton,
    side: Side,
    ankle: THREE.Vector3,
    pitch: number,
    toes: number,
    outward: number,
    spread = 0
  ) {
    const thigh = limb("thigh", side);
    const shin = limb("shin", side);
    const foot = limb("foot", side);
    skeleton.hang(thigh, "hips");
    const hip = skeleton.at[boneIndex[thigh]];
    reach(bend, "leg", hip, ankle, pole.set(outward + side * spread, 0.12, 1));
    skeleton.aim(thigh, "hips", bend.upper);
    skeleton.aim(shin, thigh, bend.lower);
    // An ankle only bends so far from square to the shin.
    tmp.copy(Y).applyQuaternion(bend.lower);
    const shinPitch = Math.atan2(-tmp.z, tmp.y);
    const bent = Math.max(shinPitch - 0.8, Math.min(shinPitch + 0.62, pitch));
    turned(q, -bent, outward, 0);
    skeleton.aim(foot, shin, q);
    skeleton.hang(limb("toes", side), foot, q.setFromAxisAngle(X, -toes));
  }

  private arm(
    skeleton: Skeleton,
    side: Side,
    pose: { pitch: number; aside: number; inward: number; bend: number; curl: number }
  ) {
    const upper = limb("upperArm", side);
    const lower = limb("forearm", side);
    const hand = limb("hand", side);
    const chest = skeleton.turn[boneIndex["chest"]];
    skeleton.hang(upper, "chest");
    // Swinging by hand first: out to the side, forwards, then turned about its own length.
    swingUp.setFromAxisAngle(Z, side * pose.aside);
    swingUp.multiply(q.setFromAxisAngle(X, -pose.pitch));
    swingUp.multiply(q.setFromAxisAngle(Y, -side * pose.inward));
    swingUp.premultiply(chest);
    swingLow.copy(swingUp).multiply(q.setFromAxisAngle(X, -pose.bend));
    swingHand.copy(swingLow).multiply(turned(q, -0.08, 0, -side * 0.06));
    let { curl } = pose;

    const hold = this.holds[other(side)];
    if (hold.weight > 0.01) {
      const eased = smooth(0, 1, hold.weight);
      const target = skeleton.carry("chest", wrist.copy(hold.wrist));
      pole.copy(hold.pole).applyQuaternion(chest);
      reach(bend, "arm", skeleton.at[boneIndex[upper]], target, pole);
      swingUp.slerp(bend.upper, eased);
      swingLow.slerp(bend.lower, eased);
      swingHand.slerp(q.copy(hold.turn).premultiply(chest), eased);
      curl = mix(curl, hold.curl, eased);
    }
    skeleton.aim(upper, "chest", swingUp);
    skeleton.aim(lower, upper, swingLow);
    skeleton.aim(hand, lower, swingHand);
    skeleton.hang(limb("fingers", side), hand, q.setFromAxisAngle(Z, -side * curl));
    if (side < 0) {
      skeleton.hang("phone", hand, IDENTITY);
      skeleton.hang("keys", hand, IDENTITY);
    }
  }
}

const q = new THREE.Quaternion();
const swingUp = new THREE.Quaternion();
const swingLow = new THREE.Quaternion();
const swingHand = new THREE.Quaternion();
const bend = createBend();
const point = new THREE.Vector3();
const pole = new THREE.Vector3();
const wrist = new THREE.Vector3();
const grip = new THREE.Vector3();
const tmp = new THREE.Vector3();
