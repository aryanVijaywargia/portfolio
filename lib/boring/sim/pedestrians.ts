import type { DistrictId } from "lib/boring/map/types";
import { angleDelta } from "lib/boring/world/geometry";

import { SidewalkNetwork, type Walk, type WalkPoint } from "./pedestrians/sidewalks";
import { inPathOf, readCrossing, threatAt } from "./pedestrians/traffic-sense";
import type { Gesture, Pedestrian, PedestrianApi, SimContext, Vehicle } from "./types";
import { distanceToBody } from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

/** Room for the busiest density setting plus the people the ride request and missions add. */
export const PEDESTRIAN_POOL_SIZE = 60;
const SCRIPTED_ROOM = 6;
/** `look` values below this are adults, and the rest are schoolchildren. Drivers are adults. */
export const ADULT_LOOKS = 0.9;

const SPAWN_NEAR = 45;
/** Nobody appears in plain view closer than this. */
const FAR_VIEW = 100;
const SPAWN_FAR = 130;
const DESPAWN = 150;
const GREETING_SECONDS = 1.6;
const CLOSE_CALL_GAP = 4;
/** A waiting person asks traffic to stop for this long, then lets it flow before asking again. */
const HOLD_SECONDS = 6;
const FLOW_SECONDS = 7;
const MAX_BUSY_SECONDS = 11;
/** From the middle of a person to the side of a vehicle. */
const VEHICLE_ROOM = 0.5;
/** Turns to try, in radians, when something is in the way. */
const AROUND = [0, 0.9, -0.9, 1.6, -1.6];

const CROWD: Record<DistrictId, number> = {
  "old-city": 1,
  "new-bhopal": 0.82,
  lakefront: 0.78,
  "shyamla-hills": 0.6,
};

/** What a person has in mind. Kept apart from `Pedestrian`, which is all a renderer needs. */
type Mind = {
  scripted: boolean;
  walk: Walk | null;
  s: number;
  dir: 1 | -1;
  /** Usual sideways place on the pavement, and the current swerve round someone. */
  side: number;
  dodge: number;
  pace: number;
  /** Counts down in idle, greet and step-back; counts up while waiting or crossing. */
  timer: number;
  nextIdle: number;
  crossing: number;
  /** The end of the crossing this person started from. */
  end: 0 | 1;
  /** Place in the group at the kerb, along the road. */
  slot: number;
  atKerb: boolean;
  blocked: number;
  lastCrossing: number;
  idleGesture: Gesture;
  tx: number;
  tz: number;
  face: number;
  greetAfter: number;
  /** Time not simulated yet, for people who update less often. */
  lag: number;
};

type CrossingUse = {
  walking: number;
  waiting: number;
  busySince: number;
  holdUntil: number;
  flowUntil: number;
};

export const createPedestrianPool = (): Pedestrian[] =>
  Array.from({ length: PEDESTRIAN_POOL_SIZE }, (_, id) => ({
    id,
    active: false,
    x: 0,
    z: 0,
    heading: 0,
    speed: 0,
    state: "walk-route",
    gesture: "none",
    gestureTime: 0,
    stride: 0,
    look: 0,
  }));

const createMind = (): Mind => ({
  scripted: false,
  walk: null,
  s: 0,
  dir: 1,
  side: 0,
  dodge: 0,
  pace: 1.3,
  timer: 0,
  nextIdle: 0,
  crossing: -1,
  end: 0,
  slot: 0,
  atKerb: false,
  blocked: 0,
  lastCrossing: -1,
  idleGesture: "look",
  tx: 0,
  tz: 0,
  face: 0,
  greetAfter: 0,
  lag: 0,
});

const setGesture = (person: { gesture: Gesture; gestureTime: number }, gesture: Gesture) => {
  person.gesture = gesture;
  person.gestureTime = 0;
};

const headingTo = (from: Pedestrian, x: number, z: number) => Math.atan2(x - from.x, z - from.z);

