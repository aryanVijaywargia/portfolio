import { angleDelta } from "lib/boring/world/geometry";
import { SIDEWALK_WIDTH, type Pose, type World } from "lib/boring/world/world";

import { findSafeExit, type ExitPose } from "./safe-exit";
import type { Pedestrian, Player, PlayerMode, SimContext, SimInput, Vehicle } from "./types";
import { applyControls, approach, bodyFits, BodySweeper, distanceToBody, isWet, pathToPerson, resolveVehicles, yawRate, type Obstacles, type VehicleBody } from "./vehicle-dynamics";
import { VEHICLE_SPECS, type VehicleSpec } from "./vehicle-specs";

export const WALK_SPEED = 2;
export const JOG_SPEED = 5.5;
export const SPRINT_SPEED = 9;
/** Below this much stick the player walks. */
const WALK_STICK = 0.5;
/** `stride` counts walking metres, so that one step is this much of it at any speed. */
const WALK_STEP = 0.75;
const DEAD_STICK = 0.08;
const ACCELERATION = 30;
const STOPPING = 40;
/** Fastest turn towards the way of travel, rad/s, and how sharply it eases in at the end. */
const TURN_SPEED = 14;
const TURN_EASE = 18;
export const PLAYER_RADIUS = 0.35;
export const BOARD_SECONDS = 0.5;
export const BOARD_REACH = 3.2;
export const RECOVER_SECONDS = 0.8;
/** The pose changes this far into a recovery, while the shell has the screen covered. */
const RECOVER_MOVE_AT = 0.4;
const GESTURE_SECONDS = 1.6;
const PERSON_GAP = 0.6;
const STOP_GAP = 1.1;

const NO_INPUT: SimInput = {
  moveX: 0,
  moveY: 0,
  run: false,
  handbrake: false,
  interact: false,
  namaste: false,
  recover: false,
  cameraYaw: 0,
};

export const createPlayer = (x: number, z: number, heading: number): Player => ({
  mode: "on-foot",
  x,
  z,
  heading,
  speed: 0,
  vehicle: null,
  gesture: "none",
  gestureTime: 0,
  stride: 0,
  safe: { x, z, heading },
});

/** Metres per step at a speed: 0.75 walking, 1.5 jogging, 2.3 sprinting. */
export const stepLength = (speed: number) =>
  speed < JOG_SPEED
    ? 0.75 + 0.75 * Math.max(0, (speed - WALK_SPEED) / (JOG_SPEED - WALK_SPEED))
    : 1.5 + 0.8 * Math.min(1, (speed - JOG_SPEED) / (SPRINT_SPEED - JOG_SPEED));

/** World direction for a stick position, relative to where the camera looks. */
export const cameraRelative = (moveX: number, moveY: number, yaw: number) => {
  const sin = Math.sin(yaw);
  const cos = Math.cos(yaw);
  // Screen right is the opposite of left of travel, which is [cos, -sin].
  const x = sin * moveY - cos * moveX;
  const z = cos * moveY + sin * moveX;
  const length = Math.hypot(x, z);
  return length > 1 ? { x: x / length, z: z / length } : { x, z };
};

/** The left-hand lane at the nearest road, pointing whichever way is closer to `heading`. */
const lanePose = (world: World, x: number, z: number, heading: number) => {
  const hit = world.nearestRoad(x, z, 600);
  if (!hit) return null;
  const along = Math.cos(angleDelta(hit.heading, heading)) >= 0;
  const facing = along ? hit.heading : hit.heading + Math.PI;
  const offset = hit.road.width / 4;
  return {
    x: hit.x + Math.cos(facing) * offset,
    z: hit.z - Math.sin(facing) * offset,
    heading: facing,
  };
};

