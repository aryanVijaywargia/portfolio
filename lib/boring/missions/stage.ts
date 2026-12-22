import { FACTS } from "content/boring/facts";
import type { FactId, MissionCtx, MissionId, MissionView, Pose, PropView, Site } from "lib/boring/contract";
import type { Point2 } from "lib/boring/map/types";
import type { Pedestrian, Player, SimInput, Vehicle } from "lib/boring/sim/types";
import { VEHICLE_SPECS } from "lib/boring/sim/vehicle-specs";
import { angleDelta } from "lib/boring/world/geometry";

import { Speech } from "./speech";

/** Stop inside this many metres of a ring's centre. It covers both lanes and the kerb. */
export const RING_RADIUS = 5;
/** Rings that only need passing are a little more forgiving. */
export const PASS_RADIUS = 7;
const STOPPED = 1;
/** Once someone has stopped, this much creeping does not start the wait again. */
const ROLLED_ON = 2;
/** Within this of the goal it is quicker to walk than to fetch a vehicle. */
const WALKABLE = 25;
/** Beyond this a parked vehicle is not worth going back for. */
const RIDE_IN_SIGHT = 90;
/** A free vehicle this close to a job's start will do, so no second one is parked. */
const RIDE_AT_HAND = 25;
/** Pushing this long without moving earns a reminder of R. */
const JAMMED_SECONDS = 5;
const WAVE_NEAR = 30;
const WAVE_EVERY = 5;
/** Job people leave once the player is this far off, so nobody vanishes in view. */
const OUT_OF_SIGHT = 45;
/** The prop that follows the player. */
export const IN_HAND = "in-hand";

export type PromptKey = NonNullable<MissionView["prompt"]>["key"];
type Prompt = NonNullable<MissionView["prompt"]>;

export const gap = (a: { x: number; z: number }, p: Point2) => Math.hypot(a.x - p[0], a.z - p[1]);

export const isDriving = (player: Player) => player.mode === "driving";
export const isOnFoot = (player: Player) =>
  player.mode === "on-foot" || player.mode === "requesting-ride";

const isFree = (vehicle: Vehicle) =>
  vehicle.active &&
  vehicle.control === "none" &&
  !vehicle.occupied &&
  vehicle.consented &&
  !vehicle.stalled;

/** A point beside a site, `across` metres to its left as it faces the road. */
export const beside = (site: Site, across: number): Pose => ({
  x: site.p[0] + Math.cos(site.heading) * across,
  z: site.p[1] - Math.sin(site.heading) * across,
  heading: site.heading,
});

/**
 * What the jobs are played on. It owns the view and turns "go there", "say this" and "wait for
 * E" into view changes, so that a job reads as a script.
 */
export class Stage {
  readonly view: MissionView;
  readonly speech = new Speech();
  readonly player: Player;
  /** Length of the current step. */
  dt = 0;
  /** The vehicle R brings back: the last one the player drove. */
  ride: Vehicle | null = null;
  private jammed = 0;
  private pressed: PromptKey | null = null;
  private wanted: Prompt | null = null;
  private readonly props: PropView[] = [];
  private readonly people = new Map<string, Pedestrian>();
  private readonly leaving = new Map<string, Pedestrian>();
  private readonly claimed: Vehicle[] = [];

  constructor(readonly ctx: MissionCtx) {
    this.player = ctx.sim.player;
    this.view = {
      active: null,
      objective: "",
      marker: null,
      seconds: 0,
      meter: null,
      stamps: null,
      line: null,
      prompt: null,
      props: this.props,
      open: [],
      done: [],
      facts: [],
    };
  }

  // Each step

  begin(dt: number, input: SimInput) {
    this.dt = dt;
    // A key counts only when its prompt was already up, so an early press does nothing.
    const key = this.view.prompt?.key;
    const down =
      (key === "E" && input.interact) ||
      (key === "Q" && input.scan) ||
      (key === "F" && input.meaning);
    this.pressed = key && down ? key : null;
    this.wanted = null;
    this.speech.step(dt);
    if (isDriving(this.player) && !this.player.vehicle!.stalled) this.ride = this.player.vehicle;
    const pushing = isDriving(this.player) && Math.abs(input.moveY) > 0.1;
    if (Math.abs(this.player.speed) > 1) this.jammed = 0;
    else if (pushing) this.jammed += dt;
    this.wave();
  }

  end() {
    const { view, wanted } = this;
    if (view.prompt?.key !== wanted?.key || view.prompt?.text !== wanted?.text) {
      view.prompt = wanted;
    }
    view.line = this.speech.current;
    const held = this.prop(IN_HAND);
    if (held) Object.assign(held, { x: this.player.x, z: this.player.z });
  }

  // Asking the player for something

  /** Shows a prompt for this step, unless one is already up. True when it was just answered. */
  offer(key: PromptKey, text: string) {
    if (this.wanted) return false;
    this.wanted = { key, text };
    if (this.pressed !== key || this.view.prompt?.text !== text) return false;
    this.speech.moveOn();
    return true;
  }

