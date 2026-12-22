import type { GameSim } from "lib/boring/sim/game-sim";
import type { Pedestrian, Player, Vehicle } from "lib/boring/sim/types";
import { angleDelta } from "lib/boring/world/geometry";

type Moving = { x: number; z: number; heading: number };

/** Further than anything moves in one step, so a respawn or recovery cuts instead of sliding. */
const TELEPORT = 3;

/**
 * Copies of the moving things, placed between the last two simulation steps. The simulation runs
 * at 60 Hz whatever the screen does, and this keeps motion even on any refresh rate.
 */
export class RenderState {
  readonly player: Player;
  readonly vehicles: Vehicle[];
  readonly pedestrians: Pedestrian[];
  private readonly before: Moving[];
  private readonly live: Moving[];
  private readonly shown: Moving[];

  constructor(private readonly sim: GameSim) {
    const { player, vehicles, pedestrians } = sim.ctx;
    this.player = { ...player };
    this.vehicles = vehicles.map((vehicle) => ({ ...vehicle }));
    this.pedestrians = pedestrians.map((pedestrian) => ({ ...pedestrian }));
    this.live = [player, ...vehicles, ...pedestrians];
    this.shown = [this.player, ...this.vehicles, ...this.pedestrians];
    this.before = this.live.map(({ x, z, heading }) => ({ x, z, heading }));
  }

  /** Call before every simulation step. */
  capture = () => {
    this.live.forEach(({ x, z, heading }, index) => {
      const slot = this.before[index];
      slot.x = x;
      slot.z = z;
      slot.heading = heading;
    });
  };

  update(alpha: number) {
    this.live.forEach((entity, index) => {
      const target = Object.assign(this.shown[index], entity);
      const from = this.before[index];
      if (Math.abs(entity.x - from.x) + Math.abs(entity.z - from.z) > TELEPORT) return;
      target.x = from.x + (entity.x - from.x) * alpha;
      target.z = from.z + (entity.z - from.z) * alpha;
      target.heading = from.heading + angleDelta(from.heading, entity.heading) * alpha;
    });
    const { vehicle } = this.sim.ctx.player;
    this.player.vehicle = vehicle && this.vehicles[vehicle.id];
  }
}