export class PlayerSystem {
  private velocityX = 0;
  private velocityZ = 0;
  /** Seconds in the current timed mode. */
  private timer = 0;
  private lockedFrom: PlayerMode | null = null;
  private recoverAsked = false;
  private leaving = false;
  private moved = false;
  private exit: ExitPose | null = null;
  private from = { x: 0, z: 0, heading: 0 };
  private sinceSafe = 0;
  private sinceContact = Infinity;
  private held = false;
  private readonly body: VehicleBody = { x: 0, z: 0, heading: 0, speed: 0, slip: 0, steer: 0 };
  private readonly near: Obstacles = { vehicles: [], pedestrians: [] };
  private readonly sweeper: BodySweeper;

  constructor(private readonly ctx: SimContext) {
    this.sweeper = new BodySweeper(ctx.world, VEHICLE_SPECS);
    const { x, z, heading } = ctx.player.safe;
    const start = lanePose(ctx.world, x, z, heading);
    if (start) ctx.player.safe = start;
  }

  step(dt: number, wanted: SimInput) {
    const { player } = this.ctx;
    const input = this.held ? NO_INPUT : wanted;
    this.sinceContact += dt;
    this.advanceGesture(dt);
    if (input.recover) this.recoverAsked = true;
    if (this.isLost()) this.recoverAsked = true;

    switch (player.mode) {
      case "on-foot":
      case "requesting-ride":
        if (this.recoverAsked) this.beginRecovery();
        else if (!input.interact || !this.board()) this.walk(dt, input);
        break;
      case "driving":
        if (this.recoverAsked) this.beginRecovery();
        else if (this.held) this.brakeStep(dt);
        else this.driveStep(dt, input);
        break;
      case "entering-vehicle":
        this.enterStep(dt);
        break;
      case "exiting-vehicle":
        this.exitStep(dt);
        break;
      case "recovering":
        this.recoverStep(dt);
        break;
      case "input-locked":
        this.idleStep(dt);
        break;
    }
    if (player.mode === "driving" || player.mode === "on-foot") this.rememberSafePose(dt);
  }

  /** Vehicle the player could board now, for the prompt. */
  boardable(): Vehicle | null {
    const { player, vehicles } = this.ctx;
    if (player.mode !== "on-foot" && player.mode !== "requesting-ride") return null;
    let best: Vehicle | null = null;
    let nearest = Infinity;
    vehicles.forEach((vehicle) => {
      if (!vehicle.active || vehicle.control !== "none") return;
      if (
        vehicle.occupied ||
        !vehicle.consented ||
        vehicle.stalled ||
        Math.abs(vehicle.speed) > 0.5
      )
        return;
      const spec = VEHICLE_SPECS[vehicle.kind];
      const distance =
        distanceToBody(player.x, player.z, vehicle, spec) + Math.max(0.45, spec.width / 2);
      if (distance > BOARD_REACH || distance >= nearest) return;
      nearest = distance;
      best = vehicle;
    });
    return best;
  }

  /** Shell calls this around briefings, dialogue and pause; restores the previous mode. */
  setLocked(locked: boolean) {
    const { player } = this.ctx;
    if (locked) {
      if (player.mode === "input-locked") return;
      this.lockedFrom = player.mode;
      this.leaving = false;
      this.setMode("input-locked");
    } else if (player.mode === "input-locked") {
      const back = this.lockedFrom ?? (player.vehicle ? "driving" : "on-foot");
      this.lockedFrom = null;
      this.setMode(back);
    }
  }

  /** For jobs: the player stops, on foot or in a vehicle, and stays there until released. */
  hold(on: boolean) {
    this.held = on;
  }

  get isHeld() {
    return this.held;
  }

  /** For jobs: cuts to a pose at once, at the wheel when a vehicle is given. */
  place(pose: Pose, vehicle: Vehicle | null) {
    const { player } = this.ctx;
    const left = player.vehicle;
    if (left && left !== vehicle) {
      Object.assign(left, { control: "none", occupied: false, state: "parked" });
      Object.assign(left, { speed: 0, steer: 0, braking: false });
    }
    Object.assign(player, { x: pose.x, z: pose.z, heading: pose.heading, speed: 0, vehicle });
    this.velocityX = 0;
    this.velocityZ = 0;
    this.leaving = false;
    this.recoverAsked = false;
    this.exit = null;
    if (vehicle) {
      Object.assign(vehicle, { control: "player", occupied: true, indicator: 0 });
      player.safe = { ...pose };
      this.returnToSafePose();
    } else {
      const free = this.ctx.world.resolveCircle(pose.x, pose.z, PLAYER_RADIUS);
      player.x = free.x;
      player.z = free.z;
    }
    const mode = vehicle ? "driving" : "on-foot";
    if (player.mode === "input-locked") this.lockedFrom = mode;
    else if (player.mode !== mode) this.setMode(mode);
  }

