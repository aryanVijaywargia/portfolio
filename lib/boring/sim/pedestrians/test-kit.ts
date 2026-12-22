import { readFileSync } from "node:fs";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { WorldData } from "lib/boring/map/world-types";
import { World, type Lane } from "lib/boring/world/world";

import { createPedestrianPool } from "../pedestrians";
import type { PedestrianApi, SimContext, SimEvent, Vehicle } from "../types";

/** Shared set-up for the pedestrian and ride request tests. Never imported by the game. */
export const loadWorld = () => {
  const file = "public/game/maps/bhopal-lakefront-v3.json";
  return new World(JSON.parse(readFileSync(file, "utf8")) as WorldData);
};

export const createTestContext = (world: World, seed: string, pedestrians = 48) => {
  const events: SimEvent[] = [];
  const ctx: SimContext = {
    world,
    random: createSeededRandom(seed),
    time: 0,
    vehicles: [],
    pedestrians: createPedestrianPool(),
    player: {
      mode: "on-foot",
      x: 0,
      z: 0,
      heading: 0,
      speed: 0,
      vehicle: null,
      gesture: "none",
      gestureTime: 0,
      stride: 0,
      safe: { x: 0, z: 0, heading: 0 },
    },
    density: { vehicles: 0, pedestrians },
    emit: (event) => events.push(event),
  };
  return { ctx, events };
};

export const createVehicle = (id: number, overrides: Partial<Vehicle> = {}): Vehicle => ({
  id,
  active: true,
  kind: "hatchback",
  tint: 0.5,
  x: 0,
  z: 0,
  heading: 0,
  speed: 0,
  steer: 0,
  control: "traffic",
  state: "cruise",
  occupied: true,
  consented: false,
  reservedBy: null,
  indicator: 0,
  braking: false,
  ...overrides,
});

/** Vehicles that follow lanes and give way at crossings, enough to walk among. */
export class LaneTraffic {
  readonly stopped: number[];
  private readonly runs: { lane: Lane; s: number }[] = [];

  constructor(
    private readonly ctx: SimContext,
    private readonly people: PedestrianApi,
    count: number
  ) {
    for (let id = 0; id < count; id += 1) {
      ctx.vehicles.push(createVehicle(id));
      this.runs.push({ lane: this.localLane(), s: 0 });
    }
    this.stopped = ctx.vehicles.map(() => 0);
  }

  step(dt: number) {
    const { world, player, random, vehicles } = this.ctx;
    vehicles.forEach((vehicle, i) => {
      const run = this.runs[i];
      run.s += vehicle.speed * dt;
      if (run.s >= run.lane.path.length) {
        const exits = world.lanesLeaving(run.lane.to);
        run.lane = exits[Math.floor(random() * exits.length)];
        run.s = 0;
      }
      if (Math.hypot(vehicle.x - player.x, vehicle.z - player.z) > 150) {
        run.lane = this.localLane();
        run.s = random() * run.lane.path.length;
      }
      const pose = run.lane.path.at(run.s);
      Object.assign(vehicle, { x: pose.x, z: pose.z, heading: pose.heading });
      const halted = world.crossings.some((crossing) => {
        if (crossing.road !== run.lane.road) return false;
        const at = run.lane.path.project(
          (crossing.a[0] + crossing.b[0]) / 2,
          (crossing.a[1] + crossing.b[1]) / 2
        ).s;
        const gap = at - run.s - 2 - 2;
        const room = (vehicle.speed * vehicle.speed) / 10;
        return gap > 0 && gap < room + 1.5 && this.people.crossingBusy(crossing.id);
      });
      vehicle.speed = halted
        ? Math.max(0, vehicle.speed - 9 * dt)
        : Math.min(run.lane.speedLimit, vehicle.speed + 3 * dt);
      this.stopped[i] = vehicle.speed < 0.1 ? this.stopped[i] + dt : 0;
    });
  }

  private localLane() {
    const { world, player, random } = this.ctx;
    const near = world.lanes.filter(({ path }) => {
      const { x, z } = path.at(path.length / 2);
      return Math.hypot(x - player.x, z - player.z) < 130;
    });
    const lanes = near.length ? near : world.lanes;
    return lanes[Math.floor(random() * lanes.length)];
  }
}
