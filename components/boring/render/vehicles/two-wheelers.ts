import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { addPlate, addWheel, Assembly, COLORS } from "./assembly";
import { fewer, join, lump, pipe, roundBox } from "./shapes";

const SIDES = [1, -1] as const;

/** A step-through scooter. White takes the paint colour. */
export const buildScooter = () => {
  const a = new Assembly();
  const paint = a.part("paint", "paint");
  const plastic = a.part("body", "plastic");
  const chrome = a.part("body", "chrome");

  // Tail: full round the engine, narrow under the lamp.
  const tail = join(
    roundBox([0, 0.58, -0.42], [0.19, 0.17, 0.42], 0.13, (p) => {
      p.y -= 0.16 * Math.max(0, -p.z) - 0.05;
      p.x /= 1 - 0.32 * Math.max(0, -p.z / 0.42);
    }),
    roundBox([0, 0.5, -0.12], [0.13, 0.22, 0.12], 0.08),
    0.1
  );
  paint.add(lump(tail, [0, 0.6, -0.4], [16, 20]), "#ffffff");
  a.part("body", "canvas").add(
    lump(
      roundBox([0, 0.785, -0.36], [0.145, 0.055, 0.4], 0.05, (p) => {
        p.y -= 0.1 * Math.max(0, -p.z - 0.05);
        p.x /= 1 - 0.2 * Math.max(0, p.z / 0.4);
      }),
      [0, 0.79, -0.34],
      [12, 14]
    ),
    COLORS.seat
  );
  plastic.add(
    lump(roundBox([0, 0.3, 0.16], [0.17, 0.035, 0.25], 0.03), [0, 0.3, 0.16], [6, 12]),
    COLORS.plastic
  );
  // Leg shield, curved round the knees.
  const shield = roundBox([0, 0.64, 0.45], [0.235, 0.33, 0.045], 0.04, (p) => {
    p.z += p.y * 0.28 + p.x * p.x * 2.2;
    p.x /= 1 - 0.28 * Math.max(0, -p.y / 0.33);
  });
  paint.add(lump(shield, [0, 0.64, 0.45], [6, 28]), "#ffffff");
  plastic.add(
    lump(
      roundBox([0, 0.7, 0.385], [0.13, 0.17, 0.03], 0.03, (p) => (p.z += p.y * 0.28)),
      [0, 0.7, 0.385],
      [4, 14]
    ),
    "#3a3b40"
  );

  const pivot: Vec3 = [0, 0.9, 0.44];
  const fork = a.part("fork", "paint", pivot);
  const guard = new THREE.CylinderGeometry(0.255, 0.255, 0.13, 14, 1, true, 0.4, 2.2);
  fork.add(guard.rotateZ(Math.PI / 2).rotateX(-0.2), "#d8d4c9", { at: [0, 0.225, 0.66] });
  const nose = roundBox([0, 1.0, 0.45], [0.13, 0.085, 0.1], 0.07, (p) => (p.z += p.y * 0.3));
  fork.add(lump(nose, [0, 1.0, 0.45], [8, 14]), "#d8d4c9");
  const controls = a.part("fork", "plastic", pivot);
  controls.add(
    pipe(
      [
        [0.34, 1.045, 0.3],
        [0.16, 1.05, 0.42],
        [-0.16, 1.05, 0.42],
        [-0.34, 1.045, 0.3],
      ],
      0.012,
      12,
      6
    ),
    COLORS.plastic
  );
  controls.add(
    pipe(
      [
        [0, 0.24, 0.66],
        [0, 0.95, 0.46],
      ],
      0.035
    ),
    COLORS.plastic
  );
  SIDES.forEach((side) => {
    controls.add(
      pipe(
        [
          [side * 0.36, 1.044, 0.29],
          [side * 0.25, 1.047, 0.355],
        ],
        0.018
      ),
      COLORS.rubber
    );
    controls.add(
      pipe(
        [
          [side * 0.2, 1.06, 0.41],
          [side * 0.27, 1.2, 0.4],
          [side * 0.3, 1.24, 0.38],
        ],
        0.006,
        5,
        5
      ),
      COLORS.plastic
    );
    const mirror: Vec3 = [side * 0.31, 1.27, 0.375];
    controls.add(
      lump(roundBox(mirror, [0.055, 0.035, 0.015], 0.014), mirror, [4, 12]),
      COLORS.plastic
    );
    a.part("fork", "glass", pivot).box([0.09, 0.052, 0.003], "#7f8b93", {
      at: [mirror[0], mirror[1], mirror[2] - 0.0165],
    });
    const turn = a.part(side > 0 ? "left" : "right", "lamp");
    (
      [
        [side * 0.15, 0.82, 0.5],
        [side * 0.105, 0.72, -0.8],
      ] as Vec3[]
    ).forEach((at) =>
      turn.add(lump(roundBox(at, [0.035, 0.024, 0.03], 0.02), at, [4, 8]), "#ffffff")
    );
    chrome.add(
      pipe(
        [
          [side * 0.12, 0.755, -0.5],
          [side * 0.125, 0.83, -0.78],
          [0, 0.85, -0.86],
        ],
        0.012,
        8,
        6
      ),
      COLORS.steel
    );
  });
  const lamp: Vec3 = [0, 1.0, 0.535];
  a.part("head", "lamp").add(
    lump(roundBox(lamp, [0.075, 0.05, 0.025], 0.024), lamp, [4, 14]),
    "#ffffff"
  );
  const rear: Vec3 = [0, 0.715, -0.85];
  a.part("tail", "lamp").add(
    lump(roundBox(rear, [0.07, 0.035, 0.03], 0.025), rear, [4, 14]),
    "#ffffff"
  );
  plastic.box([0.17, 0.24, 0.012], COLORS.plastic, { at: [0, 0.52, -0.83], rotate: [0.2, 0, 0] });
  addPlate(a, [0, 0.56, -0.85], -1, "BPL 9 6218", 0.22);
  // Silencer and engine block.
  chrome.add(
    pipe(
      [
        [-0.17, 0.27, -0.3],
        [-0.185, 0.27, -0.55],
        [-0.185, 0.31, -0.9],
      ],
      0.042,
      8,
      9
    ),
    "#55534f"
  );
  plastic.add(
    lump(roundBox([0.12, 0.28, -0.45], [0.06, 0.09, 0.22], 0.05), [0.12, 0.28, -0.45], [8, 10]),
    "#4a4b4e"
  );
  addWheel(a, {
    part: "frontWheel",
    at: [0, 0.215, 0.66],
    radius: 0.215,
    width: 0.09,
    side: 0,
    spokes: 5,
  });
  addWheel(a, {
    part: "wheel",
    at: [0, 0.215, -0.6],
    radius: 0.215,
    width: 0.1,
    side: 0,
    spokes: 5,
  });
  return a.build();
};

