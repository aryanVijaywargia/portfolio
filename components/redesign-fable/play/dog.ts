/**
 * Byte, drawn procedurally.
 *
 * There is no sprite sheet. Every frame is built from a handful of capsules
 * whose end points are blended between three poses (stand, sit, lie) and then
 * pushed around by the gait, the jump and a few springs. That keeps him crisp
 * at any pixel ratio and lets the engine drive him with plain numbers.
 *
 * Coordinates are dog-local: origin on the floor under his middle, x forward,
 * y up is negative. The caller mirrors the context for the facing direction.
 */

export type DogPalette = {
  coat: string;
  coatFar: string;
  cream: string;
  ink: string;
  collar: string;
  halo: string;
  paper: string;
};

export type DogPose = {
  /** 0 standing, 1 sitting. */
  sit: number;
  /** 0 up, 1 lying down asleep. */
  lie: number;
  /** Gait phase in radians and how hard the legs swing, 0..1. */
  gait: number;
  stride: number;
  /** 0 on the ground, 1 fully airborne. */
  air: number;
  /** Pre-jump squash, 0..1. */
  crouch: number;
  /** Radians. Positive looks up. */
  look: number;
  ear: number;
  tail: number;
  mouth: number;
  blink: boolean;
  asleep: boolean;
  tongue: boolean;
  envelope: boolean;
};

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

type Pt = { x: number; y: number };

const pose3 = (stand: Pt, sit: Pt, lie: Pt, s: number, l: number): Pt => {
  const x = mix(mix(stand.x, sit.x, s), lie.x, l);
  const y = mix(mix(stand.y, sit.y, s), lie.y, l);
  return { x, y };
};

