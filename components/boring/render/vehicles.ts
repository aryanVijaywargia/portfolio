import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";
import type { Player, Vehicle, VehicleKind } from "lib/boring/sim/types";
import { VEHICLE_SPECS } from "lib/boring/sim/vehicle-specs";
import { angleDelta } from "lib/boring/world/geometry";

import { PALETTE } from "./materials";
import { ContactShade } from "./people/contact-shade";
import { Crowd, type Showing } from "./people/crowd";
import { Figure } from "./people/figure";
import { Skeleton } from "./people/skeleton";
import { ARYAN, riderLook, type Look } from "./people/wardrobe";
import { buildAuto } from "./vehicles/auto";
import { buildBus } from "./vehicles/bus";
import { buildHatchback } from "./vehicles/hatchback";
import { vehicleMaterial, vehicleShadowMaterial } from "./vehicles/material";
import { seatOf } from "./vehicles/seats";
import { Steam } from "./vehicles/steam";
import { sketch } from "./vehicles/shapes";
import { buildBicycle, buildScooter } from "./vehicles/two-wheelers";
import { castOnly, type Detail, detailAt, view } from "./view";

export type VehiclesHandle = {
  group: THREE.Group;
  update(vehicles: readonly Vehicle[], player: Player, dt: number): void;
  dispose(): void;
};

type Model = {
  build: () => THREE.BufferGeometry;
  /** Colours the paint can take. Vehicles in livery have white only. */
  paints: string[];
  wheelRadius: number;
  /** Roll per m/s² of cornering. Cars lean out of a bend, two-wheelers into it. */
  roll: number;
  pitch: number;
  /** Two-wheelers tip over their tyres instead of swaying on springs. */
  tips: boolean;
  /** Where steam escapes. */
  vent: Vec3;
};

const MODELS: Record<VehicleKind, Model> = {
  hatchback: {
    build: buildHatchback,
    paints: ["#e4ded2", "#8f2f2a", "#3e6880", "#9da3a6", "#b8662c", "#2f5a55", "#33363c"],
    wheelRadius: 0.315,
    roll: 0.0075,
    pitch: 0.0045,
    tips: false,
    vent: [0, 0.95, 1.4],
  },
  auto: {
    build: buildAuto,
    paints: ["#ffffff"],
    wheelRadius: 0.235,
    roll: 0.011,
    pitch: 0.006,
    tips: false,
    vent: [0.1, 0.75, -1.35],
  },
  scooter: {
    build: buildScooter,
    paints: ["#3d6f8a", "#9c332a", "#d9d2c2", "#424c60", "#b3822f", "#4f7355"],
    wheelRadius: 0.215,
    roll: -0.07,
    pitch: 0.004,
    tips: true,
    vent: [0, 0.6, -0.5],
  },
  bus: {
    build: buildBus,
    paints: ["#ffffff"],
    wheelRadius: 0.47,
    roll: 0.006,
    pitch: 0.003,
    tips: false,
    vent: [0, 1.2, -4.7],
  },
  bicycle: {
    build: buildBicycle,
    paints: ["#1f4a4e", "#6d2a26", "#2d4668", "#2b2d31"],
    wheelRadius: 0.33,
    roll: -0.065,
    pitch: 0.001,
    tips: true,
    vent: [0, 0.8, 0],
  },
};
const KINDS = Object.keys(MODELS) as VehicleKind[];
const ROAD_Y = 0.05;
const SPRING_Y = 0.32;
const KHAKI = "#9a7f4f";
/** The simulation pools 48 vehicles; the rest is slack. */
const CAPACITY = 64;
const CRANK_RATIO = 0.42;
const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);

const FLOATS = { lamps: 4, motion: 3, sway: 2, paintColor: 3, sun: 1 } as const;
/** The vehicles of one kind that share a model this frame. */
type Fleet = {
  mesh: THREE.InstancedMesh;
  data: Record<keyof typeof FLOATS, THREE.InstancedBufferAttribute>;
  count: number;
};
type Fleets = { full: Fleet; low: Fleet; shadow: Fleet | null; paints: THREE.Color[] };

/** Smoothed, purely visual state per pool slot. */
class Ride {
  speed: number;
  heading: number;
  roll = 0;
  pitch = 0;
  spin = 0;
  crank = 0;
  tint = -1;
  look: Look | null = null;
  detail: Detail = "full";
  readonly figure: Figure;

  constructor(vehicle: Vehicle) {
    this.speed = vehicle.speed;
    this.heading = vehicle.heading;
    this.figure = new Figure(vehicle.id);
  }