/** Everyone on foot except the player. Nobody here can be hurt, and nobody runs away. */
export class PedestrianSystem implements PedestrianApi {
  private readonly network: SidewalkNetwork;
  private readonly minds: Mind[];
  private readonly uses: CrossingUse[];
  private readonly crossingIndex = new Map<string, number>();
  private readonly point: WalkPoint = { x: 0, z: 0, nx: 0, nz: 0 };
  private clock = 0;
  private tick = 0;
  private closeCallAfter = 0;
  private filledAt: { x: number; z: number } | null = null;

  constructor(private readonly ctx: SimContext) {
    this.network = new SidewalkNetwork(ctx.world);
    this.minds = ctx.pedestrians.map(createMind);
    this.uses = this.network.crossings.map(({ source }, index) => {
      this.crossingIndex.set(source.id, index);
      return { walking: 0, waiting: 0, busySince: -1, holdUntil: 0, flowUntil: 0 };
    });
  }

  step(dt: number) {
    this.clock += dt;
    this.tick += 1;
    this.updatePopulation();
    this.updateCrossings();
    const { player, pedestrians } = this.ctx;
    for (let i = 0; i < pedestrians.length; i += 1) {
      const person = pedestrians[i];
      if (!person.active) continue;
      const mind = this.minds[i];
      person.gestureTime += dt;
      if (
        (person.gesture === "namaste" || person.gesture === "wave") &&
        person.gestureTime > GREETING_SECONDS
      ) {
        setGesture(person, "none");
      }
      if (mind.scripted) continue;
      mind.lag += dt;
      const distance = Math.hypot(person.x - player.x, person.z - player.z);
      if (distance > DESPAWN) {
        this.despawn(person);
        continue;
      }
      const interval = distance > 85 ? 8 : distance > 48 ? 4 : 1;
      if ((this.tick + i) % interval) continue;
      const elapsed = mind.lag;
      mind.lag = 0;
      this.think(person, mind, elapsed, distance);
    }
  }

  crossingBusy(crossingId: string) {
    const index = this.crossingIndex.get(crossingId);
    return index !== undefined && this.isBusy(this.uses[index]);
  }

  spawnScripted(x: number, z: number, heading: number) {
    const person = this.freeSlot() ?? this.vacate();
    if (!person) return null;
    const mind = this.activate(person, x, z, heading);
    mind.scripted = true;
    person.look *= ADULT_LOOKS;
    mind.pace = 1.45;
    return person;
  }

  walkTo(person: Pedestrian, x: number, z: number, dt: number) {
    return this.moveTo(person, x, z, this.minds[person.id].pace, dt, 0.12);
  }

  releaseScripted(person: Pedestrian) {
    const mind = this.minds[person.id];
    if (!person.active || !mind.scripted) return;
    mind.scripted = false;
    mind.lag = 0;
    setGesture(person, "none");
    const near = this.network.nearest(person.x, person.z, 14);
    if (near && this.network.lineClear(person.x, person.z, near.x, near.z, 0)) {
      this.joinWalk(person, mind, near.walk, near.s);
      return;
    }
    person.state = "recover";
    person.speed = 0;
  }

  despawn(person: Pedestrian) {
    const mind = this.minds[person.id];
    person.active = false;
    person.speed = 0;
    person.gesture = "none";
    mind.scripted = false;
    mind.walk = null;
    mind.crossing = -1;
  }

  dispose() {
    this.ctx.pedestrians.forEach((person) => this.despawn(person));
    this.uses.forEach((use) => {
      Object.assign(use, { walking: 0, waiting: 0, busySince: -1, holdUntil: 0, flowUntil: 0 });
    });
    this.filledAt = null;
  }

  // --- Population -------------------------------------------------------------------------------

