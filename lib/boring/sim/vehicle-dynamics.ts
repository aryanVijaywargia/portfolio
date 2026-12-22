import { closestOnSegment } from "lib/boring/world/geometry";
import { SIDEWALK_WIDTH, type World } from "lib/boring/world/world";

import type { Pedestrian, Vehicle } from "./types";
import type { VehicleSpec } from "./vehicle-specs";

export type VehicleBody = {
  x: number;
  z: number;
  heading: number;
  /** Along the heading, m/s; negative in reverse. */
  speed: number;
  /** Sideways velocity towards the vehicle's left, m/s. */
  slip: number;
  /** Front wheel angle relative to the body. Positive points left, as headings do. */
  steer: number;
};

export type DriveControl = {
  /** 1 full throttle, -1 brake and then reverse. */
  throttle: number;
  /** Positive is a right turn on screen. */
  turn: number;
  handbrake: boolean;
  offRoad: boolean;
};

export type Obstacles = { vehicles: Vehicle[]; pedestrians: Pedestrian[] };

export const PEDESTRIAN_RADIUS = 0.3;
/** The body never moves closer than this to a person. */
const PERSON_CLEARANCE = 0.3;
const LATERAL_GRIP = 28;
const OFF_ROAD_SPEED = 0.5;
const TOLERANCE = 0.02;

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export const approach = (value: number, target: number, amount: number) =>
  value < target ? Math.min(target, value + amount) : Math.max(target, value - amount);

const wheelbase = (spec: VehicleSpec) => spec.length * 0.62;

/** Wheel angle at full lock. The turning circle opens up with speed. */
export const maxSteer = (spec: VehicleSpec, speed: number) =>
  Math.atan(wheelbase(spec) / (spec.turnRadius + (speed * speed) / LATERAL_GRIP));

/** Signed heading change per metre travelled. */
export const curvature = (body: VehicleBody, spec: VehicleSpec) =>
  Math.tan(body.steer) / wheelbase(spec);

/** Updates speed, steering and slip for one step, without moving the body. */
export const applyControls = (
  body: VehicleBody,
  spec: VehicleSpec,
  { throttle, turn, handbrake, offRoad }: DriveControl,
  dt: number
) => {
  const surface = offRoad ? OFF_ROAD_SPEED : 1;
  const opposing = throttle * body.speed < 0;
  if (handbrake) {
    body.speed = approach(body.speed, 0, spec.braking * 0.5 * dt);
  } else if (opposing) {
    body.speed = approach(body.speed, 0, spec.braking * Math.abs(throttle) * dt);
  } else if (throttle) {
    const top = throttle > 0 ? spec.topSpeed : spec.reverseSpeed;
    const limit = top * surface * Math.abs(throttle);
    const ratio = Math.abs(body.speed) / limit;
    const force = ratio < 1 ? spec.acceleration * (1 - ratio * ratio) : -spec.acceleration;
    body.speed += Math.sign(throttle) * force * dt;
  }
  const drag = throttle && !opposing ? 0 : 1.2 + 0.08 * Math.abs(body.speed) + (offRoad ? 3 : 0);
  body.speed = approach(body.speed, 0, drag * dt);

  // Wheels turn left for a positive angle, so a right turn is negative.
  const target = -clamp(turn, -1, 1) * maxSteer(spec, body.speed);
  const quickness = target === 0 ? 18 : 13;
  body.steer += (target - body.steer) * (1 - Math.exp(-quickness * dt));

  const hold = handbrake ? 2.2 : (3 + 9 * spec.grip) * (offRoad ? 0.7 : 1);
  body.slip *= Math.exp(-hold * dt);
};

/** Heading change per second for the current speed and wheel angle. */
export const yawRate = (body: VehicleBody, spec: VehicleSpec, handbrake = false) =>
  body.speed * curvature(body, spec) * (handbrake ? 1.45 : 1);

