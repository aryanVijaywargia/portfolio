import type { UsableCrossing } from "./sidewalks";
import type { Vehicle } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";

/**
 * True when `x, z` is under the vehicle or will be within `seconds`, with `margin` metres of
 * personal space on every side.
 */
export const inPathOf = (
  vehicle: Vehicle,
  x: number,
  z: number,
  seconds: number,
  margin: number
) => {
  const { length, width } = VEHICLE_SPECS[vehicle.kind];
  const dx = x - vehicle.x;
  const dz = z - vehicle.z;
  const sin = Math.sin(vehicle.heading);
  const cos = Math.cos(vehicle.heading);
  if (Math.abs(dx * cos - dz * sin) > width / 2 + margin) return false;
  const ahead = (dx * sin + dz * cos) * (vehicle.speed < 0 ? -1 : 1);
  const half = length / 2 + margin;
  return ahead > -half && ahead < half + Math.abs(vehicle.speed) * seconds;
};

/** The first vehicle whose path covers the point, or null. */
export const threatAt = (
  vehicles: readonly Vehicle[],
  x: number,
  z: number,
  seconds: number,
  margin: number
) => {
  for (let i = 0; i < vehicles.length; i += 1) {
    const vehicle = vehicles[i];
    if (!vehicle.active) continue;
    if (Math.abs(vehicle.x - x) > 35 || Math.abs(vehicle.z - z) > 35) continue;
    if (inPathOf(vehicle, x, z, seconds, margin)) return vehicle;
  }
  return null;
};

export type CrossingTraffic = "empty" | "safe" | "unsafe";

/**
 * Reads the road either side of a crossing. `safe` means every vehicle near it is stopped, slow
 * or still far enough away to stop comfortably.
 */
export const readCrossing = (
  { source, ends }: UsableCrossing,
  vehicles: readonly Vehicle[]
): CrossingTraffic => {
  const cx = (ends[0].x + ends[1].x) / 2;
  const cz = (ends[0].z + ends[1].z) / 2;
  const half = source.road.width / 2;
  let result: CrossingTraffic = "empty";
  for (let i = 0; i < vehicles.length; i += 1) {
    const vehicle = vehicles[i];
    if (!vehicle.active) continue;
    const dx = cx - vehicle.x;
    const dz = cz - vehicle.z;
    const reach = Math.hypot(dx, dz);
    if (reach > 45) continue;
    const { length } = VEHICLE_SPECS[vehicle.kind];
    const speed = Math.abs(vehicle.speed);
    const sign = vehicle.speed < 0 ? -1 : 1;
    const ahead = (dx * Math.sin(vehicle.heading) + dz * Math.cos(vehicle.heading)) * sign;
    const side = Math.abs(dx * Math.cos(vehicle.heading) - dz * Math.sin(vehicle.heading));
    // Standing on the stripes, whatever its speed.
    if (reach < half + length / 2 && Math.abs(ahead) < length / 2 + 1.2 && side < half + 1) {
      return "unsafe";
    }
    if (vehicle.control === "none" || ahead < 0) continue;
    if (side > half + 2 && reach > half + 9) continue;
    result = "safe";
    // Room to stop at a gentle 4 m/s², plus a second to notice.
    if (speed > 1.6 && ahead - length / 2 - 2 < speed + (speed * speed) / 8) return "unsafe";
  }
  return result;
};
