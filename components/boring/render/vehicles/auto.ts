import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { addPlate, addWheel, Assembly, COLORS } from "./assembly";
import { hull, join, lump, panel, pipe, roundBox, wheelArches } from "./shapes";

const GREEN = "#1c6741";
const YELLOW = "#dca41e";
const CANVAS = "#1d1d20";
const PIPING = "#303035";
const MAROON = "#5e211f";
const SIDES = [1, -1] as const;

/** The autorickshaw: green tub, yellow band and a black canvas hood. */
export const buildAuto = () => {
  const a = new Assembly();
  const paint = a.part("body", "paint");
  const plastic = a.part("body", "plastic");
  const canvas = a.part("body", "canvas");
  const chrome = a.part("body", "chrome");

  // Passenger tub, wider at the hips, over the rear wheels.
  const tub = wheelArches(
    roundBox([0, 0.62, -0.79], [0.66, 0.3, 0.56], 0.13, (p) => {
      p.x /= 1 - 0.07 * Math.max(0, -p.y / 0.3);
    }),
    [{ y: 0.27, z: -0.84, radius: 0.335 }]
  );
  paint.add(hull(tub, { axis: [0, 0.72, -0.79], steps: [18, 26] }), GREEN);
  // Yellow band round the top of the tub.
  SIDES.forEach((side) =>
    paint.add(
      panel(tub, {
        facing: side > 0 ? "left" : "right",
        u: [-1.3, -0.28],
        v: [0.76, 0.865],
        steps: [12, 2],
        lift: 0.006,
      }),
      YELLOW
    )
  );
  paint.add(
    panel(tub, { facing: "back", u: [-0.6, 0.6], v: [0.76, 0.865], steps: [14, 2], lift: 0.006 }),
    YELLOW
  );

  canvas.add(
    panel(tub, { facing: "top", u: [-0.57, 0.57], v: [-1.24, -0.3], steps: [6, 5], lift: 0.006 }),
    "#2b2724"
  );

  // Floor and front cowl.
  const floor = roundBox([0, 0.35, 0.28], [0.56, 0.055, 0.78], 0.04);
  plastic.add(lump(floor, [0, 0.35, 0.28], [6, 16]), "#2c2e2d");
  SIDES.forEach((side) =>
    paint.add(
      lump(
        roundBox([side * 0.575, 0.375, 0.18], [0.045, 0.075, 0.62], 0.035),
        [side * 0.575, 0.375, 0.18],
        [8, 10]
      ),
      GREEN
    )
  );
  const cowl = join(
    roundBox([0, 0.7, 0.98], [0.545, 0.36, 0.17], 0.14, (p) => {
      const low = Math.max(0, -p.y / 0.36);
      p.x /= 1 - 0.3 * low;
      p.z += 0.1 * p.x * p.x * 1.6 + p.y * 0.14;
    }),
    roundBox([0, 0.68, 1.13], [0.15, 0.26, 0.13], 0.1, (p) => {
      p.z += p.y * 0.2;
    }),
    0.12
  );
  paint.add(hull(cowl, { axis: [0, 0.72, 1.0], steps: [12, 24] }), GREEN);
  paint.add(
    panel(cowl, { facing: "front", u: [-0.47, 0.47], v: [0.95, 1.0], steps: [14, 1], lift: 0.006 }),
    YELLOW
  );
  // Mudguard over the front wheel.
  const guard = new THREE.CylinderGeometry(0.29, 0.29, 0.17, 14, 1, true, 0.55, 2.05);
  guard.rotateZ(Math.PI / 2).rotateX(-0.25);
  const fork = a.part("fork", "paint", [0, 0.9, 1.0]);
  fork.add(guard, GREEN, { at: [0, 0.27, 1.12] });

  // Windscreen frame, posts and dashboard.
  const frame: Vec3[] = [
    [0.5, 1.02, 0.93],
    [0.515, 1.35, 0.8],
    [0.48, 1.58, 0.7],
    [0, 1.615, 0.72],
    [-0.48, 1.58, 0.7],
    [-0.515, 1.35, 0.8],
    [-0.5, 1.02, 0.93],
  ];
  plastic.add(pipe(frame, 0.024, 18, 6), CANVAS);
  plastic.add(pipe([frame[0], frame[6]], 0.022), CANVAS);
  plastic.add(
    lump(roundBox([0, 0.99, 0.8], [0.45, 0.05, 0.13], 0.04), [0, 0.99, 0.8], [5, 12]),
    COLORS.plastic
  );
  plastic.add(
    pipe(
      [
        [0.1, 1.04, 0.95],
        [-0.16, 1.26, 0.862],
      ],
      0.007,
      1,
      5
    ),
    COLORS.plastic
  );
  SIDES.forEach((side) => {
    plastic.add(
      pipe(
        [
          [side * 0.6, 0.85, -0.3],
          [side * 0.6, 1.5, -0.3],
        ],
        0.02
      ),
      CANVAS
    );
    plastic.add(
      pipe(
        [
          [side * 0.575, 0.42, 0.72],
          [side * 0.55, 0.9, 0.86],
        ],
        0.02
      ),
      CANVAS
    );
  });

  // Hood: a rounded roof, closed behind the passengers, with a window in the back.
  const hood = roundBox([0, 1.27, -0.32], [0.645, 0.46, 1.0], 0.2, (p) => {
    p.y += 0.1 * p.x * p.x + 0.025 * Math.max(0, p.z);
    p.x /= 1 + 0.045 * Math.max(0, -p.y / 0.46);
  });
  canvas.add(
    hull(hood, {
      axis: [0, 1.36, -0.32],
      steps: [10, 16],
      arc: [0.015, 0.485],
      length: [-1.3, 0.65],
      both: true,
    }),
    CANVAS
  );
  SIDES.forEach((side) => {
    const facing = side > 0 ? "left" : "right";
    // Quarter panels slant forwards towards the roof.
    canvas.add(
      panel(hood, {
        facing,
        u: [0, 1],
        v: [0.84, 1.5],
        steps: [6, 5],
        lift: 0,
        both: true,
        skew: (u, v) => [-1.3 + u * (0.4 + (v - 0.84) * 0.62), v],
      }),
      CANVAS
    );
    canvas.add(
      panel(hood, {
        facing: "back",
        u: [side * 0.33, side * 0.63],
        v: [0.84, 1.7],
        steps: [6, 8],
        lift: 0,
        both: true,
      }),
      CANVAS
    );
    chrome.add(
      pipe(
        [
          [side * 0.62, 1.02, -0.62],
          [side * 0.63, 1.4, -0.5],
        ],
        0.009,
        1,
        5
      ),
      COLORS.steel
    );
  });
  canvas.add(
    panel(hood, {
      facing: "back",
      u: [-0.33, 0.33],
      v: [0.84, 1.13],
      steps: [6, 3],
      lift: 0,
      both: true,
    }),
    CANVAS
  );
  canvas.add(
    panel(hood, {
      facing: "back",
      u: [-0.33, 0.33],
      v: [1.55, 1.7],
      steps: [6, 3],
      lift: 0,
      both: true,
    }),
    CANVAS
  );
  // Seams and the window's binding.
  [-0.95, -0.45, 0.05, 0.5].forEach((z) =>
    canvas.add(
      hull((x, y, zz) => hood(x, y, zz) - 0.012, {
        axis: [0, 1.36, z],
        steps: [1, 16],
        arc: [0.015, 0.485],
        length: [z - 0.012, z + 0.012],
      }),
      PIPING
    )
  );
  const back = -1.325;
  plastic.add(
    pipe(
      [
        [-0.32, 1.14, back],
        [0.32, 1.14, back],
        [0.34, 1.16, back],
        [0.34, 1.53, back],
        [0.32, 1.55, back],
        [-0.32, 1.55, back],
        [-0.34, 1.53, back],
        [-0.34, 1.16, back],
        [-0.32, 1.14, back],
      ],
      0.013,
      24,
      4
    ),
    PIPING
  );
  [-0.11, 0.11].forEach((x) =>
    plastic.add(
      pipe(
        [
          [x, 1.14, back],
          [x, 1.55, back],
        ],
        0.006,
        1,
        4
      ),
      PIPING
    )
  );
  // The roof edge in front, bound in yellow.
  paint.add(
    hull((x, y, z) => hood(x, y, z) - 0.02, {
      axis: [0, 1.36, 0.6],
      steps: [2, 16],
      arc: [0.015, 0.485],
      length: [0.59, 0.655],
      both: true,
    }),
    YELLOW
  );

  // Seats, the rail behind the driver and the meter.
  const cushion = (at: Vec3, half: Vec3) =>
    canvas.add(lump(roundBox(at, half, 0.055), at, [6, 14]), MAROON);
  cushion([0, 0.83, -0.74], [0.52, 0.07, 0.22]);
  cushion([0, 1.0, -1.05], [0.52, 0.15, 0.06]);
  cushion([0, 0.63, 0.14], [0.27, 0.06, 0.19]);
  plastic.box([0.4, 0.2, 0.3], "#2c2e2d", { at: [0, 0.48, 0.14] });
  chrome.add(
    pipe(
      [
        [0.54, 0.42, -0.2],
        [0.54, 0.98, -0.18],
        [-0.54, 0.98, -0.18],
        [-0.54, 0.42, -0.2],
      ],
      0.014,
      18,
      6
    ),
    COLORS.steel
  );
  plastic.box([0.09, 0.09, 0.06], COLORS.plastic, { at: [0.36, 1.07, 0.79] });

  // Handlebar.
  const bars = a.part("fork", "plastic", [0, 0.95, 0.72]);
  bars.add(
    pipe(
      [
        [0.33, 1.02, 0.6],
        [0.14, 1.04, 0.7],
        [-0.14, 1.04, 0.7],
        [-0.33, 1.02, 0.6],
      ],
      0.014,
      10,
      6
    ),
    COLORS.plastic
  );
  SIDES.forEach((side) =>
    bars.add(
      pipe(
        [
          [side * 0.34, 1.02, 0.595],
          [side * 0.23, 1.028, 0.65],
        ],
        0.019
      ),
      COLORS.rubber
    )
  );
  bars.add(
    pipe(
      [
        [0, 0.5, 0.95],
        [0, 1.04, 0.7],
      ],
      0.03
    ),
    COLORS.plastic
  );

  // Wheels.
  addWheel(a, {
    part: "frontWheel",
    at: [0, 0.23, 1.12],
    radius: 0.23,
    width: 0.12,
    side: 0,
    spokes: 5,
    rim: "#c9a53a",
  });
  SIDES.forEach((side) => {
    addWheel(a, {
      part: "wheel",
      at: [side * 0.565, 0.235, -0.84],
      radius: 0.235,
      width: 0.13,
      side,
      spokes: 5,
      rim: "#c9a53a",
    });
    plastic.cylinder(0.325, 0.325, 0.2, 18, COLORS.gap, {
      at: [side * 0.47, 0.27, -0.84],
      rotate: [0, 0, Math.PI / 2],
    });
    plastic.box([0.17, 0.2, 0.012], COLORS.rubber, {
      at: [side * 0.55, 0.27, -1.22],
      rotate: [0.08, 0, 0],
    });
  });

  // Back: engine cover with slats, bumper, lamps and plate.
  const cover = { facing: "back" as const, lift: 0.005 };
  plastic.add(
    panel(tub, { ...cover, u: [-0.33, 0.33], v: [0.42, 0.73], steps: [8, 4] }),
    "#17442d"
  );
  [0.47, 0.51, 0.55].forEach((y) =>
    plastic.add(
      panel(tub, { ...cover, u: [-0.28, 0.28], v: [y, y + 0.02], steps: [6, 1], lift: 0.012 }),
      COLORS.gap
    )
  );
  chrome.add(
    pipe(
      [
        [0.03, 0.715, -1.365],
        [-0.03, 0.715, -1.365],
      ],
      0.009
    ),
    COLORS.steel
  );
  plastic.add(
    pipe(
      [
        [0.6, 0.36, -1.26],
        [0.5, 0.35, -1.38],
        [-0.5, 0.35, -1.38],
        [-0.6, 0.36, -1.26],
      ],
      0.032,
      14,
      8
    ),
    "#2b2c2f"
  );
  addPlate(a, [0, 0.645, -1.372], -1, "BPL 4 1207", 0.36);
  addPlate(a, [0, 0.6, 1.292], 1, "BPL 4 1207", 0.24);
  chrome.add(
    pipe(
      [
        [-0.36, 0.3, -1.1],
        [-0.36, 0.29, -1.42],
      ],
      0.022,
      1,
      8
    ),
    "#6d6a66"
  );
  SIDES.forEach((side) => {
    const housing: Vec3 = [side * 0.51, 0.62, -1.325];
    plastic.add(
      lump(roundBox(housing, [0.062, 0.125, 0.04], 0.03), housing, [5, 14]),
      COLORS.plastic
    );
    const lamp = (part: "tail" | "left" | "right", y: number, high: number) => {
      const at: Vec3 = [side * 0.51, y, -1.352];
      a.part(part, "lamp").add(
        lump(roundBox(at, [0.046, high, 0.022], 0.018), at, [4, 12]),
        "#ffffff"
      );
    };
    lamp("tail", 0.585, 0.055);
    lamp(side > 0 ? "left" : "right", 0.69, 0.034);
    const blinker: Vec3 = [side * 0.41, 0.86, 1.06];
    a.part(side > 0 ? "left" : "right", "lamp").add(
      lump(roundBox(blinker, [0.045, 0.035, 0.05], 0.03), blinker, [6, 10]),
      "#ffffff"
    );
    // Mirrors on stalks.
    plastic.add(
      pipe(
        [
          [side * 0.5, 1.16, 0.88],
          [side * 0.6, 1.2, 0.93],
          [side * 0.66, 1.24, 0.92],
        ],
        0.009,
        5,
        5
      ),
      COLORS.plastic
    );
    const mirror: Vec3 = [side * 0.67, 1.29, 0.92];
    plastic.add(
      lump(roundBox(mirror, [0.055, 0.075, 0.022], 0.02), mirror, [4, 12]),
      COLORS.plastic
    );
    a.part("body", "glass").box([0.09, 0.125, 0.004], "#7f8b93", {
      at: [mirror[0], mirror[1], mirror[2] - 0.0235],
    });
  });

  // Headlamp in a chrome ring.
  const face = 1.262;
  chrome.add(new THREE.TorusGeometry(0.088, 0.014, 8, 20), COLORS.steel, {
    at: [0, 0.8, face - 0.01],
  });
  a.part("head", "lamp").add(
    new THREE.SphereGeometry(0.088, 14, 5, 0, Math.PI * 2, 0, 0.9).rotateX(Math.PI / 2),
    "#ffffff",
    { at: [0, 0.8, face - 0.055] }
  );
  return a.build();
};