/** Moves the body, turning about its rear axle and carrying some momentum sideways. */
export const integrate = (body: VehicleBody, spec: VehicleSpec, yaw: number, dt: number) => {
  const turned = yaw * dt;
  const middle = body.heading + turned / 2;
  const sin = Math.sin(middle);
  const cos = Math.cos(middle);
  const swing = spec.length * 0.3 * turned;
  const forward = body.speed * dt;
  const left = body.slip * dt + swing;
  body.x += sin * forward + cos * left;
  body.z += cos * forward - sin * left;
  body.heading += turned;
  const limit = Math.abs(body.speed) * 0.45;
  body.slip = clamp(body.slip - body.speed * turned, -limit, limit);
};

/** The footprint as a row of circles, or equally a capsule of the same radius. */
export type BodyShape = { radius: number; half: number; offsets: number[] };

const shapes = new Map<VehicleSpec, BodyShape>();

export const bodyShape = (spec: VehicleSpec): BodyShape => {
  const known = shapes.get(spec);
  if (known) return known;
  const radius = Math.max(0.45, spec.width / 2);
  const half = spec.length / 2 - radius;
  const gaps = Math.ceil((half * 2) / (radius * 1.5));
  const offsets = Array.from({ length: gaps + 1 }, (_, i) => -half + (2 * half * i) / gaps);
  const shape = { radius, half, offsets };
  shapes.set(spec, shape);
  return shape;
};

/** Distance from a point to the surface of a vehicle; negative inside it. */
export const distanceToBody = (
  x: number,
  z: number,
  pose: { x: number; z: number; heading: number },
  spec: VehicleSpec
) => {
  const { half, radius } = bodyShape(spec);
  const dx = x - pose.x;
  const dz = z - pose.z;
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  const along = dx * sin + dz * cos;
  return Math.hypot(along - clamp(along, -half, half), dx * cos - dz * sin) - radius;
};

export const isWet = (world: World, x: number, z: number) =>
  world.inWater(x, z) && !world.onRoad(x, z, SIDEWALK_WIDTH);

/** True when the whole footprint is dry and outside every solid. */
export const bodyFits = (
  world: World,
  pose: { x: number; z: number; heading: number },
  spec: VehicleSpec,
  margin = 0
) => {
  const { offsets, radius } = bodyShape(spec);
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  return offsets.every((o) => world.isClear(pose.x + sin * o, pose.z + cos * o, radius + margin));
};

const contact = { x: 0, z: 0 };

/** Shortest move that takes a circle out of another vehicle, written to `contact`. */
const outOfVehicle = (x: number, z: number, radius: number, other: Vehicle, spec: VehicleSpec) => {
  const shape = bodyShape(spec);
  const sin = Math.sin(other.heading) * shape.half;
  const cos = Math.cos(other.heading) * shape.half;
  const near = closestOnSegment(x, z, other.x - sin, other.z - cos, other.x + sin, other.z + cos);
  const dx = x - near.x;
  const dz = z - near.z;
  const gap = Math.hypot(dx, dz);
  const depth = shape.radius + radius - gap;
  if (depth <= 0) return false;
  contact.x = gap > 1e-6 ? (dx / gap) * depth : depth;
  contact.z = gap > 1e-6 ? (dz / gap) * depth : 0;
  return true;
};

/** Pushes a circle clear of nearby vehicles, which never move. Used for people on foot. */
export const resolveVehicles = (
  point: { x: number; z: number },
  radius: number,
  vehicles: Vehicle[],
  specs: Record<Vehicle["kind"], VehicleSpec>
) => {
  vehicles.forEach((other) => {
    if (!outOfVehicle(point.x, point.z, radius, other, specs[other.kind])) return;
    point.x += contact.x;
    point.z += contact.z;
  });
};

export type SweepResult = {
  /** Touched something solid. */
  touched: boolean;
  /** Fastest approach into a surface, m/s. */
  impact: number;
};

