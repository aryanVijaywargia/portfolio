import type { FactId, MissionId } from "lib/boring/contract";
import type { World } from "lib/boring/world/world";

/**
 * Shared contract for the simulation systems.
 *
 * Every system is plain TypeScript, steps at a fixed 60 Hz, takes all randomness from
 * `ctx.random`, and mutates pooled entities in place. Renderers read these objects each frame
 * and never write to them.
 */
export type VehicleKind = "hatchback" | "auto" | "scooter" | "bus" | "bicycle";

/** Position is the centre of the footprint; the forward vector is [sin(heading), cos(heading)]. */
export type Vehicle = {
  id: number;
  /** False means the pooled slot is free: skip it everywhere. */
  active: boolean;
  kind: VehicleKind;
  /** 0 to 1, picks a colour. */
  tint: number;
  x: number;
  z: number;
  heading: number;
  /** Signed, along the heading, in m/s. */
  speed: number;
  /** Front wheel angle in radians, for drawing. */
  steer: number;
  /** Who decides where it goes. `none` is parked and empty. */
  control: "traffic" | "player" | "none";
  state: TrafficState;
  /** Someone is sitting in it. The player may only board when this is false. */
  occupied: boolean;
  /** The player has permission: parked for them, mission-owned, or lent by its driver. */
  consented: boolean;
  /** Exclusive claim, such as "ride-request" or a mission id. Null when free. */
  reservedBy: string | null;
  /** -1 left, 0 off, 1 right. */
  indicator: -1 | 0 | 1;
  braking: boolean;
  /** Broken down by a job: it rolls to a stop and will not drive. */
  stalled?: boolean;
};

export type TrafficState =
  | "cruise"
  | "approach-junction"
  | "yield"
  | "turn"
  | "pull-over"
  | "parked"
  | "recover";

export type PedestrianState =
  | "walk-route"
  | "wait-crossing"
  | "cross"
  | "idle"
  | "greet"
  | "driver-exit"
  | "step-back"
  | "recover";

export type Gesture = "none" | "namaste" | "wave" | "phone" | "chat" | "look" | "keys";

export type Pedestrian = {
  id: number;
  active: boolean;
  x: number;
  z: number;
  heading: number;
  speed: number;
  state: PedestrianState;
  gesture: Gesture;
  /** Seconds since the gesture began. */
  gestureTime: number;
  /** Advances with distance walked; drives the leg swing. */
  stride: number;
  /** 0 to 1, picks silhouette and clothing. */
  look: number;
};

export type PlayerMode =
  | "on-foot"
  | "requesting-ride"
  | "entering-vehicle"
  | "driving"
  | "exiting-vehicle"
  | "recovering"
  | "input-locked";

export type Player = {
  mode: PlayerMode;
  /** Follows the vehicle while driving. */
  x: number;
  z: number;
  heading: number;
  speed: number;
  vehicle: Vehicle | null;
  gesture: Gesture;
  gestureTime: number;
  /**
   * Drives the leg swing. Counted in walking metres: it grows by 0.75 with every step, however
   * long the steps get at a jog or a sprint.
   */
  stride: number;
  /** Last pose on a safe piece of road, for recovery. */
  safe: { x: number; z: number; heading: number };
};

/** One simulation step of input. Axes are -1 to 1. */
export type SimInput = {
  /** Steer or strafe: positive is screen right. */
  moveX: number;
  /** Throttle or walk: positive is forward or screen up. */
  moveY: number;
  run: boolean;
  handbrake: boolean;
  /** Edge-triggered: true for exactly one step. */
  interact: boolean;
  namaste: boolean;
  recover: boolean;
  /** Search by exact words (Q). Edge-triggered, like the two below. */
  scan?: boolean;
  /** Search by meaning (F). */
  meaning?: boolean;
  /** Skip the drive to the next job (T). */
  skip?: boolean;
  /** Camera yaw, so walking is camera-relative. Same convention as heading. */
  cameraYaw: number;
};

export type RidePhase =
  | "idle"
  | "greeting"
  | "declined"
  | "pulling-over"
  | "driver-exiting"
  | "keys"
  | "ready";

export type SimEvent =
  | { type: "caption"; text: string }
  | { type: "mode"; mode: PlayerMode }
  | { type: "vehicle-entered"; vehicle: number; kind: VehicleKind }
  | { type: "vehicle-exited"; vehicle: number }
  | { type: "exit-blocked" }
  | { type: "bump"; strength: number }
  | { type: "recovered" }
  | { type: "namaste" }
  | { type: "ride"; phase: RidePhase; vehicle: number | null }
  | { type: "goodwill"; amount: number; reason: string }
  | { type: "mission"; id: MissionId; phase: "started" | "checkpoint" | "done" }
  | { type: "fact"; id: FactId }
  | { type: "close-call"; pedestrian: number };

export type Density = { vehicles: number; pedestrians: number };

export type SimContext = {
  world: World;
  random: () => number;
  /** Simulated seconds since the start. */
  time: number;
  vehicles: Vehicle[];
  pedestrians: Pedestrian[];
  player: Player;
  density: Density;
  emit: (event: SimEvent) => void;
};

/** Traffic services used by the ride request, missions and the game shell. */
export interface TrafficApi {
  /** Advances every vehicle with `control === "traffic"`. */
  step(dt: number): void;
  /**
   * The best occupied, unreserved vehicle in reach of someone at `x, z` facing `heading` that
   * can stop safely, or null.
   */
  findRide(x: number, z: number, heading: number): Vehicle | null;
  /** Claims a vehicle and starts it towards a safe kerb slot. False when it cannot stop. */
  pullOver(vehicle: Vehicle, reservedBy: string): boolean;
  /** Drops the claim. An occupied vehicle drives on; an empty one stays parked. */
  release(vehicle: Vehicle): void;
  /** Guarantees a willing driver is on the way to `x, z`. Returns that vehicle. */
  summon(x: number, z: number, kind: VehicleKind, reservedBy: string): Vehicle | null;
  /** Adds a parked, consented, empty vehicle, or null when that spot is blocked. */
  park(kind: VehicleKind, x: number, z: number, heading: number): Vehicle | null;
  /** Hands a parked vehicle back to traffic with a driver aboard. */
  resume(vehicle: Vehicle): void;
  dispose(): void;
  debug(): TrafficDebug;
}

export type TrafficDebug = {
  active: number;
  pooled: number;
  recovered: number;
  vehicles: {
    id: number;
    kind: VehicleKind;
    lane: string | null;
    state: TrafficState;
    stuckFor: number;
  }[];
};

/** Pedestrian services used by the ride request and traffic. */
export interface PedestrianApi {
  step(dt: number): void;
  /** True while someone is on, or stepping onto, this crossing. */
  crossingBusy(crossingId: string): boolean;
  /** Puts a person on the pavement under the caller's control, or null when the pool is full. */
  spawnScripted(x: number, z: number, heading: number): Pedestrian | null;
  /** Scripted movement: walks towards the target and returns true on arrival. */
  walkTo(pedestrian: Pedestrian, x: number, z: number, dt: number): boolean;
  /** Gives a scripted person back to ambient life from where they stand. */
  releaseScripted(pedestrian: Pedestrian): void;
  despawn(pedestrian: Pedestrian): void;
  dispose(): void;
}

export interface RideRequestApi {
  readonly phase: RidePhase;
  readonly vehicle: Vehicle | null;
  /** Handles the Namaste action and runs the consent sequence. */
  step(dt: number, input: SimInput): void;
  /** Makes the next request certain to be accepted, for missions. */
  guarantee(kind: VehicleKind, by: string): void;
  cancel(): void;
}
