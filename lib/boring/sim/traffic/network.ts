import { angleDelta } from "lib/boring/world/geometry";
import { SIDEWALK_WIDTH, type Lane, type World } from "lib/boring/world/world";

import type { VehicleKind } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";
import { curveTrack, laneTrack, type Track, type TrackPose } from "./track";

export type LaneCrossing = { id: string; s: number };

/** A `Lane` plus what traffic needs to know about it. */
export type LaneLine = {
  index: number;
  lane: Lane;
  track: Track;
  opposite: LaneLine;
  /** Vehicles without right of way keep their nose behind this. */
  stop: number;
  /** A vehicle has left the junction behind once its tail is past this. */
  clear: number;
  crossings: LaneCrossing[];
  /** Ways on from the far end. */
  exits: Movement[];
  /** Until this time nobody chooses to drive or appear here, so a hold-up does not grow. */
  jammedUntil: number;
};

/** One way through a junction: leaves `from` at `start`, joins `to` at `end`. */
export type Movement = {
  /** -1 for a U-turn made up on the spot, away from any junction. */
  index: number;
  node: string | null;
  from: LaneLine;
  to: LaneLine;
  start: number;
  end: number;
  track: Track;
  /** Signed turn; positive is left. */
  angle: number;
  uTurn: boolean;
  /** False when the corner is too sharp to look right. Only used when nothing else leads on. */
  comfortable: boolean;
};

const CROSSING_SETBACK = 2.2;
/** Lane centres closer than this belong to the junction. */
const SHARED_GAP = 2.9;
const LONGEST_ZONE = 0.42;
const SETBACKS = [0, 2, 4, 6, 8, 11, 14];

const pose = (): TrackPose => ({ x: 0, z: 0, heading: 0 });
const tmpA = pose();
const tmpB = pose();

export const kerbLimit = (line: LaneLine, kind: VehicleKind) =>
  line.lane.road.width / 4 - VEHICLE_SPECS[kind].width / 2 - 0.2;

/** Drive lines, junction movements and routing, derived once from the world. */
export class TrafficNetwork {
  readonly lines: LaneLine[];
  readonly movements: Movement[] = [];
  private readonly byLane = new Map<string, LaneLine>();
  private readonly separations = new Map<number, number>();

  constructor(private readonly world: World) {
    this.lines = world.lanes.map((lane, index) => this.buildLine(lane, index));
    this.lines.forEach((line) => {
      const { road, dir } = line.lane;
      line.opposite = this.byLane.get(`${road.id}:${dir === 1 ? "b" : "f"}`)!;
    });
    this.addCrossings();
    this.lines.forEach((line) => this.addExits(line));
    this.measureZones();
  }

  line(laneId: string) {
    return this.byLane.get(laneId);
  }

  /** Smallest distance between the centre lines of two movements, junction zones included. */
  separation(a: Movement, b: Movement) {
    const low = Math.min(a.index, b.index);
    const key = low * this.movements.length + Math.max(a.index, b.index);
    let gap = this.separations.get(key);
    if (gap === undefined) {
      gap = Infinity;
      const other = this.sweep(b);
      this.sweep(a).forEach((p) => {
        other.forEach((q) => (gap = Math.min(gap!, Math.hypot(p.x - q.x, p.z - q.z))));
      });
      this.separations.set(key, gap);
    }
    return gap;
  }

  /** The way on from every lane towards `target`, by shortest drive. */
  routesTo(target: LaneLine) {
    const count = this.lines.length;
    const cost = new Float64Array(count).fill(Infinity);
    const next: (Movement | null)[] = new Array(count).fill(null);
    const done = new Uint8Array(count);
    const arriving = new Map<LaneLine, Movement[]>();
    this.movements.forEach((m) => arriving.set(m.to, [...(arriving.get(m.to) ?? []), m]));
    cost[target.index] = 0;
    for (;;) {
      let current = -1;
      for (let i = 0; i < count; i += 1) {
        if (!done[i] && cost[i] < (current < 0 ? Infinity : cost[current])) current = i;
      }
      if (current < 0) return { cost, next };
      done[current] = 1;
      arriving.get(this.lines[current])?.forEach((m) => {
        const drive = (current === target.index ? 0 : m.to.track.length) + m.track.length;
        const value = cost[current] + drive + (m.comfortable ? 0 : 150);
        if (value >= cost[m.from.index]) return;
        cost[m.from.index] = value;
        next[m.from.index] = m;
      });
    }
  }

  private buildLine(lane: Lane, index: number): LaneLine {
    const { road, dir, from, to } = lane;
    const centre = this.world.roadPath(road);
    const startTrim = Math.min(this.world.junctionRadius(from), centre.length * 0.3);
    const endTrim = Math.min(this.world.junctionRadius(to), centre.length * 0.3);
    const points = centre.slice(
      dir === 1 ? startTrim : centre.length - startTrim,
      dir === 1 ? centre.length - endTrim : endTrim
    );
    const track = laneTrack(points, road.width / 4);
    const line = {
      index,
      lane,
      track,
      stop: Math.max(track.length * (1 - LONGEST_ZONE), track.length - 1.5),
      clear: Math.min(track.length * LONGEST_ZONE, 1.5),
      crossings: [],
      exits: [],
      jammedUntil: 0,
    } as unknown as LaneLine;
    this.byLane.set(lane.id, line);
    return line;
  }