/** Moves the body through the world for one step without ever ending up inside anything. */
export class BodySweeper {
  readonly result: SweepResult = { touched: false, impact: 0 };
  private readonly before = { x: 0, z: 0, heading: 0 };

  constructor(
    private readonly world: World,
    private readonly specs: Record<Vehicle["kind"], VehicleSpec>
  ) {}

  sweep(body: VehicleBody, spec: VehicleSpec, yaw: number, near: Obstacles, dt: number) {
    const { radius } = bodyShape(spec);
    this.result.touched = false;
    this.result.impact = 0;
    const reach = (Math.hypot(body.speed, body.slip) + Math.abs(yaw) * spec.length * 0.8) * dt;
    const steps = Math.max(1, Math.ceil(reach / (radius * 0.6)));
    for (let i = 0; i < steps; i += 1) this.advance(body, spec, yaw, near, dt / steps);
    return this.result;
  }

  private advance(body: VehicleBody, spec: VehicleSpec, yaw: number, near: Obstacles, dt: number) {
    const { before } = this;
    before.x = body.x;
    before.z = body.z;
    before.heading = body.heading;
    integrate(body, spec, yaw, dt);

    let settled = false;
    for (let pass = 0; pass < 8 && !settled; pass += 1) {
      settled = this.separate(body, spec, near, pass < 4);
    }
    const overlapping =
      !settled && this.overlap(body, spec, near) > this.overlap(before, spec, near);
    if (overlapping || this.wet(body, spec) || this.crowds(body, spec, near)) {
      body.x = before.x;
      body.z = before.z;
      body.heading = before.heading;
      this.result.touched = true;
      body.speed = 0;
      body.slip = 0;
    }
  }

  /** One pass over the footprint. True when nothing needed to move. */
  private separate(body: VehicleBody, spec: VehicleSpec, near: Obstacles, pivot: boolean) {
    const { offsets, radius } = bodyShape(spec);
    let clean = true;
    offsets.forEach((offset) => {
      near.vehicles.forEach((other) => {
        const x = body.x + Math.sin(body.heading) * offset;
        const z = body.z + Math.cos(body.heading) * offset;
        if (!outOfVehicle(x, z, radius, other, this.specs[other.kind])) return;
        if (this.push(body, spec, offset, contact.x, contact.z, pivot)) clean = false;
      });
      const x = body.x + Math.sin(body.heading) * offset;
      const z = body.z + Math.cos(body.heading) * offset;
      const hit = this.world.resolveCircle(x, z, radius);
      if (hit.hit && this.push(body, spec, offset, hit.x - x, hit.z - z, pivot)) clean = false;
    });
    return clean;
  }

  /**
   * Shares a push between moving and turning the body, so that a nose against a wall swings
   * along it, then takes the approach speed out of the motion.
   */
  private push(
    body: VehicleBody,
    spec: VehicleSpec,
    offset: number,
    dx: number,
    dz: number,
    pivot: boolean
  ) {
    const depth = Math.hypot(dx, dz);
    if (depth < 1e-4) return false;
    const nx = dx / depth;
    const nz = dz / depth;
    const sin = Math.sin(body.heading);
    const cos = Math.cos(body.heading);
    const sideways = nx * cos - nz * sin;
    const inertia = (spec.length * spec.length) / 12;
    let move = depth;
    if (pivot) {
      const share = depth / (1 + (offset * offset * sideways * sideways) / inertia);
      const turn = clamp((offset * sideways * share) / inertia, -0.04, 0.04);
      body.heading += turn;
      move = depth - turn * offset * sideways;
    }
    body.x += nx * move;
    body.z += nz * move;

    this.result.touched = true;
    const vx = sin * body.speed + cos * body.slip;
    const vz = cos * body.speed - sin * body.slip;
    const closing = -(vx * nx + vz * nz);
    if (closing > 0) {
      this.result.impact = Math.max(this.result.impact, closing);
      const alongX = vx + nx * closing;
      const alongZ = vz + nz * closing;
      const along = Math.hypot(alongX, alongZ);
      const keep = along > 1e-6 ? Math.max(0, along - closing * 0.12) / along : 0;
      body.speed = (alongX * sin + alongZ * cos) * keep;
      body.slip = (alongX * cos - alongZ * sin) * keep;
    }
    return true;
  }