  /** Takes effect on the next step in which the player is walking or driving. */
  recover() {
    this.recoverAsked = true;
  }

  private setMode(mode: PlayerMode) {
    this.ctx.player.mode = mode;
    this.ctx.emit({ type: "mode", mode });
  }

  private advanceGesture(dt: number) {
    const { player } = this.ctx;
    if (player.gesture === "none") return;
    player.gestureTime += dt;
    if (player.gestureTime < GESTURE_SECONDS) return;
    player.gesture = "none";
    player.gestureTime = 0;
  }

  private isLost() {
    const { player, world } = this.ctx;
    const { x, z, heading } = player.vehicle ?? player;
    if (!Number.isFinite(x + z + heading)) return true;
    const { minX, minZ, maxX, maxZ } = world.data.bounds;
    return x < minX || x > maxX || z < minZ || z > maxZ || isWet(world, x, z);
  }

  private gather(x: number, z: number, reach: number, own: Vehicle | null) {
    const { vehicles, pedestrians } = this.ctx;
    this.near.vehicles.length = 0;
    this.near.pedestrians.length = 0;
    vehicles.forEach((other) => {
      if (other === own || !other.active) return;
      if (Math.hypot(other.x - x, other.z - z) < reach) this.near.vehicles.push(other);
    });
    pedestrians.forEach((person) => {
      if (!person.active) return;
      if (Math.hypot(person.x - x, person.z - z) < reach) this.near.pedestrians.push(person);
    });
  }

  // On foot

  private walk(dt: number, input: SimInput) {
    const { player } = this.ctx;
    const stick = Math.min(1, Math.hypot(input.moveX, input.moveY));
    const moving = stick > DEAD_STICK;
    const direction = cameraRelative(input.moveX, input.moveY, input.cameraYaw);
    const facing = moving ? Math.atan2(direction.x, direction.z) : player.heading;
    let pace = 0;
    if (moving) pace = stick < WALK_STICK ? WALK_SPEED : input.run ? SPRINT_SPEED : JOG_SPEED;
    const gapX = Math.sin(facing) * pace - this.velocityX;
    const gapZ = Math.cos(facing) * pace - this.velocityZ;
    const gap = Math.hypot(gapX, gapZ);
    const change = Math.min(gap, (moving ? ACCELERATION : STOPPING) * dt);
    if (gap > 1e-6) {
      this.velocityX += (gapX / gap) * change;
      this.velocityZ += (gapZ / gap) * change;
    }
    this.moveOnFoot(dt);
    const turn = angleDelta(player.heading, facing) * (1 - Math.exp(-TURN_EASE * dt));
    player.heading += Math.max(-TURN_SPEED * dt, Math.min(TURN_SPEED * dt, turn));
    player.speed = Math.hypot(this.velocityX, this.velocityZ);
    player.stride += (player.speed * dt * WALK_STEP) / stepLength(player.speed);
  }