  private addCrossings() {
    this.world.crossings.forEach((crossing) => {
      const { x, z } = this.world.roadPath(crossing.road).at(crossing.s);
      ["f", "b"].forEach((dir) => {
        const line = this.byLane.get(`${crossing.road.id}:${dir}`)!;
        const { s } = line.track.project(x, z);
        line.crossings.push({ id: crossing.id, s });
        if (line.lane.to === crossing.node) line.stop = Math.min(line.stop, s - CROSSING_SETBACK);
        else line.clear = Math.max(line.clear, s + CROSSING_SETBACK);
      });
    });
    this.lines.forEach((line) => line.crossings.sort((a, b) => a.s - b.s));
  }

  private addExits(from: LaneLine) {
    this.world.lanesLeaving(from.lane.to).forEach((lane) => {
      const movement = this.connect(from, this.byLane.get(lane.id)!);
      this.movements.push(movement);
      from.exits.push(movement);
    });
  }

  /** Tight corners start earlier and end later, until the arc is wide enough and on the road. */
  private connect(from: LaneLine, to: LaneLine): Movement {
    let best: Movement | null = null;
    let bestScore = Infinity;
    for (const setback of SETBACKS) {
      const back = Math.min(setback, from.track.length * 0.35);
      const on = Math.min(setback, to.track.length * 0.35);
      const start = from.track.length - back;
      const a = from.track.at(start, tmpA);
      const b = to.track.at(on, tmpB);
      const track = curveTrack(a, b);
      const verge = this.vergeCut(track);
      const score = Math.max(0, 5 - track.tightest) * 2 + verge * 4 + setback * 0.05;
      if (score < bestScore) {
        bestScore = score;
        const angle = angleDelta(a.heading, b.heading);
        best = {
          index: this.movements.length,
          node: from.lane.to,
          from,
          to,
          start,
          end: on,
          track,
          angle,
          uTurn: to === from.opposite,
          comfortable: track.tightest > 3.2 && verge < 0.6 && Math.abs(angle) < 2.6,
        };
      }
      if (score < 0.5) break;
    }
    return best!;
  }

  /** Metres by which a small car's flank would cut over the pavement, at worst. */
  private vergeCut(track: Track) {
    let worst = 0;
    for (let s = 0; s <= track.length; s += 2) {
      const { x, z } = track.at(s, pose());
      if (this.world.onRoad(x, z, -0.8)) continue;
      worst = Math.max(worst, this.world.onRoad(x, z, 0) ? 0.5 : SIDEWALK_WIDTH);
    }
    return worst;
  }

  /** Where neighbouring roads run into each other, the junction reaches further back. */
  private measureZones() {
    const atNode = new Map<string, Movement[]>();
    this.movements.forEach((m) => atNode.set(m.node!, [...(atNode.get(m.node!) ?? []), m]));
    this.lines.forEach((line) => {
      const { track, lane } = line;
      const reach = track.length * LONGEST_ZONE;
      const others = (node: string, own: (m: Movement) => boolean) => {
        const tracks = atNode
          .get(node)!
          .filter((m) => !own(m) && !m.uTurn)
          .map((m) => m.track);
        this.lines.forEach((other) => {
          if (other.lane.road === lane.road) return;
          if (other.lane.from === node || other.lane.to === node) tracks.push(other.track);
        });
        return tracks;
      };
      const arriving = others(lane.to, (m) => m.from === line);
      for (let s = track.length; s > track.length - reach; s -= 1) {
        if (this.near(track, s, arriving)) line.stop = Math.min(line.stop, s - 1);
      }
      const leaving = others(lane.from, (m) => m.to === line);
      for (let s = 0; s < reach; s += 1) {
        if (this.near(track, s, leaving)) line.clear = Math.max(line.clear, s + 1);
      }
    });
    this.lines.forEach((line) => {
      line.exits.forEach((m) => {
        line.stop = Math.min(line.stop, m.start);
        if (!m.uTurn) m.to.clear = Math.max(m.to.clear, m.end);
      });
    });
  }

  private near(track: Track, s: number, others: Track[]) {
    const { x, z } = track.at(s, tmpA);
    return others.some((other) => {
      for (let t = 0; t <= other.length; t += 1.5) {
        const p = other.at(t, tmpB);
        const gap = Math.hypot(p.x - x, p.z - z);
        if (gap < SHARED_GAP) return true;
        // The line cannot come back faster than it is long.
        t += Math.max(0, gap - SHARED_GAP - 1.5);
      }
      return false;
    });
  }

  private sweep(m: Movement) {
    const points: TrackPose[] = [];
    for (let s = m.from.stop; s < m.start; s += 1.2) points.push(m.from.track.at(s, pose()));
    for (let s = 0; s < m.track.length; s += 1.2) points.push(m.track.at(s, pose()));
    for (let s = m.end; s < m.to.clear; s += 1.2) points.push(m.to.track.at(s, pose()));
    return points;
  }
}