  private overlap(
    pose: { x: number; z: number; heading: number },
    spec: VehicleSpec,
    near: Obstacles
  ) {
    const { offsets, radius } = bodyShape(spec);
    let deepest = TOLERANCE;
    offsets.forEach((offset) => {
      const x = pose.x + Math.sin(pose.heading) * offset;
      const z = pose.z + Math.cos(pose.heading) * offset;
      const hit = this.world.resolveCircle(x, z, radius);
      deepest = Math.max(deepest, Math.hypot(hit.x - x, hit.z - z));
      near.vehicles.forEach((other) => {
        if (outOfVehicle(x, z, radius, other, this.specs[other.kind])) {
          deepest = Math.max(deepest, Math.hypot(contact.x, contact.z));
        }
      });
    });
    return deepest;
  }

  private wet(body: VehicleBody, spec: VehicleSpec) {
    return bodyShape(spec).offsets.some((offset) =>
      isWet(
        this.world,
        body.x + Math.sin(body.heading) * offset,
        body.z + Math.cos(body.heading) * offset
      )
    );
  }

  /** The move would bring the body closer to someone who is already within arm's reach. */
  private crowds(body: VehicleBody, spec: VehicleSpec, near: Obstacles) {
    return near.pedestrians.some((person) => {
      const gap = distanceToBody(person.x, person.z, body, spec) - PEDESTRIAN_RADIUS;
      if (gap >= PERSON_CLEARANCE) return false;
      const earlier = distanceToBody(person.x, person.z, this.before, spec) - PEDESTRIAN_RADIUS;
      return gap < earlier;
    });
  }
}

/**
 * Free distance ahead along the steered path before the bumper reaches a person, or Infinity.
 * `direction` is 1 when driving forwards and -1 in reverse.
 */
export const pathToPerson = (
  body: VehicleBody,
  spec: VehicleSpec,
  person: Pedestrian,
  direction: 1 | -1
) => {
  const sin = Math.sin(body.heading);
  const cos = Math.cos(body.heading);
  const bend = curvature(body, spec) * direction;
  const lane = Math.max(0.45, spec.width / 2) + PEDESTRIAN_RADIUS + 0.45;
  const speed = Math.max(1, Math.abs(body.speed));

  const gapAt = (px: number, pz: number) => {
    const dx = px - body.x;
    const dz = pz - body.z;
    const along = (dx * sin + dz * cos) * direction;
    const left = dx * cos - dz * sin;
    if (along <= 0) return Infinity;
    let travelled = along;
    let aside = left;
    if (Math.abs(bend) > 1e-3) {
      const radius = 1 / Math.abs(bend);
      const inward = left * Math.sign(bend);
      travelled = Math.atan2(along, radius - inward) * radius;
      aside = radius - Math.hypot(along, radius - inward);
    }
    // The far corners of a long vehicle swing wide in a tight turn.
    const swing = (spec.length * spec.length * Math.abs(bend)) / 8;
    if (Math.abs(aside) > lane + swing) return Infinity;
    return Math.max(0, travelled - spec.length / 2 - PEDESTRIAN_RADIUS);
  };

  const now = gapAt(person.x, person.z);
  if (person.speed < 0.1) return now;
  const ahead = Math.hypot(person.x - body.x, person.z - body.z) / speed;
  const walked = person.speed * Math.min(ahead, 2.5);
  return Math.min(
    now,
    gapAt(
      person.x + Math.sin(person.heading) * walked,
      person.z + Math.cos(person.heading) * walked
    )
  );
};
