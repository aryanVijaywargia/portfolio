import * as THREE from "three";

import { smooth } from "./body-builder";
import { LEG_REACH } from "./skeleton";

/** What defines one way of moving. Lengths are metres for a 1.74 m person, angles radians. */
type Gait = {
  speed: number;
  /** Ground covered by one step. */
  step: number;
  /** Share of a whole cycle that each foot stays on the ground. */
  duty: number;
  /** How far ahead of the hips the foot lands. */
  land: number;
  hips: number;
  bob: number;
  /** Where in the left foot's cycle the hips are highest. */
  crest: number;
  lean: number;
  twist: number;
  /** Height of the ankle in mid-swing, and when it peaks. */
  lift: number;
  peak: number;
  /** Toes up on landing, heel up on leaving. */
  strike: number;
  push: number;
  /** Upper arm: middle and range. Elbow: middle and extra bend in front. */
  arm: number;
  swing: number;
  elbow: number;
  pump: number;
  curl: number;
};

const GAITS: Gait[] = [
  {
    speed: 0,
    step: 0.42,
    duty: 0.64,
    land: 0.13,
    hips: 0.905,
    bob: 0.006,
    crest: 0.3,
    lean: 0,
    twist: 0.04,
    lift: 0.03,
    peak: 0.5,
    strike: 0.12,
    push: 0.5,
    arm: 0.03,
    swing: 0.14,
    elbow: 0.24,
    pump: 0.06,
    curl: 0.35,
  },
  {
    speed: 1.3,
    step: 0.64,
    duty: 0.61,
    land: 0.27,
    hips: 0.887,
    bob: 0.016,
    crest: 0.3,
    lean: 0.025,
    twist: 0.08,
    lift: 0.055,
    peak: 0.42,
    strike: 0.3,
    push: 0.95,
    arm: 0.02,
    swing: 0.36,
    elbow: 0.32,
    pump: 0.16,
    curl: 0.4,
  },
  {
    speed: 2,
    step: 0.75,
    duty: 0.58,
    land: 0.31,
    hips: 0.878,
    bob: 0.02,
    crest: 0.29,
    lean: 0.045,
    twist: 0.1,
    lift: 0.075,
    peak: 0.4,
    strike: 0.34,
    push: 1.05,
    arm: -0.05,
    swing: 0.42,
    elbow: 0.42,
    pump: 0.24,
    curl: 0.45,
  },
  {
    speed: 3.5,
    step: 1.08,
    duty: 0.38,
    land: 0.31,
    hips: 0.862,
    bob: 0.024,
    crest: 0.4,
    lean: 0.08,
    twist: 0.12,
    lift: 0.19,
    peak: 0.4,
    strike: 0.22,
    push: 1.05,
    arm: -0.12,
    swing: 0.5,
    elbow: 1.2,
    pump: 0.2,
    curl: 0.8,
  },
  {
    speed: 5.5,
    step: 1.5,
    duty: 0.29,
    land: 0.3,
    hips: 0.865,
    bob: 0.034,
    crest: 0.395,
    lean: 0.13,
    twist: 0.15,
    lift: 0.33,
    peak: 0.4,
    strike: 0.14,
    push: 1.05,
    arm: -0.2,
    swing: 0.62,
    elbow: 1.5,
    pump: 0.22,
    curl: 1,
  },
  {
    speed: 9,
    step: 2.3,
    duty: 0.185,
    land: 0.325,
    hips: 0.872,
    bob: 0.03,
    crest: 0.35,
    lean: 0.24,
    twist: 0.2,
    lift: 0.5,
    peak: 0.47,
    strike: -0.08,
    push: 1.0,
    arm: -0.12,
    swing: 0.95,
    elbow: 1.5,
    pump: 0.42,
    curl: 1.05,
  },
];
const KEYS = Object.keys(GAITS[0]) as (keyof Gait)[];

export const createGait = (): Gait => ({ ...GAITS[0] });

/** Blends the table at a speed. */
export const gaitAt = (gait: Gait, speed: number) => {
  let i = 0;
  while (i < GAITS.length - 2 && speed > GAITS[i + 1].speed) i += 1;
  const [a, b] = [GAITS[i], GAITS[i + 1]];
  const t = Math.min(1, Math.max(0, (speed - a.speed) / (b.speed - a.speed)));
  KEYS.forEach((key) => (gait[key] = a[key] + (b[key] - a[key]) * t));
};

export const ANKLE = 0.085;
const HEEL = -0.06;
const BALL = 0.12;

/** One foot in the person's space, relative to a spot under the hips. */
export type Foot = {
  ankle: THREE.Vector3;
  /** Toes up is positive. */
  pitch: number;
  toes: number;
  /** 1 while it carries weight. */
  planted: number;
};
export const createFoot = (): Foot => ({
  ankle: new THREE.Vector3(),
  pitch: 0,
  toes: 0,
  planted: 1,
});

/** Rolls a foot over its heel or the ball of its foot, whichever touches the ground. */
const roll = (foot: Foot, z: number, pitch: number) => {
  const pivot = pitch > 0 ? HEEL : BALL;
  const [cos, sin] = [Math.cos(pitch), Math.sin(pitch)];
  foot.pitch = pitch;
  foot.toes = Math.min(1.05, Math.max(0, -pitch));
  foot.ankle.y = ANKLE * cos - pivot * sin;
  foot.ankle.z = z + pivot - pivot * cos - ANKLE * sin;
};

const lifted = createFoot();
const landing = createFoot();

/**
 * Places a foot at `u`, 0 to 1 through its cycle from landing to landing. On the ground it moves
 * backwards exactly as fast as the body moves forwards, so it never slides.
 */
export const stepFoot = (foot: Foot, gait: Gait, u: number) => {
  const { duty, land, step, strike, push, lift, peak } = gait;
  const travel = duty * 2 * step;
  if (u < duty) {
    const t = u / duty;
    const heel = strike * (1 - smooth(0, 0.22, t));
    const toe = push * smooth(0.45, 1.02, t);
    roll(foot, land - travel * t, heel - toe);
    foot.planted = 1;
    return;
  }
  const s = (u - duty) / (1 - duty);
  roll(lifted, land - travel, -push * smooth(0.45, 1.02, 1));
  roll(landing, land, strike);
  // A cubic whose ends keep part of the ground speed, so that lift-off and landing do not jerk.
  const pull = -(1 - duty) * 2 * step * 0.26;
  const [s2, s3] = [s * s, s * s * s];
  foot.ankle.z =
    lifted.ankle.z * (2 * s3 - 3 * s2 + 1) +
    landing.ankle.z * (3 * s2 - 2 * s3) +
    pull * (s3 - 2 * s2 + s) +
    pull * (s3 - s2);
  const arc = Math.sin(Math.PI * s ** (Math.log(0.5) / Math.log(peak)));
  foot.ankle.y =
    lifted.ankle.y + (landing.ankle.y - lifted.ankle.y) * smooth(0.1, 1, s) + lift * arc ** 1.35;
  foot.pitch = lifted.pitch + (landing.pitch - lifted.pitch) * smooth(0.3, 0.92, s);
  foot.toes = Math.max(0, lifted.toes * (1 - smooth(0.08, 0.5, s)));
  foot.planted = 0;
};

/** Highest hips can be while a leg `forward` and `aside` of its foot still reaches it. */
export const hipCeiling = (foot: Foot, aside: number) => {
  const reach = LEG_REACH * 0.997;
  return foot.ankle.y + Math.sqrt(Math.max(0.2, reach ** 2 - foot.ankle.z ** 2 - aside ** 2));
};