  dropPrompt() {
    this.wanted = null;
  }

  get asking() {
    return this.wanted !== null;
  }

  lead(objective: string, to: Point2 | null) {
    const { view } = this;
    view.objective = objective;
    if (!to) view.marker = null;
    else if (view.marker?.[0] !== to[0] || view.marker[1] !== to[1]) view.marker = [to[0], to[1]];
  }

  /** Leads to a place by road, by way of a vehicle when the player is far away without one. */
  leadByRoad(name: string, to: Point2) {
    const { player } = this;
    if (player.vehicle?.stalled) {
      this.lead("This auto is dead. Get out", to);
      return;
    }
    if (player.vehicle && this.view.active && this.jammed > JAMMED_SECONDS) {
      this.lead("Stuck? Press R to go back to the last stop", to);
      return;
    }
    const distance = gap(player, to);
    if (player.vehicle || distance < WALKABLE) {
      this.lead(`${player.vehicle ? "Drive" : "Go"} to ${name}`, to);
      return;
    }
    let nearest: Vehicle | null = null;
    let reach = Math.min(distance, RIDE_IN_SIGHT);
    this.ctx.sim.vehicles.forEach((vehicle) => {
      const away = Math.hypot(vehicle.x - player.x, vehicle.z - player.z);
      if (away >= reach || !isFree(vehicle)) return;
      reach = away;
      nearest = vehicle;
    });
    if (nearest) this.lead(...rideObjective(nearest));
    else if (this.view.active) this.lead(`Walk to ${name}, or press R for your auto`, to);
    else this.lead(`Walk to ${name}`, to);
  }

  // Scripts. One `yield` is one simulation step.

  *wait(seconds: number, label?: string) {
    const meter = label ? { label, value: 0, of: seconds } : null;
    if (meter) this.view.meter = meter;
    let time = 0;
    while (time < seconds - 1e-6) {
      yield;
      time += this.dt;
      if (meter) meter.value = Math.min(seconds, time);
    }
    if (meter) meter.value = seconds;
  }

  *press(key: PromptKey, text: string) {
    while (!this.offer(key, text)) yield;
  }

  /** Until the player stands still in the ring for `seconds`. Any vehicle, or none, will do. */
  *stopIn(site: Site, name: string, seconds = 0, label = "") {
    this.ring(site, 1);
    let held = 0;
    const meter = { label, value: 0, of: seconds };
    for (;;) {
      this.leadByRoad(name, site.roadP);
      const near = gap(this.player, site.roadP) < RING_RADIUS;
      const limit = held ? ROLLED_ON : STOPPED;
      const still = this.isSettled() && Math.abs(this.player.speed) < limit;
      if (near && seconds && still) this.lead("Wait here", site.roadP);
      else if (near && this.player.vehicle) this.lead("Stop in the ring", site.roadP);
      held = near && still ? held + this.dt : 0;
      if (seconds) {
        meter.value = Math.min(seconds, held);
        this.view.meter = held ? meter : null;
      }
      if (near && still && held >= seconds - 1e-6) break;
      yield;
    }
    this.view.meter = null;
    this.drop(`ring-${site.id}`);
  }

  *passThrough(site: Site, name: string) {
    this.ring(site, 1);
    while (gap(this.player, site.roadP) >= PASS_RADIUS) {
      this.leadByRoad(name, site.roadP);
      yield;
    }
    this.drop(`ring-${site.id}`);
  }

  isSettled() {
    return isDriving(this.player) || isOnFoot(this.player);
  }

  say(who: string, text: string) {
    this.speech.say(who, text);
  }

  learn(id: FactId) {
    if (this.view.facts.includes(id)) return;
    this.view.facts.push(id);
    this.ctx.sim.emit({ type: "fact", id: FACTS[id].id });
  }

  // Things in the world

  put(prop: PropView) {
    const existing = this.props.find(({ id }) => id === prop.id);
    if (existing) Object.assign(existing, prop);
    else this.props.push(prop);
  }

  prop(id: string) {
    return this.props.find((prop) => prop.id === id);
  }

  drop(id: string) {
    const index = this.props.findIndex((prop) => prop.id === id);
    if (index >= 0) this.props.splice(index, 1);
  }

  ring(site: Site, state: 0 | 1, label?: string) {
    const [x, z] = site.roadP;
    this.put({ id: `ring-${site.id}`, kind: "ring", x, z, heading: site.heading, state, label });
  }

  /** Puts something in the player's hands, where it stays until dropped or struck. */
  carry(kind: "cup" | "book") {
    const { x, z, heading } = this.player;
    this.put({ id: IN_HAND, kind, x, z, heading, state: 1 });
  }

  /** Has someone standing at a pose. A full pavement only costs the job its extras. */
  person(id: string, pose: Pose) {
    if (this.people.has(id)) return;
    const person =
      this.leaving.get(id) ?? this.ctx.people.spawnScripted(pose.x, pose.z, pose.heading);
    this.leaving.delete(id);
    if (person) this.people.set(id, person);
  }