const limb = (
  ctx: CanvasRenderingContext2D,
  a: Pt,
  b: Pt,
  width: number,
  color: string,
  knee = 0
) => {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  if (knee) {
    ctx.quadraticCurveTo((a.x + b.x) / 2 + knee, (a.y + b.y) / 2, b.x, b.y);
  } else {
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();
};

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) => {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

/**
 * Paints Byte and returns where his mouth is, in the same local space, so the
 * engine can hang the ball on it.
 */
export const drawDog = (ctx: CanvasRenderingContext2D, pose: DogPose, c: DogPalette): Pt => {
  const s = pose.sit;
  const l = pose.lie;
  const up = 1 - Math.max(s, l);
  const air = pose.air;

  // Run cycle: a small rocking gallop, strongest when he is flat out.
  const bob = Math.abs(Math.sin(pose.gait)) * 2.4 * pose.stride * up;
  const pitch = Math.sin(pose.gait) * 2.2 * pose.stride * up;
  const squash = pose.crouch * 7;

  const rear = pose3({ x: -19, y: -24 }, { x: -13, y: -15 }, { x: -19, y: -11 }, s, l);
  const front = pose3({ x: 19, y: -25 }, { x: 10, y: -36 }, { x: 19, y: -11 }, s, l);
  rear.y += -bob + pitch + squash;
  front.y += -bob - pitch + squash * 0.7;

  const swing = (offset: number) => Math.sin(pose.gait + offset) * 13 * pose.stride * up;
  const lift = (offset: number) =>
    Math.max(0, Math.cos(pose.gait + offset)) * 6 * pose.stride * up * (1 - air);

  // Airborne: front legs reach forward, hind legs trail.
  const reach = air * 15;

  const hindPaw = (offset: number): Pt => {
    const stand = { x: rear.x - 2 + swing(offset) - reach, y: -lift(offset) - air * 7 };
    const sit = { x: rear.x + 15, y: 0 };
    const lie = { x: rear.x + 15, y: -3 };
    return pose3(stand, sit, lie, s, l);
  };
  const frontPaw = (offset: number): Pt => {
    const stand = { x: front.x + 1 + swing(offset) + reach, y: -lift(offset) - air * 11 };
    const sit = { x: front.x + 3, y: 0 };
    const lie = { x: front.x + 21, y: -3 };
    return pose3(stand, sit, lie, s, l);
  };

  const hip = { x: rear.x, y: rear.y + 5 };
  const shoulder = { x: front.x - 1, y: front.y + 5 };

  // --- far side legs ---
  const farHind = hindPaw(Math.PI);
  const farFront = frontPaw(Math.PI + 0.5);
  limb(ctx, hip, farHind, 7.5, c.coatFar, -4 * up);
  limb(ctx, shoulder, farFront, 7, c.coatFar);

  // --- tail: a curl with a cream tip ---
  const tailRoot = { x: rear.x - 9, y: rear.y - 6 };
  ctx.save();
  ctx.translate(tailRoot.x, tailRoot.y);
  ctx.rotate(pose.tail - l * 1.5);
  ctx.strokeStyle = c.coat;
  ctx.lineWidth = 7.5;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2, 2);
  ctx.quadraticCurveTo(-9, -5, -5, -16);
  ctx.stroke();
  ctx.strokeStyle = c.cream;
  ctx.beginPath();
  ctx.moveTo(-6.2, -13);
  ctx.quadraticCurveTo(-5, -16, -2, -18);
  ctx.stroke();
  ctx.restore();

  // --- body ---
  limb(ctx, rear, front, 23, c.coat);
  // Belly: a cream stripe along the underside.
  const belly = 6;
  limb(
    ctx,
    { x: mix(rear.x, front.x, 0.28), y: mix(rear.y, front.y, 0.28) + belly },
    { x: mix(rear.x, front.x, 0.92), y: mix(rear.y, front.y, 0.92) + belly },
    10,
    c.cream
  );

  // --- near side legs ---
  const nearHind = hindPaw(0);
  const nearFront = frontPaw(0.5);
  dot(ctx, rear.x + 1, rear.y + 2, 11 + s * 2, c.coat);
  limb(ctx, hip, nearHind, 8, c.coat, -4 * up);
  limb(ctx, shoulder, nearFront, 7.5, c.coat);
  // Socks.
  limb(ctx, { x: nearHind.x, y: nearHind.y - 4 * up }, nearHind, 8, c.cream);
  limb(ctx, { x: nearFront.x, y: nearFront.y - 4 * up }, nearFront, 7.5, c.cream);

  // --- neck and head ---
  const headBase = pose3(
    { x: front.x + 13, y: front.y - 17 },
    { x: front.x + 10, y: front.y - 18 },
    { x: front.x + 19, y: front.y - 3 },
    s,
    l
  );
  headBase.y += Math.sin(pose.gait * 2) * 1.2 * pose.stride * up;
  limb(ctx, { x: front.x + 2, y: front.y - 3 }, headBase, 15, c.coat);
  // Chest bib.
  limb(ctx, { x: front.x + 7, y: front.y - 1 }, { x: front.x + 6, y: front.y + 6 }, 9, c.cream);

  // Collar sits where the neck meets the head.
  const collarAt = { x: mix(front.x, headBase.x, 0.58), y: mix(front.y, headBase.y, 0.58) };
  ctx.save();
  ctx.translate(collarAt.x, collarAt.y);
  ctx.rotate(Math.atan2(headBase.y - front.y, headBase.x - front.x) + Math.PI / 2);
  limb(ctx, { x: -7, y: 0 }, { x: 7, y: 0 }, 4, c.collar);
  ctx.restore();

  ctx.save();
  ctx.translate(headBase.x, headBase.y);
  ctx.rotate(-pose.look * (1 - l));

  // Far ear.
  ctx.save();
  ctx.translate(-3, -9);
  ctx.rotate(pose.ear * 0.7 + 0.15);
  ctx.fillStyle = c.coatFar;
  ctx.beginPath();
  ctx.moveTo(-5, 2);
  ctx.lineTo(-1, -13);
  ctx.lineTo(6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  dot(ctx, 0, 0, 14.5, c.coat);
  // Cheek and muzzle.
  dot(ctx, 4, 5, 8, c.cream);
  ctx.fillStyle = c.cream;
  ctx.beginPath();
  const jaw = pose.mouth * 4;
  ctx.moveTo(4, -3);
  ctx.quadraticCurveTo(15, -6, 22.5, -2.5);
  ctx.quadraticCurveTo(25.5, 1.5, 21.5, 4.5);
  ctx.lineTo(6, 6);
  ctx.closePath();
  ctx.fill();
  // Lower jaw swings open.
  ctx.beginPath();
  ctx.moveTo(5, 4);
  ctx.lineTo(19, 4.5 + jaw);
  ctx.quadraticCurveTo(13, 11 + jaw, 4, 10);
  ctx.closePath();
  ctx.fill();
  if (pose.mouth > 0.25) {
    ctx.fillStyle = c.ink;
    ctx.beginPath();
    ctx.moveTo(8, 4.6);
    ctx.lineTo(18.5, 4.6);
    ctx.lineTo(17.5, 3.6 + jaw);
    ctx.lineTo(9, 5.6 + jaw * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  if (pose.tongue) {
    limb(ctx, { x: 15, y: 6 + jaw * 0.6 }, { x: 16.5, y: 11 + jaw * 0.6 }, 4.5, "#f2757c");
  }
  // Nose.
  dot(ctx, 20, -0.2, 3, c.ink);

  // Eye.
  if (pose.asleep || pose.blink) {
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4.5, -4.5);
    ctx.quadraticCurveTo(7, -2.8, 9.5, -4.5);
    ctx.stroke();
  } else {
    dot(ctx, 7, -4.6, 2.5, c.ink);
    dot(ctx, 7.8, -5.4, 0.8, c.paper);
  }

  // Near ear, sprung.
  ctx.save();
  ctx.translate(-6, -8);
  ctx.rotate(pose.ear);
  ctx.fillStyle = c.coat;
  ctx.beginPath();
  ctx.moveTo(-6, 4);
  ctx.quadraticCurveTo(-5, -9, -1, -15);
  ctx.quadraticCurveTo(5, -8, 7, 1);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = c.cream;
  ctx.beginPath();
  ctx.moveTo(-2.5, 1);
  ctx.quadraticCurveTo(-2, -6, -0.5, -9.5);
  ctx.quadraticCurveTo(2.5, -5, 3.5, 0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // The mouth, in head space, mapped back out for the caller.
  const mouthLocal = { x: 19, y: 5 + jaw * 0.5 };
  if (pose.envelope) {
    ctx.save();
    ctx.translate(mouthLocal.x + 3, mouthLocal.y);
    ctx.rotate(-0.25);
    ctx.fillStyle = c.paper;
    ctx.strokeStyle = c.ink;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(-4, -8, 20, 14);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(6, 0);
    ctx.lineTo(16, -8);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  const angle = -pose.look * (1 - l);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: headBase.x + mouthLocal.x * cos - mouthLocal.y * sin + 4,
    y: headBase.y + mouthLocal.x * sin + mouthLocal.y * cos,
  };
};