  private updatePopulation() {
    const { player, density, world, pedestrians } = this.ctx;
    const jumped =
      !this.filledAt || Math.hypot(player.x - this.filledAt.x, player.z - this.filledAt.z) > 50;
    this.filledAt ??= { x: 0, z: 0 };
    this.filledAt.x = player.x;
    this.filledAt.z = player.z;
    if (!jumped && this.tick % 6) return;

    const crowd = CROWD[world.districtAt(player.x, player.z)];
    const target = Math.min(
      PEDESTRIAN_POOL_SIZE - SCRIPTED_ROOM,
      Math.round(density.pedestrians * crowd)
    );
    let count = 0;
    pedestrians.forEach((person, i) => {
      if (jumped && person.active && !this.minds[i].scripted && this.playerGap(person) > DESPAWN) {
        this.despawn(person);
      }
      if (person.active && !this.minds[i].scripted) count += 1;
    });
    for (let tries = jumped ? target * 4 : 6; tries > 0 && count < target; tries -= 1) {
      count += this.spawnSomeone(jumped ? 6 : SPAWN_NEAR, target - count);
    }
    if (count > target + 2) this.vacate();
  }

  private playerGap(person: Pedestrian) {
    return Math.hypot(person.x - this.ctx.player.x, person.z - this.ctx.player.z);
  }

  /** Adds one person, or two mid-chat. Returns how many arrived. */
  private spawnSomeone(nearest: number, room: number) {
    const { random, player } = this.ctx;
    const angle = random() * Math.PI * 2;
    const reach = Math.sqrt(nearest ** 2 + random() * (SPAWN_FAR ** 2 - nearest ** 2));
    const px = player.x + Math.sin(angle) * reach;
    const pz = player.z + Math.cos(angle) * reach;
    const near = this.network.nearest(px, pz, 25);
    if (!near) return 0;
    const gap = Math.hypot(near.x - player.x, near.z - player.z);
    if (gap < nearest || gap > SPAWN_FAR + 8) return 0;
    const unseen = gap > FAR_VIEW || this.ctx.world.hides(player.x, player.z, near.x, near.z);
    if (nearest === SPAWN_NEAR && !unseen) return 0;
    if (random() > CROWD[this.ctx.world.districtAt(near.x, near.z)]) return 0;
    if (this.someoneNear(near.x, near.z, 2)) return 0;
    const first = this.freeSlot();
    if (!first) return 0;
    const mind = this.activate(first, near.x, near.z, 0);
    this.joinWalk(first, mind, near.walk, near.s);
    const { x, z, nx, nz } = near.walk.at(near.s, 0, this.point);
    first.heading = Math.atan2(-nz * mind.dir, nx * mind.dir);
    if (random() > 0.22) return 1;
    const second = room > 1 ? this.freeSlot() : null;
    if (!second || !this.network.standable(x - nz * 1.1, z + nx * 1.1, 0.6)) return 1;
    const other = this.activate(second, x - nz * 1.1, z + nx * 1.1, 0);
    this.joinWalk(second, other, near.walk, near.s + 1.1);
    this.startChat(first, mind, second, other);
    return 2;
  }

  private someoneNear(x: number, z: number, r: number) {
    return this.ctx.pedestrians.some(
      (person) => person.active && Math.hypot(person.x - x, person.z - z) < r
    );
  }

  private freeSlot() {
    return this.ctx.pedestrians.find((person) => !person.active) ?? null;
  }

  /** Frees the farthest ambient slot, as long as it is well out of view. */
  private vacate() {
    let farthest: Pedestrian | null = null;
    this.ctx.pedestrians.forEach((person, i) => {
      if (!person.active || this.minds[i].scripted || person.state === "cross") return;
      if (!farthest || this.playerGap(person) > this.playerGap(farthest)) farthest = person;
    });
    if (!farthest || this.playerGap(farthest) < 55) return null;
    this.despawn(farthest);
    return farthest as Pedestrian;
  }

  private activate(person: Pedestrian, x: number, z: number, heading: number) {
    const { random } = this.ctx;
    Object.assign(person, { active: true, x, z, heading, speed: 0, state: "walk-route" });
    setGesture(person, "none");
    person.stride = random() * 2;
    person.look = random();
    const mind = this.minds[person.id];
    mind.scripted = false;
    mind.walk = null;
    mind.crossing = -1;
    mind.lastCrossing = -1;
    mind.dodge = 0;
    mind.lag = 0;
    mind.greetAfter = 0;
    mind.pace = 1.05 + random() * 0.45;
    mind.nextIdle = this.clock + 6 + random() * 40;
    return mind;
  }