  private moveOnFoot(dt: number) {
    const { player, world } = this.ctx;
    const startX = player.x;
    const startZ = player.z;
    const at = { x: startX + this.velocityX * dt, z: startZ + this.velocityZ * dt };
    this.gather(startX, startZ, 8, null);
    this.passPeople(at, dt);
    const keepApart = (person: Pedestrian) => {
      const dx = at.x - person.x;
      const dz = at.z - person.z;
      const gap = Math.hypot(dx, dz);
      const before = Math.hypot(startX - person.x, startZ - person.z);
      const keep = Math.min(PERSON_GAP, before);
      if (gap >= keep || gap < 1e-6) return;
      at.x = person.x + (dx / gap) * keep;
      at.z = person.z + (dz / gap) * keep;
    };
    // Twice, because leaving one person can lead into the next.
    this.near.pedestrians.forEach(keepApart);
    this.near.pedestrians.forEach(keepApart);
    resolveVehicles(at, PLAYER_RADIUS, this.near.vehicles, VEHICLE_SPECS);
    const free = world.resolveCircle(at.x, at.z, PLAYER_RADIUS);
    // Squeezed between two walls, one can throw the player into the other: stay put instead.
    const thrown =
      Math.hypot(free.x - startX, free.z - startZ) >
        Math.hypot(this.velocityX, this.velocityZ) * dt + 0.1 &&
      world.isClear(startX, startZ, 0.02);
    if (thrown || isWet(world, free.x, free.z)) {
      this.velocityX = 0;
      this.velocityZ = 0;
      return;
    }
    player.x = free.x;
    player.z = free.z;
    const speed = Math.hypot(this.velocityX, this.velocityZ);
    const doneX = (free.x - startX) / dt;
    const doneZ = (free.z - startZ) / dt;
    const done = Math.hypot(doneX, doneZ);
    const scale = done > speed ? speed / done : 1;
    this.velocityX = doneX * scale;
    this.velocityZ = doneZ * scale;
  }

  /** Veers a little to run past someone instead of stopping against them. */
  private passPeople(at: { x: number; z: number }, dt: number) {
    const speed = Math.hypot(this.velocityX, this.velocityZ);
    if (speed < 1) return;
    const sin = this.velocityX / speed;
    const cos = this.velocityZ / speed;
    this.near.pedestrians.forEach((person) => {
      const dx = person.x - at.x;
      const dz = person.z - at.z;
      const ahead = dx * sin + dz * cos;
      const left = dx * cos - dz * sin;
      const short = PERSON_GAP + 0.1 - Math.abs(left);
      if (ahead < 0 || ahead > 0.6 + speed * 0.3 || short <= 0) return;
      const shift = Math.min(short, speed * 0.45 * dt) * (left < 0 ? 1 : -1);
      at.x += cos * shift;
      at.z -= sin * shift;
    });
  }

  // Boarding and leaving

  private board() {
    const vehicle = this.boardable();
    if (!vehicle) return false;
    const { player } = this.ctx;
    vehicle.control = "player";
    vehicle.occupied = true;
    vehicle.speed = 0;
    vehicle.steer = 0;
    vehicle.indicator = 0;
    player.vehicle = vehicle;
    player.speed = 0;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.from = { x: player.x, z: player.z, heading: player.heading };
    this.timer = 0;
    this.setMode("entering-vehicle");
    return true;
  }

  private slide(from: Pose, to: Pose, t: number) {
    const { player } = this.ctx;
    const eased = t * t * (3 - 2 * t);
    player.x = from.x + (to.x - from.x) * eased;
    player.z = from.z + (to.z - from.z) * eased;
    player.heading = from.heading + angleDelta(from.heading, to.heading) * eased;
  }

  private enterStep(dt: number) {
    const vehicle = this.ctx.player.vehicle!;
    this.timer += dt;
    this.slide(this.from, vehicle, Math.min(1, this.timer / BOARD_SECONDS));
    if (this.timer < BOARD_SECONDS) return;
    this.body.slip = 0;
    this.body.steer = 0;
    this.leaving = false;
    this.setMode("driving");
    this.ctx.emit({ type: "vehicle-entered", vehicle: vehicle.id, kind: vehicle.kind });
  }

  private tryExit(vehicle: Vehicle) {
    this.leaving = false;
    this.exit = findSafeExit(this.ctx, vehicle);
    if (!this.exit) {
      this.ctx.emit({ type: "exit-blocked" });
      return;
    }
    vehicle.speed = 0;
    vehicle.steer = 0;
    vehicle.braking = false;
    this.from = { x: vehicle.x, z: vehicle.z, heading: vehicle.heading };
    this.ctx.player.speed = 0;
    this.timer = 0;
    this.setMode("exiting-vehicle");
  }