  step(vehicle: Vehicle, { roll, pitch, wheelRadius }: Model, dt: number) {
    if (dt <= 0) return;
    const turned = angleDelta(this.heading, vehicle.heading);
    // A recycled slot jumps to a new pose; that is not cornering.
    const rate = Math.abs(turned) > 0.5 ? 0 : turned / dt;
    const push = Math.max(-7, Math.min(7, rate * vehicle.speed));
    const surge = Math.max(-11, Math.min(11, (vehicle.speed - this.speed) / dt));
    const ease = 1 - Math.exp(-dt * 7);
    this.roll += (push * roll - this.roll) * ease;
    this.pitch += (-surge * pitch - this.pitch) * ease;
    const rolled = (vehicle.speed / wheelRadius) * dt;
    this.spin = (this.spin + rolled) % (Math.PI * 2);
    this.crank = (this.crank + Math.max(0, rolled) * CRANK_RATIO) % (Math.PI * 2);
    this.speed = vehicle.speed;
    this.heading = vehicle.heading;
  }

  /** Whoever drives this vehicle in the traffic. */
  driver(vehicle: Vehicle) {
    if (!this.look || this.tint !== vehicle.tint) {
      this.tint = vehicle.tint;
      const uniform = vehicle.kind === "auto" ? KHAKI : undefined;
      this.look = riderLook(vehicle.tint, vehicle.kind === "scooter" ? "helmet" : "shirt", uniform);
    }
    return this.look;
  }
}

/**
 * One draw call per kind and model in view, a few for riders, and one each for contact shade,
 * steam and the marker over a vehicle that is free to take.
 */
