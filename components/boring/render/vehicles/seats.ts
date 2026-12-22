import type { Vec3 } from "lib/boring/contract";
import type { VehicleKind } from "lib/boring/sim/types";

import type { Seat } from "../people/figure";
import { CRANK, CRANK_LENGTH } from "./two-wheelers";

type Rider = Seat & { pivot: Vec3 };

/** Where people sit in the vehicles whose riders can be seen. */
const RIDERS: Partial<Record<VehicleKind, Rider>> = {
  auto: {
    hips: [0, 0.79, 0.08],
    lean: 0.16,
    hands: [
      [0.29, 1.025, 0.62],
      [-0.29, 1.025, 0.62],
    ],
    feet: [
      [0.2, 0.49, 0.56],
      [-0.2, 0.49, 0.56],
    ],
    spread: 0.35,
    pivot: [0, 0.95, 0.72],
  },
  scooter: {
    hips: [0, 0.93, -0.24],
    lean: 0.16,
    hands: [
      [0.31, 1.045, 0.32],
      [-0.31, 1.045, 0.32],
    ],
    feet: [
      [0.11, 0.42, 0.16],
      [-0.11, 0.42, 0.16],
    ],
    spread: 0.22,
    pivot: [0, 0.9, 0.44],
  },
  bicycle: {
    hips: [0, 1.0, -0.24],
    lean: 0.34,
    hands: [
      [0.267, 1.0, 0.21],
      [-0.267, 1.0, 0.21],
    ],
    feet: [
      [0.1, 0, 0],
      [-0.1, 0, 0],
    ],
    spread: 0.05,
    pivot: [0, 0.8, 0.4],
  },
};

/** The seat with hands on the turned handlebar and, on a bicycle, feet on the pedals. */
export const seatOf = (kind: VehicleKind, steer: number, crank: number): Seat | null => {
  const rider = RIDERS[kind];
  if (!rider) return null;
  const { pivot, hands, feet } = rider;
  const [cos, sin] = [Math.cos(steer), Math.sin(steer)];
  const turned = hands.map(([x, y, z]) => [
    pivot[0] + cos * (x - pivot[0]) + sin * (z - pivot[2]),
    y,
    pivot[2] + cos * (z - pivot[2]) - sin * (x - pivot[0]),
  ]) as [Vec3, Vec3];
  if (kind !== "bicycle") return { ...rider, hands: turned };
  const pedals = feet.map(([x], i) => {
    const side = i ? -1 : 1;
    return [
      x,
      CRANK[1] + side * Math.cos(crank) * CRANK_LENGTH + 0.1,
      // The ball of the foot, not the ankle, sits on the pedal.
      CRANK[2] + side * Math.sin(crank) * CRANK_LENGTH - 0.1,
    ];
  }) as [Vec3, Vec3];
  return { ...rider, hands: turned, feet: pedals };
};