  private joinWalk(person: Pedestrian, mind: Mind, walk: Walk, s: number) {
    const { random } = this.ctx;
    mind.walk = walk;
    mind.s = walk.clampS(s);
    this.setDirection(mind, random() < 0.5 ? 1 : -1);
    mind.crossing = -1;
    person.state = "walk-route";
  }

  /** People keep left, so the two directions pass each other without fuss. */
  private setDirection(mind: Mind, dir: 1 | -1) {
    mind.dir = dir;
    mind.side = dir * (0.2 + this.ctx.random() * 0.3);
  }

  // --- Crossings --------------------------------------------------------------------------------

  private isBusy(use: CrossingUse) {
    return use.walking > 0 || (use.waiting > 0 && this.clock < use.holdUntil);
  }

  private updateCrossings() {
    const { uses, minds, clock } = this;
    for (let i = 0; i < uses.length; i += 1) {
      uses[i].walking = 0;
      uses[i].waiting = 0;
    }
    this.ctx.pedestrians.forEach((person, i) => {
      const mind = minds[i];
      if (!person.active || mind.crossing < 0) return;
      if (person.state === "cross") uses[mind.crossing].walking += 1;
      else if (person.state === "wait-crossing" && mind.atKerb) uses[mind.crossing].waiting += 1;
    });
    for (let i = 0; i < uses.length; i += 1) {
      const use = uses[i];
      if (use.waiting && clock > use.flowUntil && clock > use.holdUntil) {
        use.holdUntil = clock + HOLD_SECONDS;
        use.flowUntil = use.holdUntil + FLOW_SECONDS;
      }
      const busy = this.isBusy(use);
      if (busy && use.busySince < 0) use.busySince = clock;
      if (!busy && use.busySince >= 0) {
        use.busySince = -1;
        use.holdUntil = 0;
        use.flowUntil = clock + FLOW_SECONDS;
      }
    }
  }

  private mayCross(index: number) {
    const use = this.uses[index];
    const traffic = readCrossing(this.network.crossings[index], this.ctx.vehicles);
    if (traffic === "empty") return true;
    if (traffic === "unsafe") return false;
    // Join a crossing in progress, but never keep a queue of vehicles waiting for a long stream.
    return use.busySince >= 0
      ? this.clock - use.busySince < MAX_BUSY_SECONDS
      : this.clock > use.flowUntil;
  }

  private kerb(mind: Mind, end: 0 | 1) {
    const { source, ends } = this.network.crossings[mind.crossing];
    this.point.x = ends[end].x + Math.sin(source.heading) * mind.slot;
    this.point.z = ends[end].z + Math.cos(source.heading) * mind.slot;
    return this.point;
  }

  private approachCrossing(person: Pedestrian, mind: Mind, crossing: number, end: 0 | 1) {
    mind.crossing = crossing;
    mind.end = end;
    mind.slot = (this.ctx.random() - 0.5) * 1.8;
    const near = this.kerb(mind, end);
    let clear = this.network.standable(near.x, near.z, 0.3);
    const far = this.kerb(mind, end ? 0 : 1);
    clear &&= this.network.standable(far.x, far.z, 0.3);
    if (!clear) mind.slot = 0;
    mind.atKerb = false;
    mind.timer = 0;
    person.state = "wait-crossing";
  }

  private waitAtKerb(person: Pedestrian, mind: Mind, dt: number) {
    const kerb = this.kerb(mind, mind.end);
    if (!mind.atKerb) {
      mind.atKerb = this.moveTo(person, kerb.x, kerb.z, mind.pace, dt, 0.15);
      return;
    }
    person.speed = 0;
    const far = this.kerb(mind, mind.end ? 0 : 1);
    this.turnTo(person, headingTo(person, far.x, far.z), dt);
    mind.timer += dt;
    if (mind.timer > 0.7 && this.mayCross(mind.crossing)) {
      person.state = "cross";
      mind.timer = 0;
      mind.blocked = 0;
    } else if (mind.timer > 45) {
      this.leaveCrossing(person, mind, mind.end);
    }
  }