export const createVehicles = ({ shadows }: { shadows: boolean }): VehiclesHandle => {
  const group = new THREE.Group();
  group.name = "vehicles";
  const body = vehicleMaterial();
  const depth = vehicleShadowMaterial();
  const riders = new Crowd("aryan", ["shirt", "helmet"], CAPACITY, shadows);
  const shade = new ContactShade(CAPACITY, shadows ? 0.62 : 0.72, 0.55);
  const steam = new Steam(4);
  group.add(riders.group, shade.mesh, steam.mesh);

  const createFleet = (model: THREE.BufferGeometry, castsOnly = false): Fleet => {
    const geometry = model.clone();
    const data = Object.fromEntries(
      Object.entries(FLOATS).map(([name, size]) => {
        const attribute = new THREE.InstancedBufferAttribute(
          new Float32Array(CAPACITY * size),
          size
        );
        attribute.setUsage(THREE.DynamicDrawUsage);
        geometry.setAttribute(name, attribute);
        return [name, attribute];
      })
    ) as Fleet["data"];
    const mesh = new THREE.InstancedMesh(geometry, body, CAPACITY);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.receiveShadow = shadows;
    // Instances are spread around the player, so one bounding sphere would never cull.
    mesh.frustumCulled = false;
    const fleet: Fleet = { mesh, data, count: 0 };
    if (castsOnly) {
      mesh.customDepthMaterial = depth;
      castOnly(
        mesh,
        () => fleet.count,
        (count) => (mesh.count = count)
      );
    }
    group.add(mesh);
    return fleet;
  };
  const fleets = Object.fromEntries(
    KINDS.map((kind): [VehicleKind, Fleets] => {
      const { build, paints } = MODELS[kind];
      const simple = sketch(build);
      return [
        kind,
        {
          full: createFleet(build()),
          low: createFleet(simple),
          shadow: shadows ? createFleet(simple, true) : null,
          paints: paints.map((hex) => new THREE.Color(hex)),
        },
      ];
    })
  ) as Record<VehicleKind, Fleets>;
  const all = KINDS.flatMap((kind) => {
    const { full, low, shadow } = fleets[kind];
    return shadow ? [full, low, shadow] : [full, low];
  });

  const marker = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.13).scale(1, 1.5, 1),
    new THREE.MeshStandardMaterial({
      color: PALETTE.mustard,
      emissive: PALETTE.mustard,
      emissiveIntensity: 0.9,
      roughness: 0.35,
    }),
    CAPACITY
  );
  marker.frustumCulled = false;
  group.add(marker);

  const rides: Ride[] = [];
  const skeleton = new Skeleton();
  const matrix = new THREE.Matrix4();
  const swayed = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  let time = 0;

  const drawRider = (
    vehicle: Vehicle,
    ride: Ride,
    player: Player,
    dt: number,
    showing: Omit<Showing, "fade">
  ) => {
    const seat = seatOf(vehicle.kind, vehicle.steer, ride.crank);
    if (!seat || !vehicle.occupied) return;
    const own = vehicle === player.vehicle;
    // While getting in or out, the player is still drawn on foot.
    if (own && (player.mode === "entering-vehicle" || player.mode === "exiting-vehicle")) return;
    const look = own ? ARYAN : ride.driver(vehicle);
    const glance = vehicle.steer * 0.5;
    ride.figure.sit(skeleton, seat, dt, Math.max(-0.5, Math.min(0.5, glance)), false);
    riders.add(look, skeleton, swayed, { ...showing, fade: 1 });
  };

  /** Adds the vehicle to one of the models of its kind, at `matrix`. */
  const enter = (fleet: Fleet, vehicle: Vehicle, ride: Ride, sun: number) => {
    const { mesh, data, count: index } = fleet;
    if (index >= CAPACITY) return;
    fleet.count += 1;
    mesh.setMatrixAt(index, matrix);
    const dead = vehicle.stalled ?? false;
    const running = vehicle.occupied && !dead;
    const blink = time % 0.8 < 0.45 ? 1 : 0;
    data.lamps.setXYZW(
      index,
      running ? 1 : 0,
      running && vehicle.braking ? 1 : 0,
      dead || vehicle.indicator < 0 ? blink : 0,
      dead || vehicle.indicator > 0 ? blink : 0
    );
    data.motion.setXYZ(index, vehicle.steer, ride.spin, ride.crank);
    const { tips } = MODELS[vehicle.kind];
    data.sway.setXY(index, tips ? 0 : ride.pitch, tips ? 0 : ride.roll);
    data.sun.setX(index, sun);
    const { paints } = fleets[vehicle.kind];
    const paint = paints[Math.min(paints.length - 1, Math.floor(vehicle.tint * paints.length))];
    data.paintColor.setXYZ(index, paint.r, paint.g, paint.b);
  };

  const draw = (vehicle: Vehicle, player: Player, dt: number) => {
    const { kind, x, z, heading } = vehicle;
    const model = MODELS[kind];
    const ride = (rides[vehicle.id] ??= new Ride(vehicle));
    ride.step(vehicle, model, dt);
    const { length, width, height } = VEHICLE_SPECS[kind];
    const seen =
      view.shows(x, ROAD_Y, z, height, length / 2) &&
      (vehicle === player.vehicle || !view.blockedBy(x, z, heading, width, height, length));
    const casts = view.casts(x, ROAD_Y, z, height, length / 2);
    if (!seen && !casts) return;

    const { roll, pitch } = ride;
    euler.set(model.tips ? pitch : 0, heading, model.tips ? roll : 0);
    position.set(x, ROAD_Y, z);
    matrix.compose(position, turn.setFromEuler(euler), ONE);
    // A bus fills as much of the picture as a car does at half the distance.
    const apparent = view.distance(x, z) / Math.max(1, length / 5);
    ride.detail = vehicle === player.vehicle ? "full" : detailAt(apparent, ride.detail);
    const { full, low, shadow } = fleets[kind];
    const sun = view.openSun(x, ROAD_Y + height * 0.6, z);
    if (seen) enter(ride.detail === "full" ? full : low, vehicle, ride, sun);
    if (casts && shadow) enter(shadow, vehicle, ride, sun);

    // The same sway as in the shader, for whoever sits inside.
    swayed.copy(matrix);
    if (!model.tips) {
      swayed.multiply(springs.makeTranslation(0, SPRING_Y, 0));
      swayed.multiply(springs.makeRotationFromEuler(tilt.set(pitch, 0, roll)));
      swayed.multiply(springs.makeTranslation(0, -SPRING_Y, 0));
    }
    drawRider(vehicle, ride, player, dt, { detail: ride.detail, seen, casts, sun });

    if (!seen) return;
    shade.add(x, ROAD_Y, z, heading, width * 1.25, length * 1.1);
    if (vehicle.stalled) steam.add(position.set(...model.vent).applyMatrix4(swayed), time);
    if (vehicle.consented && !vehicle.occupied) {
      const lift = height + 0.5 + Math.sin(time * 2.6) * 0.07;
      turn.setFromAxisAngle(UP, time * 1.4);
      marker.setMatrixAt(marker.count, matrix.compose(position.set(x, lift, z), turn, ONE));
      marker.count += 1;
    }
  };
  const springs = new THREE.Matrix4();
  const tilt = new THREE.Euler();

  return {
    group,
    update(vehicles, player, dt) {
      time += dt;
      all.forEach((fleet) => (fleet.count = 0));
      marker.count = 0;
      riders.begin();
      shade.begin();
      steam.begin();
      vehicles.forEach((vehicle) => vehicle.active && draw(vehicle, player, dt));
      riders.end();
      shade.end();
      steam.end();
      all.forEach(({ mesh, data, count }) => {
        mesh.visible = count > 0;
        if (!mesh.visible) return;
        if (!mesh.castShadow) mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
        Object.values(data).forEach((attribute) => (attribute.needsUpdate = true));
      });
      marker.visible = marker.count > 0;
      marker.instanceMatrix.needsUpdate = marker.visible;
    },
    dispose() {
      [...all.map(({ mesh }) => mesh), marker].forEach((mesh) => {
        mesh.geometry.dispose();
        mesh.dispose();
      });
      body.dispose();
      depth.dispose();
      (marker.material as THREE.Material).dispose();
      riders.dispose();
      shade.dispose();
      steam.dispose();
      group.clear();
    },
  };
};
