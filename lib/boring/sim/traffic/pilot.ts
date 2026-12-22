import type { Pedestrian, Player, Vehicle } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";
import { kerbLimit, type LaneLine, type Movement } from "./network";
import type { TrackPose } from "./track";

export type KerbSlot = { line: LaneLine; s: number };

/**
 * What is holding a vehicle up. `queue` is ordinary traffic and is only ever waited for;
 * `slow`, `parked`, `still` and `person` may be driven around once patience allows.
 */
export type Obstacle = "none" | "queue" | "slow" | "parked" | "still" | "person" | "crossing";

/** Anything that can stand in the way. */
export type Blocker = Vehicle | Pedestrian | Player;

/** The driver's side of a pooled vehicle. Slots are allocated once and reused with it. */
export type Pilot = {
  vehicle: Vehicle;
  /** Lane driven now, or the one just left while `turning`. */
  line: LaneLine;
  /** On `route[0]`'s curve rather than on the lane. */
  turning: boolean;
  /** Distance along the current line or curve. */
  s: number;
  /** Offset from it, positive towards the kerb, with its rate per metre driven. */
  lat: number;
  latTarget: number;
  slope: number;
  /** Heading relative to the line. */
  yaw: number;
  /** Next junction movements, nearest first. The first `granted` of them are cleared to go. */
  route: Movement[];
  granted: number;
  grantedAt: number;
  /** Junction space held: granted movements, plus those whose exit the tail has not cleared. */
  holds: Movement[];
  askedAt: number;
  /** Tightest constraint ahead: room left to use, and how fast its end is moving away. */
  room: number;
  roomSpeed: number;
  obstacle: Obstacle;
  blocker: Blocker | null;
  passing: Blocker | null;
  slot: KerbSlot | null;
  /** Waiting for a gap to leave the kerb. */
  merging: boolean;
  /** Seconds standing still behind the current obstacle, and standing still at all. */
  waited: number;
  stuckFor: number;
  nextPassAt: number;
  /** Personal fraction of the usual cruising speed. */
  pace: number;
  /** Seconds since a summons, or -1. */
  summonedFor: number;
  goal: { x: number; z: number } | null;
  /** Set once the player has been near a parked vehicle, which makes it recyclable. */
  visited: boolean;
};

export const createPilot = (vehicle: Vehicle): Pilot => ({
  vehicle,
  line: null as unknown as LaneLine,
  turning: false,
  s: 0,
  lat: 0,
  latTarget: 0,
  slope: 0,
  yaw: 0,
  route: [],
  granted: 0,
  grantedAt: 0,
  holds: [],
  askedAt: -1,
  room: Infinity,
  roomSpeed: 0,
  obstacle: "none",
  blocker: null,
  passing: null,
  slot: null,
  merging: false,
  waited: 0,
  stuckFor: 0,
  nextPassAt: 0,
  pace: 1,
  summonedFor: -1,
  goal: null,
  visited: false,
});

export const seat = (p: Pilot, line: LaneLine, s: number) => {
  p.line = line;
  p.s = s;
  p.turning = false;
  p.route.length = 0;
  p.granted = 0;
  p.holds.length = 0;
  p.askedAt = -1;
  p.room = Infinity;
  p.roomSpeed = 0;
  p.obstacle = "none";
  p.blocker = null;
  p.passing = null;
  p.slot = null;
  p.merging = false;
  p.waited = 0;
  p.stuckFor = 0;
  p.slope = 0;
  p.yaw = 0;
  p.summonedFor = -1;
  p.goal = null;
  p.lat = usualLat(p);
  p.latTarget = p.lat;
};

/** Close enough to its kerb slot to signal and slow down. */
export const isPullingOver = (p: Pilot) =>
  p.slot !== null && p.slot.line === p.line && !p.turning && p.slot.s - p.s < 32;

export const isDriving = (p: Pilot) => p.vehicle.active && p.vehicle.control === "traffic";

export const usualLat = (p: Pilot) =>
  Math.min(VEHICLE_SPECS[p.vehicle.kind].kerbBias, kerbLimit(p.line, p.vehicle.kind) - 0.05);

export const currentTrack = (p: Pilot) => (p.turning ? p.route[0].track : p.line.track);

/** Off its usual line, so others have to look at where it really is. */
export const isIrregular = (p: Pilot) =>
  p.passing !== null ||
  p.merging ||
  isPullingOver(p) ||
  (p.turning && p.route[0].uTurn) ||
  Math.abs(p.lat - usualLat(p)) > 0.6;

export const OFF_ROUTE = -1e9;

/**
 * Distance along `p`'s route to `other`, centre to centre. Negative when it is behind on the
 * same lane, and `OFF_ROUTE` when it is somewhere else.
 */
export const pathDistance = (p: Pilot, other: Pilot, limit: number) => {
  let base = -p.s;
  if (!p.turning) {
    if (!other.turning && other.line === p.line) return other.s - p.s;
    if (!p.route.length) return OFF_ROUTE;
    base += p.route[0].start;
  }
  for (let i = 0; i < p.route.length && base < limit; i += 1) {
    const movement = p.route[i];
    if (other.turning && other.route[0] === movement) return base + other.s;
    base += movement.track.length - movement.end;
    if (!other.turning && other.line === movement.to) return base + other.s;
    base += p.route[i + 1]?.start ?? Infinity;
  }
  return OFF_ROUTE;
};

/** Pose `ahead` metres further along the route, on the line itself. */
export const poseAhead = (p: Pilot, ahead: number, out: TrackPose) => {
  let s = p.s + ahead;
  if (!p.turning) {
    if (!p.route.length || s <= p.route[0].start) return p.line.track.at(s, out);
    s -= p.route[0].start;
  }
  for (let i = 0; i < p.route.length; i += 1) {
    const movement = p.route[i];
    if (s <= movement.track.length) return movement.track.at(s, out);
    s += movement.end - movement.track.length;
    const next = p.route[i + 1];
    if (!next || s <= next.start) return movement.to.track.at(s, out);
    s -= next.start;
  }
  return p.line.track.at(s, out);
};

/** The lane reached `ahead` metres further along the route. */
export const lineAhead = (p: Pilot, ahead: number) => {
  let s = p.s + ahead;
  if (!p.turning && (!p.route.length || s <= p.route[0].start)) return p.line;
  if (!p.turning) s -= p.route[0].start;
  for (let i = 0; i < p.route.length; i += 1) {
    const movement = p.route[i];
    s += movement.end - movement.track.length;
    const next = p.route[i + 1];
    if (!next || s <= next.start) return movement.to;
    s -= next.start;
  }
  return p.line;
};

/** Expected sideways offset `ahead` metres on, while easing towards `target`. */
export const latAhead = (p: Pilot, ahead: number, target: number) =>
  target + (p.lat - target) * Math.exp(-ahead / LAT_EASE);

export const LAT_EASE = 2.4;