  private cross(person: Pedestrian, mind: Mind, dt: number) {
    const goal = this.kerb(mind, mind.end ? 0 : 1);
    const { x: gx, z: gz } = goal;
    const heading = headingTo(person, gx, gz);
    const { vehicles } = this.ctx;
    const nx = person.x + Math.sin(heading) * 0.9;
    const nz = person.z + Math.cos(heading) * 0.9;
    const inTheWay = threatAt(vehicles, person.x, person.z, 0.9, 0.35);
    mind.timer += dt;
    if (inTheWay && Math.abs(inTheWay.speed) > 3) this.reportCloseCall(person, inTheWay);
    if (!inTheWay && mind.timer < 25 && threatAt(vehicles, nx, nz, 1.2, 0.45)) {
      person.speed = 0;
      mind.blocked += dt;
      // Someone stopped on the stripes: go back to the kerb rather than squeeze past.
      if (mind.blocked > 3) {
        mind.end = mind.end ? 0 : 1;
        mind.blocked = 0;
      }
      return;
    }
    if (this.moveTo(person, gx, gz, inTheWay ? 2.2 : Math.max(1.35, mind.pace), dt, 0.15)) {
      this.leaveCrossing(person, mind, mind.end ? 0 : 1);
    }
  }

  private leaveCrossing(person: Pedestrian, mind: Mind, end: 0 | 1) {
    const { crossing } = mind;
    const { walk, s } = this.network.crossings[crossing].ends[end];
    this.joinWalk(person, mind, walk, s);
    mind.lastCrossing = crossing;
  }

  // --- Behaviour --------------------------------------------------------------------------------

  private think(person: Pedestrian, mind: Mind, dt: number, playerGap: number) {
    if (person.state === "cross") return this.cross(person, mind, dt);
    if (playerGap < 48 && person.state !== "step-back" && this.keepSafe(person, mind)) return;
    switch (person.state) {
      case "wait-crossing":
        return this.waitAtKerb(person, mind, dt);
      case "idle":
        return this.idle(person, mind, dt);
      case "step-back":
        return this.stepBack(person, mind, dt);
      case "greet":
        person.speed = 0;
        this.turnTo(person, mind.face, dt);
        mind.timer -= dt;
        if (mind.timer <= 0) this.resumeWalk(person, mind);
        return;
      case "recover":
        // Nowhere to stroll from here. Leave quietly once out of view.
        if (playerGap > 45) this.despawn(person);
        return;
      default:
        this.returnGreeting(person, mind, playerGap);
        if (person.state === "walk-route") this.stroll(person, mind, dt);
    }
  }

  private resumeWalk(person: Pedestrian, mind: Mind) {
    mind.crossing = -1;
    if (person.gesture !== "none") setGesture(person, "none");
    person.state = mind.walk ? "walk-route" : "recover";
  }

  private stroll(person: Pedestrian, mind: Mind, dt: number) {
    const walk = mind.walk;
    if (!walk) return this.resumeWalk(person, mind);
    const { random } = this.ctx;
    if (this.clock > mind.nextIdle) {
      mind.nextIdle = this.clock + 15 + random() * 40;
      if (this.startIdle(person, mind)) return;
    }
    let pace = mind.pace;
    const wantedDodge = this.dodge(person, mind);
    if (wantedDodge !== 0) pace *= 0.8;
    mind.dodge += (wantedDodge - mind.dodge) * Math.min(1, dt * 4);

    // Follow a point just ahead on the walk, which rounds the corners off.
    const { point } = this;
    const aim = () => {
      const side = this.network.clampSide(walk, mind.s, mind.side + mind.dodge);
      walk.at(mind.s, side, point);
    };
    aim();
    for (let i = 0; i < 8 && Math.hypot(point.x - person.x, point.z - person.z) < 1.1; i += 1) {
      const before = mind.s;
      mind.s = walk.clampS(before + 0.35 * mind.dir);
      if (mind.s === before || (!walk.closed && mind.s * (mind.s - walk.length) === 0)) {
        this.setDirection(mind, mind.dir === 1 ? -1 : 1);
      }
      const stop = this.stopBetween(mind, before);
      if (stop >= 0) {
        const { crossing, end } = walk.stops[stop];
        mind.lastCrossing = crossing;
        if (random() < 0.4) return this.approachCrossing(person, mind, crossing, end);
      }
      aim();
    }
    if (this.parkedInFront(person, point)) {
      this.setDirection(mind, mind.dir === 1 ? -1 : 1);
      mind.s = walk.clampS(mind.s + mind.dir * 2.4);
      return;
    }
    this.moveTo(person, point.x, point.z, pace, dt, 0);
  }

