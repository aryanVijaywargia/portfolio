import type { World } from "lib/boring/world/world";

import type { SimContext, Vehicle } from "./types";
import { distanceToBody, isWet } from "./vehicle-dynamics";
import { VEHICLE_SPECS } from "./vehicle-specs";

export type ExitPose = { x: number; z: number; heading: number };

const BODY_RADIUS = 0.4;
/** Moving traffic also claims the road it will cover in this time. */
const TRAFFIC_SECONDS = 1.6;

const LOOK_STEPS = [0, 1 / 3, 2 / 3, 1];

const clearOfTraffic = (ctx: SimContext, own: Vehicle, x: number, z: number) =>
  ctx.vehicles.every((other) => {
    if (other === own || !other.active) return true;
    const spec = VEHICLE_SPECS[other.kind];
    const travel = Math.abs(other.speed) < 0.3 ? 0 : other.speed * TRAFFIC_SECONDS;
    if (Math.hypot(other.x - x, other.z - z) > spec.length + Math.abs(travel) + 2) return true;
    return LOOK_STEPS.every((step) => {
      const ahead = {
        x: other.x + Math.sin(other.heading) * travel * step,
        z: other.z + Math.cos(other.heading) * travel * step,
        heading: other.heading,
      };
      return distanceToBody(x, z, ahead, spec) > BODY_RADIUS + (travel ? 0.5 : 0.1);
    });
  });

/** 1 when the kerb is on the vehicle's left, as it is when parked the right way round. */
const kerbSide = (world: World, vehicle: Vehicle) => {
  const road = world.nearestRoad(vehicle.x, vehicle.z, 20);
  if (!road || road.distance < 0.5) return 1;
  const outX = vehicle.x - road.x;
  const outZ = vehicle.z - road.z;
  return outX * Math.cos(vehicle.heading) - outZ * Math.sin(vehicle.heading) >= 0 ? 1 : -1;
};

/** A dry, open spot beside the vehicle: kerb side first, then the other door, then the ends. */
export const findSafeExit = (ctx: SimContext, vehicle: Vehicle): ExitPose | null => {
  const { world } = ctx;
  const spec = VEHICLE_SPECS[vehicle.kind];
  const sin = Math.sin(vehicle.heading);
  const cos = Math.cos(vehicle.heading);
  const kerb = kerbSide(world, vehicle);
  const beside = Math.max(0.45, spec.width / 2) + 0.65;
  const beyond = spec.length / 2 + 0.75;
  const door = spec.length * 0.2;

  const free = (x: number, z: number) =>
    world.isClear(x, z, BODY_RADIUS) &&
    !isWet(world, x, z) &&
    clearOfTraffic(ctx, vehicle, x, z) &&
    ctx.pedestrians.every((p) => !p.active || Math.hypot(p.x - x, p.z - z) > 0.75);

  const spots = [kerb, -kerb]
    .flatMap((side) => [door, 0, -door * 1.6].map((along) => [side * beside, along]))
    .concat([
      [0, -beyond],
      [0, beyond],
    ]);
  for (const [left, along] of spots) {
    const x = vehicle.x + cos * left + sin * along;
    const z = vehicle.z - sin * left + cos * along;
    if (free(x, z)) return { x, z, heading: Math.atan2(x - vehicle.x, z - vehicle.z) };
  }
  return null;
};