export const CRANK: Vec3 = [0, 0.32, -0.04];
export const CRANK_LENGTH = 0.17;
const BIKE_WHEEL = 0.33;

/** A roadster bicycle with a carrier. The pedals turn with the rider's feet. */
export const buildBicycle = () => {
  const a = new Assembly();
  const paint = a.part("paint", "paint");
  const chrome = a.part("body", "chrome");
  const plastic = a.part("body", "plastic");
  const axles: [part: "wheel" | "frontWheel", z: number][] = [
    ["wheel", -0.52],
    ["frontWheel", 0.54],
  ];
  axles.forEach(([part, z]) => {
    const at: Vec3 = [0, BIKE_WHEEL, z];
    const ring = (radius: number, tube: number, sides: number) =>
      new THREE.TorusGeometry(radius, tube, fewer(sides, 3), fewer(28)).rotateY(Math.PI / 2);
    a.part(part, "rubber", at).add(ring(BIKE_WHEEL - 0.018, 0.018, 7), COLORS.rubber, { at });
    const metal = a.part(part, "chrome", at);
    metal.add(ring(BIKE_WHEEL - 0.042, 0.009, 5), COLORS.steel, { at });
    metal.add(
      new THREE.CylinderGeometry(0.018, 0.018, 0.09, 8).rotateZ(Math.PI / 2),
      COLORS.steel,
      { at }
    );
    for (let i = 0; i < 12; i += 1) {
      const angle = (i / 12) * Math.PI * 2;
      const [y, dz] = [Math.cos(angle) * 0.145, Math.sin(angle) * 0.145];
      metal.box([0.003, 0.29, 0.003], COLORS.steel, {
        at: [i % 2 ? 0.012 : -0.012, at[1] + y, z + dz],
        rotate: [angle, 0, 0],
      });
    }
  });
  const seat: Vec3 = [0, 0.8, -0.2];
  const neck: Vec3 = [0, 0.82, 0.38];
  const hub: Vec3 = [0, BIKE_WHEEL, -0.52];
  (
    [
      [seat, CRANK],
      [[0, 0.72, 0.41], CRANK],
      [[0, 0.77, -0.19], neck],
      [[0, 0.68, 0.42], neck],
    ] as [Vec3, Vec3][]
  ).forEach((ends) => paint.add(pipe(ends, 0.016, 1, 8), "#ffffff"));
  SIDES.forEach((side) => {
    paint.add(
      pipe(
        [
          [side * 0.03, CRANK[1], CRANK[2]],
          [side * 0.05, hub[1], hub[2]],
        ],
        0.01,
        1,
        6
      ),
      "#ffffff"
    );
    paint.add(
      pipe(
        [
          [side * 0.02, 0.77, -0.2],
          [side * 0.05, hub[1], hub[2]],
        ],
        0.009,
        1,
        6
      ),
      "#ffffff"
    );
    chrome.add(
      pipe(
        [
          [side * 0.06, 0.7, -0.78],
          [side * 0.05, hub[1], hub[2]],
        ],
        0.006,
        1,
        5
      ),
      COLORS.steel
    );
  });
  chrome.add(pipe([seat, [0, 0.88, -0.215]], 0.012), COLORS.steel);
  const saddle = roundBox([0, 0.905, -0.22], [0.085, 0.035, 0.13], 0.03, (p) => {
    p.x /= 1 - 0.65 * Math.max(0, (p.z + 0.03) / 0.16);
  });
  a.part("body", "canvas").add(lump(saddle, [0, 0.905, -0.25], [8, 12]), COLORS.seat);
  // Carrier with a tied bundle.
  plastic.box([0.13, 0.012, 0.4], COLORS.plastic, { at: [0, 0.71, -0.6] });
  const bundle = roundBox([0, 0.8, -0.6], [0.14, 0.085, 0.17], 0.06);
  a.part("body", "canvas").add(lump(bundle, [0, 0.8, -0.6], [8, 12]), "#9b7a4c");
  plastic.box([0.29, 0.178, 0.014], "#4f3a2a", { at: [0, 0.8, -0.6] });
  // Mudguards, chain guard and lamps.
  const guard = (part: "body" | "fork", z: number, tilt: number, pivot?: Vec3) =>
    a
      .part(part, "paint", pivot)
      .add(
        new THREE.CylinderGeometry(0.35, 0.35, 0.05, 14, 1, true, 0.6, 2.2)
          .rotateZ(Math.PI / 2)
          .rotateX(tilt),
        COLORS.plastic,
        { at: [0, BIKE_WHEEL, z] }
      );
  const pivot: Vec3 = [0, 0.8, 0.4];
  guard("body", -0.52, -0.25);
  guard("fork", 0.54, -0.1, pivot);
  plastic.box([0.008, 0.07, 0.44], COLORS.plastic, { at: [-0.055, 0.34, -0.28] });
  const lamp: Vec3 = [0, 0.62, -0.86];
  a.part("tail", "lamp").add(
    lump(roundBox(lamp, [0.025, 0.03, 0.012], 0.01), lamp, [4, 8]),
    "#ffffff"
  );

  const fork = a.part("fork", "chrome", pivot);
  SIDES.forEach((side) =>
    fork.add(
      pipe(
        [
          [side * 0.035, 0.68, 0.43],
          [side * 0.045, BIKE_WHEEL, 0.54],
        ],
        0.01,
        1,
        6
      ),
      COLORS.steel
    )
  );
  fork.add(
    pipe(
      [
        [0, 0.66, 0.43],
        [0, 0.98, 0.36],
      ],
      0.013
    ),
    COLORS.steel
  );
  fork.add(
    pipe(
      [
        [0.27, 1.0, 0.18],
        [0.24, 1.01, 0.32],
        [0, 0.98, 0.37],
        [-0.24, 1.01, 0.32],
        [-0.27, 1.0, 0.18],
      ],
      0.01,
      18,
      6
    ),
    COLORS.steel
  );
  SIDES.forEach((side) =>
    a.part("fork", "plastic", pivot).add(
      pipe(
        [
          [side * 0.27, 1.0, 0.16],
          [side * 0.262, 1.002, 0.25],
        ],
        0.016
      ),
      COLORS.rubber
    )
  );
  a.part("fork", "chrome", pivot).add(new THREE.SphereGeometry(0.045, 10, 8), COLORS.steel, {
    at: [0, 0.92, 0.43],
  });

  const crank = a.part("crank", "chrome", CRANK);
  crank.add(new THREE.TorusGeometry(0.085, 0.008, 5, 20).rotateY(Math.PI / 2), COLORS.steel, {
    at: [-0.05, CRANK[1], CRANK[2]],
  });
  SIDES.forEach((side) => {
    crank.box([0.012, CRANK_LENGTH, 0.02], COLORS.steel, {
      at: [side * 0.065, CRANK[1] + (side * CRANK_LENGTH) / 2, CRANK[2]],
    });
    crank.box([0.085, 0.02, 0.07], COLORS.plastic, {
      at: [side * 0.115, CRANK[1] + side * CRANK_LENGTH, CRANK[2]],
    });
  });
  return a.build();
};
