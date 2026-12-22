import { createSeededRandom, FixedStepClock } from "lib/boring/simulation/fixed-step";
import type { World } from "lib/boring/world/world";

import { createPedestrianPool, PedestrianSystem } from "./pedestrians";
import { createPlayer, PlayerSystem } from "./player";
import { RideRequest } from "./ride-request";
import { createVehiclePool, TrafficSystem } from "./traffic";
import type { Density, SimContext, SimEvent, SimInput, Vehicle } from "./types";

export type Prompt = { action: "interact" | "namaste"; text: string };

const RIDE_CHECK_SECONDS = 0.25;

/**
 * The whole simulation. Each 60 Hz step runs player, ride request, traffic, then pedestrians,
 * and events reach listeners after the step that caused them. The camera and renderer read the
 * result; they never change it.
 */
export class GameSim {
  readonly ctx: SimContext;
  readonly player: PlayerSystem;
  readonly traffic: TrafficSystem;
  readonly pedestrians: PedestrianSystem;
  readonly rides: RideRequest;
  readonly clock = new FixedStepClock();
  private readonly queue: SimEvent[] = [];
  private readonly listeners = new Set<(event: SimEvent) => void>();
  private rideNearby = false;
  private sinceRideCheck = 0;

  constructor(world: World, options: { seed: string; density: Density }) {
    const spawn = world.anchor("spawn-kamla-park");
    this.ctx = {
      world,
      random: createSeededRandom(options.seed),
      time: 0,
      vehicles: createVehiclePool(),
      pedestrians: createPedestrianPool(),
      player: createPlayer(spawn.p[0], spawn.p[1], spawn.heading),
      density: { ...options.density },
      emit: (event) => this.queue.push(event),
    };
    this.player = new PlayerSystem(this.ctx);
    this.traffic = new TrafficSystem(this.ctx, () => this.pedestrians);
    this.pedestrians = new PedestrianSystem(this.ctx);
    this.rides = new RideRequest(this.ctx, this.traffic, this.pedestrians);
    this.parkStarterRide();
  }

  subscribe(listener: (event: SimEvent) => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Runs as many fixed steps as the frame needs. Returns how far into the next step it is. */
  advance(frameSeconds: number, sample: () => SimInput, beforeStep?: () => void) {
    return this.clock.advance(frameSeconds, (dt) => {
      beforeStep?.();
      this.step(dt, sample());
    }).alpha;
  }

  step(dt: number, input: SimInput) {
    const { ctx } = this;
    ctx.time += dt;
    this.player.step(dt, input);
    this.rides.step(dt, input);
    this.traffic.step(dt);
    this.pedestrians.step(dt);
    this.sinceRideCheck += dt;
    if (this.sinceRideCheck >= RIDE_CHECK_SECONDS) {
      this.sinceRideCheck = 0;
      const { mode, x, z, heading } = ctx.player;
      this.rideNearby = mode === "on-foot" && this.traffic.findRide(x, z, heading) !== null;
    }
    this.queue.splice(0).forEach((event) => this.listeners.forEach((listener) => listener(event)));
  }

  /** What the player can do right now, for the on-screen prompt. */
  prompt(): Prompt | null {
    const { player } = this.ctx;
    if (player.mode === "driving") {
      return Math.abs(player.speed) < 3 ? { action: "interact", text: "Get out" } : null;
    }
    if (player.mode !== "on-foot") return null;
    const vehicle = this.player.boardable();
    if (vehicle) return { action: "interact", text: `Get in: ${VEHICLE_NAMES[vehicle.kind]}` };
    return this.rideNearby ? { action: "namaste", text: "Namaste: ask for a ride" } : null;
  }

  dispose() {
    this.rides.cancel();
    this.traffic.dispose();
    this.pedestrians.dispose();
    this.listeners.clear();
  }

  /** Portfolio Dispatch leaves an auto by the start, so driving never depends on a request. */
  private parkStarterRide() {
    const { world } = this.ctx;
    const spawn = world.anchor("spawn-kamla-park");
    const road = world.roads.find(({ id }) => id === spawn.road)!;
    const path = world.roadPath(road);
    const { s, heading } = path.project(spawn.roadP[0], spawn.roadP[1]);
    const along = Math.cos(heading - spawn.heading) > 0 ? 1 : -1;
    [9, 13, 18, 24].some((ahead) => {
      const at = path.at(s + ahead * along);
      const facing = along === 1 ? at.heading : at.heading + Math.PI;
      const kerb = road.width / 2 - 1.1;
      return this.traffic.park(
        "auto",
        at.x + Math.cos(facing) * kerb,
        at.z - Math.sin(facing) * kerb,
        facing
      );
    });
  }
}

export const VEHICLE_NAMES: Record<Vehicle["kind"], string> = {
  hatchback: "hatchback",
  auto: "autorickshaw",
  scooter: "scooter",
  bus: "city bus",
  bicycle: "bicycle",
};