  private stopBetween(mind: Mind, before: number) {
    const { stops } = mind.walk!;
    for (let i = 0; i < stops.length; i += 1) {
      const from = (stops[i].s - before) * mind.dir;
      if (from >= 0 && from < 0.35 && stops[i].crossing !== mind.lastCrossing) return i;
    }
    return -1;
  }

  /** Sideways shift that clears whoever is coming up ahead, the player included. */
  private dodge(person: Pedestrian, mind: Mind) {
    const sin = Math.sin(person.heading);
    const cos = Math.cos(person.heading);
    const { pedestrians, player } = this.ctx;
    let shift = 0;
    const consider = (x: number, z: number, id: number) => {
      const dx = x - person.x;
      const dz = z - person.z;
      const ahead = dx * sin + dz * cos;
      const left = dx * cos - dz * sin;
      if (ahead < 0 || ahead > 2 || Math.abs(left) > 0.6) return;
      const turn = Math.abs(left) < 0.05 ? (person.id < id ? 1 : -1) : -Math.sign(left);
      // Left of travel points away from the road only when going forwards along the walk.
      shift = turn * 0.65 * mind.dir;
    };
    for (let i = 0; i < pedestrians.length; i += 1) {
      const other = pedestrians[i];
      if (!other.active || other === person) continue;
      if (Math.abs(other.x - person.x) < 2 && Math.abs(other.z - person.z) < 2) {
        consider(other.x, other.z, other.id);
      }
    }
    if (!player.vehicle && Math.hypot(player.x - person.x, player.z - person.z) < 2) {
      consider(player.x, player.z, -1);
    }
    return shift;
  }

  private parkedInFront(person: Pedestrian, target: WalkPoint) {
    const { vehicles } = this.ctx;
    const vehicle = threatAt(vehicles, target.x, target.z, 0, 0.35);
    return vehicle !== null && !inPathOf(vehicle, person.x, person.z, 0, 0.35);
  }

  private startIdle(person: Pedestrian, mind: Mind) {
    const walk = mind.walk!;
    if (this.network.clampSide(walk, mind.s, 1) < 0.9) return false;
    const friend = this.ctx.pedestrians.find(
      (other) =>
        other !== person &&
        other.active &&
        other.state === "walk-route" &&
        this.minds[other.id].walk === walk &&
        Math.abs(this.minds[other.id].s - mind.s) < 6 &&
        !this.minds[other.id].scripted
    );
    if (friend) {
      this.startChat(person, mind, friend, this.minds[friend.id]);
      return true;
    }
    const { random } = this.ctx;
    walk.at(mind.s, 0.9, this.point);
    mind.tx = this.point.x;
    mind.tz = this.point.z;
    const { nx, nz } = this.point;
    const view = this.waterView(mind.tx, mind.tz);
    mind.idleGesture = view === null && random() < 0.55 ? "phone" : "look";
    mind.face =
      view ?? Math.atan2(nx, nz) + (random() - 0.5) * 2.4 + (random() < 0.5 ? Math.PI : 0);
    mind.timer = (view === null ? 4 : 8) + random() * 7;
    person.state = "idle";
    return true;
  }