  private exitStep(dt: number) {
    const { player } = this.ctx;
    const vehicle = player.vehicle!;
    this.timer += dt;
    this.slide(this.from, this.exit!, Math.min(1, this.timer / BOARD_SECONDS));
    if (this.timer < BOARD_SECONDS) return;
    vehicle.control = "none";
    vehicle.occupied = false;
    vehicle.state = "parked";
    player.vehicle = null;
    this.exit = null;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.setMode("on-foot");
    this.ctx.emit({ type: "vehicle-exited", vehicle: vehicle.id });
  }

  // Driving

  private driveStep(dt: number, input: SimInput) {
    const { player, world } = this.ctx;
    const vehicle = player.vehicle!;
    const spec = VEHICLE_SPECS[vehicle.kind];
    const { body } = this;
    body.x = vehicle.x;
    body.z = vehicle.z;
    body.heading = vehicle.heading;
    body.speed = vehicle.speed;
    if (input.interact) this.leaving = !this.leaving;

    let throttle = this.leaving ? -Math.sign(body.speed) : input.moveY;
    // A dead engine still has brakes.
    if (vehicle.stalled && throttle * body.speed >= 0) throttle = 0;
    const slowing = input.handbrake || throttle * body.speed < 0;
    const offRoad = !world.onRoad(body.x, body.z, 0.5);
    applyControls(
      body,
      spec,
      { throttle, turn: input.moveX, handbrake: input.handbrake, offRoad },
      dt
    );
    this.gather(body.x, body.z, spec.length + 28, vehicle);
    const yielding = this.yieldToPeople(spec, Math.sign(throttle), dt);

    let yaw = yawRate(body, spec, input.handbrake);
    // Against a wall the wheels cannot roll, so let the player swing the nose free.
    const pinned = this.sinceContact < 0.4 && Math.abs(body.speed) < 3;
    if (pinned && Math.abs(throttle) > 0.2) yaw -= input.moveX * Math.sign(throttle) * 0.9;

    const { touched, impact } = this.sweeper.sweep(body, spec, yaw, this.near, dt);
    if (touched) {
      if (impact > 1.5 && this.sinceContact > 0.35) {
        this.ctx.emit({ type: "bump", strength: Math.min(1, impact / 15) });
      }
      this.sinceContact = 0;
    }
    vehicle.x = body.x;
    vehicle.z = body.z;
    vehicle.heading = body.heading;
    vehicle.speed = body.speed;
    vehicle.steer = body.steer;
    vehicle.braking = slowing || yielding;
    player.x = body.x;
    player.z = body.z;
    player.heading = body.heading;
    player.speed = body.speed;
    if (this.leaving && Math.abs(body.speed) < 0.5) this.tryExit(vehicle);
  }

  /** Slows for anyone on the path ahead early enough to stop short of them. */
  private yieldToPeople(spec: VehicleSpec, pushing: number, dt: number) {
    const { body } = this;
    const direction = Math.abs(body.speed) > 0.05 ? Math.sign(body.speed) : pushing;
    if (!direction) return false;
    let room = Infinity;
    this.near.pedestrians.forEach((person) => {
      room = Math.min(room, pathToPerson(body, spec, person, direction as 1 | -1));
    });
    const speed = Math.abs(body.speed);
    const safe = Math.sqrt(1.6 * spec.braking * Math.max(0, room - STOP_GAP));
    // Come to a clean stop instead of creeping the last few centimetres.
    const allowed = safe < 0.3 ? 0 : safe;
    if (speed <= allowed) return false;
    body.speed = direction * approach(speed, allowed, spec.braking * 2.5 * dt);
    return true;
  }

  // Recovery

  private rememberSafePose(dt: number) {
    const { player, world } = this.ctx;
    this.sinceSafe += dt;
    if (this.sinceSafe < 1) return;
    this.sinceSafe = 0;
    if (!world.onRoad(player.x, player.z, player.vehicle ? 0 : SIDEWALK_WIDTH)) return;
    const pose = lanePose(world, player.x, player.z, player.heading);
    const spec = VEHICLE_SPECS[player.vehicle?.kind ?? "hatchback"];
    if (pose && this.isFree(pose, spec, player.vehicle)) player.safe = pose;
  }

