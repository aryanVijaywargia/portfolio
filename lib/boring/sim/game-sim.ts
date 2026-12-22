import { createSeededRandom, FixedStepClock } from "lib/boring/simulation/fixed-step";
import type { MissionCtx, MissionSystem } from "lib/boring/contract";
import type { World } from "lib/boring/world/world";

import { createPedestrianPool, PedestrianSystem } from "./pedestrians";
import { createPlayer, PlayerSystem } from "./player";
import { RideRequest } from "./ride-request";
import { createVehiclePool, TrafficSystem } from "./traffic";
import type { Density, SimContext, SimEvent, SimInput, Vehicle } from "./types";

export type Prompt = { action: "interact" | "namaste"; text: string };

const RIDE_CHECK_SECONDS = 0.25;

export type GameOptions = {
  seed: string;
  density: Density;
  missions?: (ctx: MissionCtx) => MissionSystem;
};

/** From the start to the auto that waits for the player, in metres along the road. */
const STARTER_AHEAD = 10;

/**
 * The whole simulation. Each 60 Hz step runs player, jobs, ride request, traffic, then people,
 * and events reach listeners after the step that caused them. The camera and renderer read the
 * result; they never change it.
 */
export class GameSim {
  readonly ctx: SimContext;
  readonly player: PlayerSystem;
  readonly traffic: TrafficSystem;
  readonly pedestrians: PedestrianSystem;
  readonly rides: RideRequest;
  readonly missions: MissionSystem | null;
  readonly clock = new FixedStepClock();
  private readonly queue: SimEvent[] = [];
  private readonly listeners = new Set<(event: SimEvent) => void>();
  private rideNearby = false;
  private sinceRideCheck = 0;

  constructor(world: World, options: GameOptions) {
    const spawn = world.site("start");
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
    this.parkStarterAuto();
    this.missions =
      options.missions?.({
        sim: this.ctx,
        site: (id) => world.site(id),
        park: (kind, x, z, heading) => this.traffic.park(kind, x, z, heading),
        people: this.pedestrians,
        place: (pose, vehicle) => this.player.place(pose, vehicle),
        hold: (on) => this.player.hold(on),
      }) ?? null;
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
    this.player.step(dt, this.forPlayer(input));
    this.missions?.step(dt, input);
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

  /**
   * While a job asks for E, the press is for the job and not for a vehicle door, and during a
   * job R is its checkpoint.
   */
  private forPlayer(input: SimInput): SimInput {
    const view = this.missions?.view;
    if (!view) return input;
    const interact = input.interact && view.prompt?.key !== "E";
    const recover = input.recover && view.active === null;
    return { ...input, interact, recover };
  }

  /** What the player can do right now besides the job's own prompt. */
  prompt(): Prompt | null {
    const { player } = this.ctx;
    const view = this.missions?.view;
    if (view?.prompt?.key === "E" || this.player.isHeld) return null;
    if (player.mode === "driving") {
      return Math.abs(player.speed) < 3 ? { action: "interact", text: "Get out" } : null;
    }
    if (player.mode !== "on-foot") return null;
    const vehicle = this.player.boardable();
    if (vehicle) return { action: "interact", text: `Get in: ${VEHICLE_NAMES[vehicle.kind]}` };
    return this.rideNearby && !view?.active
      ? { action: "namaste", text: "Namaste: ask for a ride" }
      : null;
  }

  dispose() {
    this.rides.cancel();
    this.traffic.dispose();
    this.pedestrians.dispose();
    this.listeners.clear();
  }

  /** Waits by the kerb ahead of the start, so driving never depends on asking for a ride. */
  private parkStarterAuto() {
    const { p, heading } = this.ctx.world.site("start");
    this.traffic.park(
      "auto",
      p[0] + Math.sin(heading) * STARTER_AHEAD,
      p[1] + Math.cos(heading) * STARTER_AHEAD,
      heading
    );
  }
}

export const VEHICLE_NAMES: Record<Vehicle["kind"], string> = {
  hatchback: "hatchback",
  auto: "autorickshaw",
  scooter: "scooter",
  bus: "city bus",
  bicycle: "bicycle",
};