  private startChat(a: Pedestrian, mindA: Mind, b: Pedestrian, mindB: Mind) {
    const walk = mindA.walk!;
    const { x, z, nx, nz } = walk.at(
      mindA.s,
      this.network.clampSide(walk, mindA.s, 0.7),
      this.point
    );
    const seconds = 8 + this.ctx.random() * 10;
    // Stand either side of the same spot, along the pavement.
    const place = (person: Pedestrian, mind: Mind, along: number) => {
      mind.tx = x - nz * along;
      mind.tz = z + nx * along;
      mind.face = Math.atan2(nz * along, -nx * along);
      mind.timer = seconds;
      mind.idleGesture = "chat";
      mind.nextIdle = this.clock + seconds + 20 + this.ctx.random() * 40;
      person.state = "idle";
    };
    const first = (a.x - b.x) * -nz + (a.z - b.z) * nx >= 0 ? 1 : -1;
    place(a, mindA, 0.5 * first);
    place(b, mindB, -0.5 * first);
  }

  /** The heading towards a lake close enough to enjoy, or null. */
  private waterView(x: number, z: number) {
    const { world } = this.ctx;
    for (let i = 0; i < 8; i += 1) {
      const heading = (i / 8) * Math.PI * 2;
      if (world.inWater(x + Math.sin(heading) * 14, z + Math.cos(heading) * 14)) return heading;
    }
    return null;
  }

  private idle(person: Pedestrian, mind: Mind, dt: number) {
    mind.timer -= dt;
    if (mind.timer <= 0) return this.resumeWalk(person, mind);
    if (person.gesture === "none") {
      if (!this.moveTo(person, mind.tx, mind.tz, mind.pace, dt, 0.12)) return;
      setGesture(person, mind.idleGesture);
    }
    person.speed = 0;
    this.turnTo(person, mind.face, dt);
  }

  private returnGreeting(person: Pedestrian, mind: Mind, playerGap: number) {
    const { player } = this.ctx;
    if (player.gesture !== "namaste" || player.gestureTime < 0.35 || playerGap > 5.5) return;
    if (this.clock < mind.greetAfter) return;
    this.greet(person, mind, headingTo(person, player.x, player.z));
  }

  private greet(person: Pedestrian, mind: Mind, face: number) {
    mind.greetAfter = this.clock + 8;
    mind.face = face;
    mind.timer = GREETING_SECONDS;
    person.state = "greet";
    setGesture(person, "namaste");
  }

  /** Makes room when a vehicle comes too close. True when it took over this update. */
  private keepSafe(person: Pedestrian, mind: Mind) {
    const { player, vehicles } = this.ctx;
    const own = player.vehicle;
    // The player drives faster than traffic, so people clear the way for them sooner.
    const vehicle =
      own && inPathOf(own, person.x, person.z, 1.5, 0.6)
        ? own
        : threatAt(vehicles, person.x, person.z, 0.8, 0.4);
    if (!vehicle) return !own && this.letRunnerPass(person, mind);
    const speed = Math.abs(vehicle.speed);
    if (speed < 1 && !inPathOf(vehicle, person.x, person.z, 0, 0.1)) return false;
    if (speed > 3) this.reportCloseCall(person, vehicle);
    const sin = Math.sin(vehicle.heading);
    const cos = Math.cos(vehicle.heading);
    const side = (person.x - vehicle.x) * cos - (person.z - vehicle.z) * sin < 0 ? -1 : 1;
    const away = mind.walk?.at(mind.s, 0, this.point);
    const options: [number, number][] = [[cos * side, -sin * side]];
    if (away) options.push([away.nx, away.nz], [-away.nz, away.nx], [away.nz, -away.nx]);
    const found = options.some(([dx, dz]) =>
      [1.6, 1].some((reach) => {
        mind.tx = person.x + dx * reach;
        mind.tz = person.z + dz * reach;
        return (
          this.network.lineClear(person.x, person.z, mind.tx, mind.tz, 0.15) &&
          !inPathOf(vehicle, mind.tx, mind.tz, 0.3, 0.1)
        );
      })
    );
    if (!found) return false;
    mind.crossing = -1;
    mind.timer = 1.2;
    mind.face = headingTo(person, vehicle.x, vehicle.z);
    setGesture(person, "none");
    person.state = "step-back";
    return true;
  }