  private isFree(pose: Pose, spec: VehicleSpec, own: Vehicle | null) {
    const { world, vehicles, pedestrians } = this.ctx;
    const reach = spec.length / 2 + 1;
    return (
      bodyFits(world, pose, spec, 0.1) &&
      vehicles.every((other) => {
        if (other === own || !other.active) return true;
        const room = reach + VEHICLE_SPECS[other.kind].length / 2;
        return Math.hypot(other.x - pose.x, other.z - pose.z) > room;
      }) &&
      pedestrians.every((p) => !p.active || distanceToBody(p.x, p.z, pose, spec) > 0.8)
    );
  }

  private beginRecovery() {
    this.recoverAsked = false;
    this.leaving = false;
    this.moved = false;
    this.timer = 0;
    this.velocityX = 0;
    this.velocityZ = 0;
    this.ctx.player.speed = 0;
    if (this.ctx.player.vehicle) this.ctx.player.vehicle.speed = 0;
    this.setMode("recovering");
  }

  private recoverStep(dt: number) {
    const { player } = this.ctx;
    this.timer += dt;
    this.recoverAsked = false;
    if (!this.moved && this.timer >= RECOVER_MOVE_AT) {
      this.moved = true;
      this.returnToSafePose();
    }
    if (this.timer < RECOVER_SECONDS) return;
    this.setMode(player.vehicle ? "driving" : "on-foot");
    this.ctx.emit({ type: "recovered" });
  }

  private returnToSafePose() {
    const { player } = this.ctx;
    const { vehicle } = player;
    const pose = vehicle
      ? this.freeLanePose(VEHICLE_SPECS[vehicle.kind], vehicle)
      : this.kerbPose(player.safe);
    player.x = pose.x;
    player.z = pose.z;
    player.heading = pose.heading;
    if (!vehicle) return;
    vehicle.x = pose.x;
    vehicle.z = pose.z;
    vehicle.heading = pose.heading;
    vehicle.speed = 0;
    vehicle.steer = 0;
    vehicle.braking = false;
    this.body.slip = 0;
    this.body.steer = 0;
    this.sinceContact = Infinity;
  }

  /** The safe pose, or the closest free stretch of the same road when something is parked there. */
  private freeLanePose(spec: VehicleSpec, own: Vehicle): Pose {
    const { safe } = this.ctx.player;
    for (let distance = 0; distance <= 80; distance += 5) {
      for (const along of distance ? [-distance, distance] : [0]) {
        const x = safe.x + Math.sin(safe.heading) * along;
        const z = safe.z + Math.cos(safe.heading) * along;
        const pose = along ? lanePose(this.ctx.world, x, z, safe.heading) : safe;
        if (pose && this.isFree(pose, spec, own)) return pose;
      }
    }
    return safe;
  }

  /** The pavement beside a lane pose, so that nobody on foot is put back into traffic. */
  private kerbPose(lane: Pose): Pose {
    const { world } = this.ctx;
    const width = world.nearestRoad(lane.x, lane.z, 20)?.road.width ?? 0;
    const out = width / 4 + 1.3;
    const x = lane.x + Math.cos(lane.heading) * out;
    const z = lane.z - Math.sin(lane.heading) * out;
    return world.isClear(x, z, PLAYER_RADIUS + 0.1) ? { x, z, heading: lane.heading } : lane;
  }

  /** Input is locked: come to rest where we are. */
  private idleStep(dt: number) {
    const { player } = this.ctx;
    if (this.lockedFrom === "driving") {
      this.brakeStep(dt);
    } else if (this.lockedFrom === "on-foot" || this.lockedFrom === "requesting-ride") {
      this.walk(dt, NO_INPUT);
    }
  }

  private brakeStep(dt: number) {
    const { speed } = this.ctx.player.vehicle!;
    this.driveStep(dt, { ...NO_INPUT, moveY: -Math.sign(speed) });
  }
}
