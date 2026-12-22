import type { Vec3 } from "lib/boring/contract";

import { addPlate, addWheel, Assembly, COLORS } from "./assembly";
import { hull, join, lump, panel, pipe, roundBox, wheelArches } from "./shapes";

const SIDES = [1, -1] as const;
const AXLES = [1.2, -1.19];

/** A small five-door hatchback. White here takes the paint colour. */
export const buildHatchback = () => {
  const a = new Assembly();
  const paint = a.part("paint", "paint");
  const glass = a.part("body", "glass");
  const plastic = a.part("body", "plastic");
  const chrome = a.part("body", "chrome");

  const lower = roundBox([0, 0.6, 0], [0.86, 0.36, 1.92], 0.17, (p) => {
    // The bonnet falls towards the nose, and plan view narrows at both ends.
    const forward = Math.max(0, p.z - 0.55);
    p.y += p.y > 0 ? 0.1 * forward + 0.04 * forward * forward : 0;
    const end = Math.abs(p.z) / 1.92;
    p.x /= 1 - 0.13 * end ** 4;
    p.z += Math.sign(p.z) * 0.1 * p.x * p.x;
    p.x += Math.sign(p.x) * 0.05 * Math.max(0, -p.y / 0.36 - 0.35);
  });
  const cabin = roundBox([0, 1.06, -0.4], [0.76, 0.42, 1.34], 0.2, (p) => {
    const up = Math.max(0, (p.y + 0.24) / 0.68);
    p.x /= 1 - 0.2 * up;
    // Raked windscreen, steeper tailgate.
    if (p.z > 0) p.z /= 1 - 0.56 * up;
    else p.z /= 1 - 0.19 * up;
    p.y += 0.03 * Math.max(0, -p.z) + 0.06 * p.x * p.x;
  });
  const body = wheelArches(
    join(lower, cabin, 0.07),
    AXLES.map((z) => ({ y: 0.32, z, radius: 0.375 }))
  );
  paint.add(hull(body, { axis: [0, 0.75, 0], steps: [34, 32] }), "#ffffff");
  // Lengthwise rings are too far apart for the steep tailgate, so it gets its own skin.
  paint.add(
    panel(body, { facing: "back", u: [-0.72, 0.72], v: [0.34, 1.4], steps: [12, 14] }),
    "#ffffff"
  );

  // Glass all round. What is left between the panes reads as pillars.
  glass.add(
    panel(body, {
      lift: 0.012,
      facing: "top",
      u: [-1, 1],
      v: [0.4, 0.98],
      steps: [10, 6],
      skew: (u, z) => [u * (0.5 + (z - 0.4) * 0.26), z],
    }),
    COLORS.glass
  );
  glass.add(
    panel(body, {
      lift: 0.012,
      facing: "back",
      u: [-1, 1],
      v: [1.02, 1.35],
      steps: [10, 5],
      skew: (u, y) => [u * (0.59 - (y - 1.02) * 0.24), y],
    }),
    COLORS.glass
  );
  SIDES.forEach((side) => {
    const facing = side > 0 ? "left" : "right";
    const pane = (from: number, to: number, rakeFrom: number, rakeTo: number) =>
      glass.add(
        panel(body, {
          lift: 0.012,
          facing,
          u: [0, 1],
          v: [0.985, 1.345],
          steps: [8, 5],
          skew: (u, y) => {
            const up = y - 0.985;
            const start = from + rakeFrom * up;
            return [start + (to + rakeTo * up - start) * u, y];
          },
        }),
        COLORS.glass
      );
    pane(-0.36, 0.72, 0.05, -1.32);
    pane(-1.2, -0.44, 0.2, 0.05);
    pane(-1.47, -1.27, 0.42, 0.2);
    // Door gaps, handles and a rubbing strip.
    const gap = (from: [number, number], to: [number, number]) =>
      plastic.add(
        panel(body, {
          facing,
          u: [0, 1],
          v: [0, 1],
          steps: [1, 8],
          lift: 0.003,
          skew: (u, t) => [
            from[0] + (to[0] - from[0]) * t + (u - 0.5) * 0.013,
            from[1] + (to[1] - from[1]) * t,
          ],
        }),
        COLORS.gap
      );
    gap([0.74, 0.36], [0.78, 0.96]);
    gap([-0.4, 0.36], [-0.4, 0.97]);
    gap([-0.86, 0.6], [-1.22, 0.97]);
    [-0.24, -1.08].forEach((z) => {
      const at: Vec3 = [side * 0.862, 0.86, z];
      paint.add(lump(roundBox(at, [0.018, 0.018, 0.085], 0.014), at, [2, 6]), "#ffffff");
    });
    plastic.add(
      panel(body, { facing, u: [-0.8, 0.8], v: [0.25, 0.33], steps: [12, 2], lift: 0.01 }),
      COLORS.plastic
    );
    // Mirrors.
    const mirror: Vec3 = [side * 0.93, 1.02, 0.62];
    paint.add(lump(roundBox(mirror, [0.095, 0.065, 0.055], 0.045), mirror, [6, 12]), "#ffffff");
    plastic.add(
      pipe(
        [
          [side * 0.76, 0.96, 0.62],
          [side * 0.88, 0.99, 0.62],
        ],
        0.022
      ),
      COLORS.plastic
    );
    a.part("body", "glass").box([0.14, 0.09, 0.004], "#7f8b93", {
      at: [mirror[0], mirror[1], mirror[2] - 0.056],
    });

    AXLES.forEach((z, i) => {
      addWheel(a, {
        part: i ? "wheel" : "frontWheel",
        at: [side * 0.735, 0.315, z],
        radius: 0.315,
        width: 0.2,
        side,
        spokes: 7,
      });
      plastic.cylinder(0.368, 0.368, 0.3, 20, COLORS.gap, {
        at: [side * 0.6, 0.32, z],
        rotate: [0, 0, Math.PI / 2],
      });
    });

    // Lamps wrap round the corners.
    const lamp = (
      part: "head" | "tail" | "left" | "right",
      end: "front" | "back",
      u: [number, number],
      v: [number, number]
    ) =>
      a.part(part, "lamp").add(
        panel(body, {
          facing: end,
          u: [side * u[0], side * u[1]],
          v,
          steps: [6, 3],
          lift: 0.012,
        }),
        "#ffffff"
      );
    const turn = side > 0 ? "left" : "right";
    lamp("head", "front", [0.44, 0.7], [0.62, 0.74]);
    lamp(turn, "front", [0.71, 0.79], [0.62, 0.74]);
    lamp("tail", "back", [0.58, 0.73], [0.79, 0.96]);
    lamp(turn, "back", [0.58, 0.73], [0.71, 0.78]);
    plastic.add(
      panel(body, {
        facing: "front",
        u: [side * 0.52, side * 0.7],
        v: [0.36, 0.45],
        steps: [4, 2],
        lift: 0.004,
      }),
      COLORS.gap
    );
  });

  // Grille, lower intake, bumpers and tailgate line.
  const ends = (
    facing: "front" | "back",
    u: number,
    v: [number, number],
    color: string,
    lift = 0.01
  ) => plastic.add(panel(body, { facing, u: [-u, u], v, steps: [14, 3], lift }), color);
  ends("front", 0.4, [0.64, 0.71], COLORS.gap);
  ends("front", 0.48, [0.34, 0.46], COLORS.gap);
  ends("back", 0.7, [0.27, 0.43], COLORS.plastic);
  ends("back", 0.58, [0.985, 0.998], COLORS.gap);
  ends("back", 0.72, [0.5, 0.511], COLORS.gap);
  chrome.add(
    panel(body, { facing: "front", u: [-0.38, 0.38], v: [0.7, 0.715], steps: [12, 1], lift: 0.01 }),
    COLORS.steel
  );
  chrome.add(
    panel(body, { facing: "back", u: [-0.2, 0.2], v: [0.83, 0.85], steps: [6, 1], lift: 0.01 }),
    COLORS.steel
  );
  plastic.add(
    pipe(
      [
        [0.06, 1.05, -1.79],
        [-0.3, 1.16, -1.77],
      ],
      0.008,
      1,
      5
    ),
    COLORS.plastic
  );
  addPlate(a, [0, 0.65, -1.945], -1, "BPL 7 2084");
  addPlate(a, [0, 0.52, 1.945], 1, "BPL 7 2084");
  // A dark floor hides the hollow underside.
  plastic.box([1.4, 0.05, 3.3], COLORS.gap, { at: [0, 0.27, 0] });
  plastic.add(
    pipe(
      [
        [0, 1.5, -1.25],
        [0, 1.68, -1.42],
      ],
      0.006,
      1,
      5
    ),
    COLORS.plastic
  );
  return a.build();
};
