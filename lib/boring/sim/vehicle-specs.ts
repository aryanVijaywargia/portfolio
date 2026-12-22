import type { VehicleKind } from "./types";

export type VehicleSpec = {
  label: string;
  length: number;
  width: number;
  height: number;
  /** Player handling, m/s and m/s². */
  topSpeed: number;
  reverseSpeed: number;
  acceleration: number;
  braking: number;
  /** Tightest turning circle at low speed, in metres. */
  turnRadius: number;
  /** 0 to 1: how quickly sideways slip dies away. */
  grip: number;
  /** Ambient traffic: fraction of the lane limit it keeps to, and how common it is. */
  cruise: number;
  spawnWeight: number;
  /** Extra offset towards the kerb, for slow road users. */
  kerbBias: number;
};

export const VEHICLE_SPECS: Record<VehicleKind, VehicleSpec> = {
  hatchback: {
    label: "hatchback",
    length: 3.9,
    width: 1.75,
    height: 1.55,
    topSpeed: 27,
    reverseSpeed: 7,
    acceleration: 13,
    braking: 24,
    turnRadius: 4.8,
    grip: 0.9,
    cruise: 0.95,
    spawnWeight: 32,
    kerbBias: 0,
  },
  auto: {
    label: "autorickshaw",
    length: 2.8,
    width: 1.4,
    height: 1.8,
    topSpeed: 21,
    reverseSpeed: 6,
    acceleration: 11,
    braking: 21,
    turnRadius: 3,
    grip: 0.95,
    cruise: 0.8,
    spawnWeight: 28,
    kerbBias: 0.3,
  },
  scooter: {
    label: "scooter",
    length: 1.9,
    width: 0.75,
    height: 1.6,
    topSpeed: 22,
    reverseSpeed: 2.5,
    acceleration: 12,
    braking: 20,
    turnRadius: 3,
    grip: 0.92,
    cruise: 0.9,
    spawnWeight: 26,
    kerbBias: 0.5,
  },
  bus: {
    label: "city bus",
    length: 9.4,
    width: 2.5,
    height: 3.1,
    topSpeed: 17,
    reverseSpeed: 4,
    acceleration: 4,
    braking: 11,
    turnRadius: 9,
    grip: 0.97,
    cruise: 0.75,
    // It cannot turn round where the lakefront's wide roads end, so none wander there.
    spawnWeight: 0,
    kerbBias: 0,
  },
  bicycle: {
    label: "bicycle",
    length: 1.8,
    width: 0.6,
    height: 1.65,
    topSpeed: 9,
    reverseSpeed: 1.5,
    acceleration: 5,
    braking: 10,
    turnRadius: 2.4,
    grip: 0.98,
    cruise: 0.42,
    spawnWeight: 8,
    kerbBias: 0.9,
  },
};
