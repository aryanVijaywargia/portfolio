import type { Vec3 } from "lib/boring/contract";

import { addPlate, addText, addWheel, Assembly, COLORS } from "./assembly";
import { hull, lump, panel, pipe, roundBox, sketching, wheelArches } from "./shapes";

const RED = "#a63a30";
const CREAM = "#e6dcc6";
const SIDES = [1, -1] as const;
const AXLES = [2.75, -2.6];

/** A city bus: brick red skirt, cream window line and roof. */
export const buildBus = () => {
  const a = new Assembly();
  const paint = a.part("body", "paint").setSurface(0.34, 0.35);
  const glass = a.part("body", "glass");
  const plastic = a.part("body", "plastic");
  const chrome = a.part("body", "chrome");
  const body = wheelArches(
    roundBox([0, 1.68, 0], [1.22, 1.32, 4.66], 0.2, (p) => {
      p.x /= 1 - 0.05 * Math.max(0, p.y / 1.32);
      if (p.z > 0) p.z += 0.12 * Math.max(0, p.y - 0.1) ** 2 + 0.05 * p.x * p.x;
    }),
    AXLES.map((z) => ({ y: 0.48, z, radius: 0.58 }))
  );
  paint.add(hull(body, { axis: [0, 1.7, 0], steps: [32, 26] }), RED);
  const proud = sketching() ? 0.016 : 0.004;
  const cream = (x: number, y: number, z: number) => body(x, y, z) - proud;
  // Everything above the skirt, with one thin red line round it.
  paint.add(
    hull(cream, {
      axis: [0, 1.7, 0],
      steps: [10, 22],
      arc: [-0.057, 0.557],
      length: [-4.5, sketching() ? 3.7 : 4.5],
    }),
    CREAM
  );
  (["front", "back"] as const).forEach((facing) =>
    paint.add(panel(body, { facing, u: [-1.02, 1.02], v: [1.27, 2.84], steps: [10, 7] }), CREAM)
  );
  SIDES.forEach((side) => {
    const facing = side > 0 ? "left" : "right";
    const strip = (
      u: [number, number],
      v: [number, number],
      color: string,
      steps: [number, number]
    ) => paint.add(panel(body, { facing, u, v, steps, lift: 0.008 }), color);
    strip([-4.42, 4.42], [1.34, 1.375], RED, [8, 1]);

    // A long ribbon of glass with thin posts.
    const panes = side > 0 ? 6 : 7;
    for (let i = 0; i < panes; i += 1) {
      const from = -4.25 + i * 1.13;
      glass.add(
        panel(body, { facing, u: [from, from + 1.05], v: [1.5, 2.36], steps: [2, 3], lift: 0.012 }),
        COLORS.glass
      );
      plastic.add(
        panel(body, {
          facing,
          u: [from, from + 1.05],
          v: [2.07, 2.09],
          steps: [2, 1],
          lift: 0.018,
        }),
        COLORS.plastic
      );
    }
    plastic.add(
      panel(body, { facing, u: [-1.9, 2.1], v: [0.36, 0.44], steps: [4, 1], lift: 0.012 }),
      COLORS.plastic
    );
    addText(
      a.part("body", "plastic"),
      "नगर बस",
      0.05,
      RED,
      [side * 1.187, 2.62, side * 1.1],
      (side * Math.PI) / 2
    );
    addText(
      a.part("body", "plastic"),
      "CITY BUS",
      0.042,
      RED,
      [side * 1.187, 2.62, side * -1.2],
      (side * Math.PI) / 2
    );

    // Mirrors on long arms.
    plastic.add(
      pipe(
        [
          [side * 1.05, 2.45, 4.55],
          [side * 1.3, 2.45, 4.86],
          [side * 1.36, 2.25, 4.88],
        ],
        0.02,
        6,
        6
      ),
      COLORS.plastic
    );
    const mirror: Vec3 = [side * 1.36, 2.08, 4.88];
    plastic.add(lump(roundBox(mirror, [0.09, 0.19, 0.045], 0.04), mirror, [5, 12]), COLORS.plastic);
    a.part("body", "glass").box([0.14, 0.32, 0.004], "#7f8b93", {
      at: [mirror[0], mirror[1], mirror[2] - 0.046],
    });

    AXLES.forEach((z, i) => {
      addWheel(a, {
        part: i ? "wheel" : "frontWheel",
        at: [side * 1.03, 0.47, z],
        radius: 0.47,
        width: 0.28,
        side,
        spokes: 8,
        rim: "#8d9093",
      });
      plastic.cylinder(0.57, 0.57, 0.5, 20, COLORS.gap, {
        at: [side * 0.82, 0.48, z],
        rotate: [0, 0, Math.PI / 2],
      });
    });

    const turn = side > 0 ? "left" : "right";
    const lamp = (
      part: "head" | "tail" | "left" | "right",
      facingEnd: "front" | "back",
      u: [number, number],
      v: [number, number]
    ) =>
      a.part(part, "lamp").add(
        panel(body, {
          facing: facingEnd,
          u: [side * u[0], side * u[1]],
          v,
          steps: [4, 3],
          lift: 0.012,
        }),
        "#ffffff"
      );
    lamp("head", "front", [0.68, 0.96], [0.72, 0.9]);
    lamp(turn, "front", [0.98, 1.08], [0.72, 0.9]);
    lamp("tail", "back", [0.9, 1.06], [0.8, 1.08]);
    lamp(turn, "back", [0.9, 1.06], [1.1, 1.22]);
    lamp("tail", "back", [0.72, 0.98], [2.68, 2.74]);
  });

  // Folding doors on the kerb side.
  [3.86, -1.02].forEach((z) => {
    const door = { facing: "left" as const, lift: 0.014 };
    plastic.add(
      panel(body, { ...door, u: [z - 0.5, z + 0.5], v: [0.42, 2.42], steps: [3, 8] }),
      COLORS.plastic
    );
    [-0.24, 0.24].forEach((shift) =>
      glass.add(
        panel(body, {
          ...door,
          u: [z + shift - 0.2, z + shift + 0.2],
          v: [0.62, 2.34],
          steps: [2, 7],
          lift: 0.02,
        }),
        "#1a2228"
      )
    );
  });

  // Front: deep windscreen, route board, grille and bumper.
  glass.add(
    panel(body, { facing: "front", u: [-1.04, 1.04], v: [1.32, 2.4], steps: [12, 8], lift: 0.012 }),
    COLORS.glass
  );
  plastic.add(
    panel(body, { facing: "front", u: [-0.95, 0.95], v: [2.45, 2.74], steps: [10, 3], lift: 0.01 }),
    "#121316"
  );
  addText(a.part("head", "plastic"), "नगर बस", 0.022, "#ffffff", [-0.46, 2.6, 4.62], 0);
  addText(a.part("head", "plastic"), "CITY BUS", 0.02, "#ffffff", [0.42, 2.6, 4.62], 0);
  const skirt = (facing: "front" | "back", v: [number, number], color: string, lift: number) =>
    plastic.add(panel(body, { facing, u: [-1.12, 1.12], v, steps: [14, 3], lift }), color);
  skirt("front", [0.4, 0.62], COLORS.plastic, 0.03);
  [0.98, 1.04, 1.1].forEach((y) =>
    chrome.add(
      panel(body, {
        facing: "front",
        u: [-0.45, 0.45],
        v: [y, y + 0.022],
        steps: [4, 1],
        lift: 0.012,
      }),
      COLORS.steel
    )
  );
  [0.12, 0.9].forEach((x) =>
    plastic.add(
      pipe(
        [
          [x, 1.34, 4.73],
          [x - 0.62, 1.62, 4.72],
        ],
        0.012,
        1,
        5
      ),
      COLORS.plastic
    )
  );
  // Back: small window, engine cover, bumper.
  glass.add(
    panel(body, { facing: "back", u: [-0.82, 0.82], v: [1.62, 2.34], steps: [8, 5], lift: 0.012 }),
    COLORS.glass
  );
  [0.86, 0.94, 1.02, 1.1, 1.18].forEach((y) =>
    plastic.add(
      panel(body, {
        facing: "back",
        u: [-0.6, 0.6],
        v: [y, y + 0.035],
        steps: [4, 1],
        lift: 0.012,
      }),
      COLORS.gap
    )
  );
  skirt("back", [0.4, 0.62], COLORS.plastic, 0.03);
  addText(a.part("body", "plastic"), "नगर बस", 0.032, RED, [0, 2.5, -4.655], Math.PI);
  addPlate(a, [0, 0.72, -4.68], -1, "BPL 1 4902", 0.5);
  addPlate(a, [0, 0.52, 4.74], 1, "BPL 1 4902", 0.5);
  // Roof hatches.
  [-2.6, 1.8].forEach((z) => {
    const at: Vec3 = [0, 3.0, z];
    paint.add(lump(roundBox(at, [0.42, 0.07, 0.5], 0.05), at, [6, 12]), "#d3cab6");
  });
  plastic.box([2, 0.06, 8.6], COLORS.gap, { at: [0, 0.4, 0] });
  return a.build();
};