  dismiss(id: string) {
    const person = this.people.get(id);
    if (person) this.leaving.set(id, person);
    this.people.delete(id);
  }

  // Vehicles and checkpoints

  /**
   * Makes sure an empty auto waits near a site, `ahead` metres along the way to the next one.
   * Null when the kerb is full for now.
   */
  autoAt(site: Site, next: Site, ahead = 0): Vehicle | null {
    const { vehicles } = this.ctx.sim;
    const ready = vehicles.find((v) => isFree(v) && gap(v, site.roadP) < RIDE_AT_HAND);
    if (ready) return this.claim(ready);
    const { x, z, heading } = this.lanePose(site.roadP, next.roadP);
    const sin = Math.sin(heading) * ahead;
    const cos = Math.cos(heading) * ahead;
    return this.claim(this.ctx.park("auto", x + sin, z + cos, heading));
  }

  /** A claimed vehicle is never tidied away by traffic. */
  private claim(vehicle: Vehicle | null) {
    if (vehicle && vehicle.reservedBy === null) {
      vehicle.reservedBy = this.view.active;
      if (vehicle.reservedBy) this.claimed.push(vehicle);
    }
    return vehicle;
  }

  /** A job stalls a vehicle until the job is over. */
  breakDown(vehicle: Vehicle) {
    if (!this.claimed.includes(vehicle)) this.claimed.push(vehicle);
    vehicle.reservedBy = this.view.active;
    vehicle.stalled = true;
    this.ride = null;
  }

  placeOnFoot(pose: Pose) {
    this.jammed = 0;
    this.ctx.place(pose, null);
  }

  /** Back in the player's vehicle at a ring, facing the way on. */
  placeSeated(site: Site, next: Site) {
    this.jammed = 0;
    const pose = this.lanePose(site.roadP, next.roadP);
    const mine = this.player.vehicle ?? this.ride;
    const usable =
      mine?.active && !mine.stalled && (mine === this.player.vehicle || isFree(mine)) ? mine : null;
    const vehicle = usable ?? this.ctx.park("auto", pose.x, pose.z, pose.heading);
    if (!vehicle) {
      this.placeOnFoot(beside(site, 0));
      return;
    }
    this.claim(vehicle);
    this.ctx.place(pose, vehicle);
  }

  /** Left-hand lane at a ring, turned towards the next one. */
  private lanePose(at: Point2, next: Point2): Pose {
    const { world } = this.ctx.sim;
    const hit = world.nearestRoad(at[0], at[1])!;
    const path = world.findRoute(at, next);
    const onward = path.find((p) => Math.hypot(p[0] - at[0], p[1] - at[1]) > 2) ?? next;
    const way = Math.atan2(onward[0] - at[0], onward[1] - at[1]);
    const along = Math.abs(angleDelta(hit.heading, way)) < Math.PI / 2;
    const heading = along ? hit.heading : hit.heading + Math.PI;
    const out = hit.road.width / 4;
    return {
      x: hit.x + Math.cos(heading) * out,
      z: hit.z - Math.sin(heading) * out,
      heading,
    };
  }

  /** Clears whatever a job put up. `keep` lists props that belong to the world. */
  strike(keep: (prop: PropView) => boolean) {
    const { view } = this;
    this.ctx.hold(false);
    view.meter = null;
    view.stamps = null;
    this.wanted = null;
    this.ride = null;
    for (let i = this.props.length - 1; i >= 0; i -= 1) {
      if (!keep(this.props[i])) this.props.splice(i, 1);
    }
    Array.from(this.people.keys()).forEach((id) => this.dismiss(id));
    this.claimed.splice(0).forEach((vehicle) => {
      vehicle.reservedBy = null;
      vehicle.stalled = false;
    });
  }

  private wave() {
    const { player } = this;
    this.people.forEach((person) => {
      if (person.gesture !== "none" || person.gestureTime < WAVE_EVERY) return;
      if (Math.hypot(person.x - player.x, person.z - player.z) > WAVE_NEAR) return;
      person.gesture = "wave";
      person.gestureTime = 0;
    });
    this.leaving.forEach((person, id) => {
      if (Math.hypot(person.x - player.x, person.z - player.z) < OUT_OF_SIGHT) return;
      this.ctx.people.despawn(person);
      this.leaving.delete(id);
    });
  }
}

const rideObjective = (vehicle: Vehicle): [string, Point2] => [
  vehicle.kind === "auto" ? "Get in the auto" : `Get in the ${VEHICLE_SPECS[vehicle.kind].label}`,
  [vehicle.x, vehicle.z],
];

export type Script = Generator<undefined, void, undefined>;

/** A job is played one leg at a time. A checkpoint sits at the start of each leg. */
export type Leg = {
  /** Puts the player back at this leg's checkpoint. */
  recover(): void;
  play(): Script;
};

export type Job = { id: MissionId; legs: Leg[] };
