import type { Vehicle } from "../types";
import { VEHICLE_SPECS } from "../vehicle-specs";

/** Distance from a point to a vehicle's footprint; 0 inside it. */
export const distanceToVehicle = (x: number, z: number, vehicle: Vehicle) => {
  const spec = VEHICLE_SPECS[vehicle.kind];
  const sin = Math.sin(vehicle.heading);
  const cos = Math.cos(vehicle.heading);
  const dx = x - vehicle.x;
  const dz = z - vehicle.z;
  const along = Math.max(0, Math.abs(dx * sin + dz * cos) - spec.length / 2);
  const across = Math.max(0, Math.abs(dx * cos - dz * sin) - spec.width / 2);
  return Math.hypot(along, across);
};

type Footprint = Pick<Vehicle, "kind" | "x" | "z" | "heading">;

/** How deep two footprints overlap, in metres; negative is the gap along the best axis. */
export const footprintOverlap = (a: Footprint, b: Footprint) => {
  const sa = VEHICLE_SPECS[a.kind];
  const sb = VEHICLE_SPECS[b.kind];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const turn = b.heading - a.heading;
  const c = Math.abs(Math.cos(turn));
  const s = Math.abs(Math.sin(turn));
  let least = Infinity;
  for (let i = 0; i < 2; i += 1) {
    const heading = i ? b.heading : a.heading;
    const own = i ? sb : sa;
    const other = i ? sa : sb;
    const along = Math.abs(dx * Math.sin(heading) + dz * Math.cos(heading));
    const across = Math.abs(dx * Math.cos(heading) - dz * Math.sin(heading));
    least = Math.min(
      least,
      (own.length + other.length * c + other.width * s) / 2 - along,
      (own.width + other.width * c + other.length * s) / 2 - across
    );
  }
  return least;
};
