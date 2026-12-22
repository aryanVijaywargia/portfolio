import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

/** Left is +X for a person facing +Z. */
export const BONES = [
  "hips",
  "spine",
  "chest",
  "neck",
  "head",
  "bag",
  "phone",
  "keys",
  "upperArmL",
  "forearmL",
  "handL",
  "fingersL",
  "upperArmR",
  "forearmR",
  "handR",
  "fingersR",
  "thighL",
  "shinL",
  "footL",
  "toesL",
  "thighR",
  "shinR",
  "footR",
  "toesR",
] as const;
export type Bone = typeof BONES[number];
export type Side = 1 | -1;

export const boneIndex = Object.fromEntries(BONES.map((bone, i) => [bone, i])) as Record<
  Bone,
  number
>;
type Limb = "upperArm" | "forearm" | "hand" | "fingers" | "thigh" | "shin" | "foot" | "toes";
export const limb = (part: Limb, side: Side) => `${part}${side > 0 ? "L" : "R"}` as Bone;

const sided = (part: Limb, [x, y, z]: Vec3) => ({
  [limb(part, 1)]: [x, y, z],
  [limb(part, -1)]: [-x, y, z],
});

/** Joint positions of a 1.74 m adult standing with arms and legs straight down. */
export const REST = {
  hips: [0, 0.92, 0],
  spine: [0, 1.04, -0.01],
  chest: [0, 1.2, -0.015],
  neck: [0, 1.44, -0.01],
  head: [0, 1.52, 0.005],
  bag: [0, 1.38, -0.1],
  phone: [-0.174, 0.78, 0.01],
  keys: [-0.174, 0.76, 0.01],
  ...sided("upperArm", [0.174, 1.405, -0.01]),
  ...sided("forearm", [0.174, 1.12, -0.01]),
  ...sided("hand", [0.174, 0.865, -0.01]),
  ...sided("fingers", [0.174, 0.775, -0.01]),
  ...sided("thigh", [0.09, 0.9, 0]),
  ...sided("shin", [0.09, 0.485, 0]),
  ...sided("foot", [0.09, 0.085, 0]),
  ...sided("toes", [0.09, 0.03, 0.12]),
} as Record<Bone, Vec3>;

const rest = Object.fromEntries(
  BONES.map((bone) => [bone, new THREE.Vector3(...REST[bone])])
) as Record<Bone, THREE.Vector3>;

const LENGTH = {
  arm: [0.285, 0.255],
  leg: [0.415, 0.4],
} as const;
export const LEG_REACH = LENGTH.leg[0] + LENGTH.leg[1];

/** The two turns of a limb whose end should reach a point. */
export type Bend = { upper: THREE.Quaternion; lower: THREE.Quaternion };
export const createBend = (): Bend => ({
  upper: new THREE.Quaternion(),
  lower: new THREE.Quaternion(),
});

const along = new THREE.Vector3();
const out = new THREE.Vector3();
const joint = new THREE.Vector3();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();
const basis = new THREE.Matrix4();
const local = new THREE.Vector3();
const bone = new THREE.Matrix4();
const ONE = new THREE.Vector3(1, 1, 1);

/**
 * Two-bone reach by the law of cosines. `pole` is where the knee or elbow points. Both segments
 * share one hinge axis, so the limb never twists at the joint.
 */
export const reach = (
  bend: Bend,
  kind: "arm" | "leg",
  from: THREE.Vector3,
  to: THREE.Vector3,
  pole: THREE.Vector3
) => {
  const [upper, lower] = LENGTH[kind];
  along.subVectors(to, from);
  const gap = Math.max(Math.abs(upper - lower) + 0.03, Math.min(along.length(), upper + lower));
  along.normalize();
  out.copy(pole).addScaledVector(along, -pole.dot(along)).normalize();
  const toJoint = (upper ** 2 - lower ** 2 + gap ** 2) / (2 * gap);
  const height = Math.sqrt(Math.max(0, upper ** 2 - toJoint ** 2));
  joint.copy(along).multiplyScalar(toJoint).addScaledVector(out, height);
  // Knees bend forwards and elbows backwards, but the front of the limb faces forwards in both.
  if (kind === "arm") out.negate();
  axisX.crossVectors(out, along).normalize();
  axisY.copy(joint).negate().normalize();
  axisZ.crossVectors(axisX, axisY);
  bend.upper.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
  axisY.copy(joint).addScaledVector(along, -gap).normalize();
  axisZ.crossVectors(axisX, axisY);
  bend.lower.setFromRotationMatrix(basis.makeBasis(axisX, axisY, axisZ));
};

/** World turns and positions of every joint, in the person's own space. */
export class Skeleton {
  readonly at = BONES.map(() => new THREE.Vector3());
  readonly turn = BONES.map(() => new THREE.Quaternion());
  private readonly size = BONES.map(() => 1);

  /** Hangs a bone on its parent. `turn` is relative to the parent. */
  hang(name: Bone, parent: Bone, turn?: THREE.Quaternion) {
    this.follow(name, parent);
    if (turn) this.turn[boneIndex[name]].multiply(turn);
  }

  /** Hangs a bone on its parent, with a turn given in the person's space. */
  aim(name: Bone, parent: Bone, turn: THREE.Quaternion) {
    this.follow(name, parent);
    this.turn[boneIndex[name]].copy(turn);
  }

  /** Where a point of the resting body is once `name` has moved. */
  carry(name: Bone, point: THREE.Vector3) {
    const i = boneIndex[name];
    return point.sub(rest[name]).applyQuaternion(this.turn[i]).add(this.at[i]);
  }

  show(name: Bone, shown: boolean) {
    this.size[boneIndex[name]] = shown ? 1 : 0;
  }

  /** Writes three rows of a 3 by 4 matrix per bone. */
  write(data: Float32Array, offset: number, root: THREE.Matrix4) {
    BONES.forEach((name, i) => {
      local.copy(rest[name]).multiplyScalar(-this.size[i]).applyQuaternion(this.turn[i]);
      bone.compose(
        local.add(this.at[i]),
        this.turn[i],
        joint.copy(ONE).multiplyScalar(this.size[i])
      );
      const { elements } = bone.premultiply(root);
      for (let row = 0; row < 3; row += 1) {
        for (let column = 0; column < 4; column += 1) {
          data[offset + i * 12 + row * 4 + column] = elements[column * 4 + row];
        }
      }
    });
  }

  private follow(name: Bone, parent: Bone) {
    const i = boneIndex[name];
    const p = boneIndex[parent];
    this.turn[i].copy(this.turn[p]);
    this.at[i].subVectors(rest[name], rest[parent]).applyQuaternion(this.turn[p]).add(this.at[p]);
  }
}