  /** Steps out of the way of a player who is running straight at them. */
  private letRunnerPass(person: Pedestrian, mind: Mind) {
    const { player } = this.ctx;
    if (player.speed < 4) return false;
    const sin = Math.sin(player.heading);
    const cos = Math.cos(player.heading);
    const dx = person.x - player.x;
    const dz = person.z - player.z;
    const ahead = dx * sin + dz * cos;
    const left = dx * cos - dz * sin;
    if (ahead < 0 || ahead > player.speed || Math.abs(left) > 0.8) return false;
    const side = left < 0 ? -1 : 1;
    const found = [side, -side].some((way) => {
      mind.tx = person.x + cos * way * 0.9;
      mind.tz = person.z - sin * way * 0.9;
      return this.network.lineClear(person.x, person.z, mind.tx, mind.tz, 0.15);
    });
    if (!found) return false;
    mind.crossing = -1;
    mind.timer = 0.8;
    mind.face = headingTo(person, player.x, player.z);
    setGesture(person, "none");
    person.state = "step-back";
    return true;
  }

  private stepBack(person: Pedestrian, mind: Mind, dt: number) {
    mind.timer -= dt;
    const facing = person.heading;
    const arrived = this.moveTo(person, mind.tx, mind.tz, 2.3, dt, 0.1);
    person.heading = facing;
    this.turnTo(person, mind.face, dt);
    if (!arrived && mind.timer > 0) return;
    if (this.clock < mind.greetAfter) this.resumeWalk(person, mind);
    else this.greet(person, mind, mind.face);
  }

  /** Only the player's own driving is worth telling them about. */
  private reportCloseCall(person: Pedestrian, vehicle: Vehicle) {
    if (vehicle.control !== "player" || this.clock < this.closeCallAfter) return;
    this.closeCallAfter = this.clock + CLOSE_CALL_GAP;
    this.ctx.emit({ type: "close-call", pedestrian: person.id });
  }

  // --- Movement ---------------------------------------------------------------------------------

  private turnTo(person: Pedestrian, heading: number, dt: number) {
    const turn = angleDelta(person.heading, heading);
    person.heading += Math.max(-7 * dt, Math.min(7 * dt, turn));
  }

  private moveTo(
    person: Pedestrian,
    x: number,
    z: number,
    pace: number,
    dt: number,
    arrival: number
  ) {
    const dx = x - person.x;
    const dz = z - person.z;
    const gap = Math.hypot(dx, dz);
    if (gap <= arrival) {
      person.speed = 0;
      return true;
    }
    const distance = Math.min(gap, pace * dt);
    const heading = Math.atan2(dx, dz);
    // Round the corner of a vehicle that has stopped in the way, or wait beside it.
    const way = AROUND.find((turn) => {
      const nx = person.x + Math.sin(heading + turn) * distance;
      const nz = person.z + Math.cos(heading + turn) * distance;
      if (this.bumpsVehicle(person, nx, nz)) return false;
      return turn === 0 || this.network.lineClear(person.x, person.z, nx, nz, 0.15);
    });
    if (way === undefined) {
      person.speed = 0;
      return false;
    }
    person.x += Math.sin(heading + way) * distance;
    person.z += Math.cos(heading + way) * distance;
    person.stride += distance;
    person.speed = pace;
    this.turnTo(person, heading, dt);
    return false;
  }

  private bumpsVehicle(person: Pedestrian, x: number, z: number) {
    return this.ctx.vehicles.some((vehicle) => {
      if (!vehicle.active || Math.abs(vehicle.x - x) > 7 || Math.abs(vehicle.z - z) > 7) {
        return false;
      }
      const spec = VEHICLE_SPECS[vehicle.kind];
      const room = distanceToBody(x, z, vehicle, spec);
      return room < VEHICLE_ROOM && room < distanceToBody(person.x, person.z, vehicle, spec);
    });
  }
}
