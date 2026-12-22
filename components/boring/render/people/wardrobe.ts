import * as THREE from "three";

import { ADULT_LOOKS } from "lib/boring/sim/pedestrians";

import { armWith, band, hair, hands, head, ribbon, shoes, SIDES, top, trousers, type Detail } from "./anatomy";
import { BodyBuilder, type Cut, rigid, skirt, smooth, torso, type Tint } from "./body-builder";
import type { Side } from "./skeleton";

const coarse = { detail: "coarse" } as const;

const collar = (b: BodyBuilder, tint: Tint, detail: Detail, lift = 0) =>
  b.tube(
    [
      [1.425, 0.082, 0.062, 0.08, 0, -0.014],
      [1.455, 0.07, 0.064, 0.074, 0, -0.012],
      [1.482 + lift, 0.064, 0.062, 0.068, 0, -0.012],
      [1.486 + lift, 0.058, 0.056, 0.062, 0, -0.012],
      [1.462, 0.056, 0.052, 0.06, 0, -0.012],
    ],
    {
      tint,
      weights: torso,
      around: detail === "fine" ? 18 : 8,
      along: detail === "fine" ? 6 : 3,
      relief: "cloth",
    }
  );

/** The bag has its own bone, so it can bounce behind the chest. */
const backpack = (b: BodyBuilder, tint: Tint, detail: Detail) => {
  const fine = detail === "fine";
  const weights = rigid("bag");
  const pack = { tint, weights, roughness: 0.75 };
  b.tube(
    [
      [0.925, 0.06, 0.03, 0.04, 0, -0.215],
      [0.935, 0.12, 0.062, 0.082, 0, -0.215],
      [0.99, 0.142, 0.075, 0.102, 0, -0.218],
      [1.14, 0.146, 0.078, 0.098, 0, -0.22],
      [1.29, 0.138, 0.074, 0.082, 0, -0.215],
      [1.375, 0.112, 0.06, 0.056, 0, -0.205],
      [1.41, 0.07, 0.034, 0.03, 0, -0.197],
      [1.418, 0.02, 0.01, 0.01, 0, -0.195],
    ],
    { ...pack, around: fine ? 18 : 8, along: fine ? 12 : 5, square: 1.9 }
  );
  b.tube(
    [
      [0.95, 0.05, 0.02, 0.02, 0, -0.315],
      [0.962, 0.098, 0.03, 0.036, 0, -0.315],
      [1.05, 0.108, 0.03, 0.046, 0, -0.312],
      [1.13, 0.1, 0.03, 0.034, 0, -0.306],
      [1.148, 0.05, 0.015, 0.015, 0, -0.302],
    ],
    { ...pack, around: fine ? 14 : 6, along: fine ? 6 : 3, square: 2, shade: () => 0.86 }
  );
  if (fine) {
    const trim = { tint: "#26262a" as const, weights };
    // Zips, a hanging loop, a light strip and a bottle in the side pocket.
    b.tube(
      [
        [1.236, 0.139, 0.078, 0.0915, 0, -0.2175],
        [1.24, 0.142, 0.081, 0.0945, 0, -0.2175],
        [1.246, 0.142, 0.081, 0.0935, 0, -0.2175],
        [1.25, 0.138, 0.077, 0.0895, 0, -0.2175],
      ],
      { ...trim, around: 18, along: 2, square: 1.9 }
    );
    b.tube(
      [
        [1.106, 0.104, 0.03, 0.04, 0, -0.309],
        [1.11, 0.106, 0.03, 0.0425, 0, -0.309],
        [1.115, 0.106, 0.03, 0.0415, 0, -0.309],
        [1.119, 0.102, 0.03, 0.038, 0, -0.309],
      ],
      { ...trim, around: 14, along: 2, square: 2 }
    );
    b.tube(
      [
        [1.005, 0.108, 0.03, 0.0445, 0, -0.314],
        [1.009, 0.11, 0.031, 0.048, 0, -0.314],
        [1.023, 0.111, 0.031, 0.049, 0, -0.314],
        [1.027, 0.109, 0.03, 0.0455, 0, -0.314],
      ],
      { tint: "#d9d6cc", weights, roughness: 0.35, around: 14, along: 3, square: 2 }
    );
    ribbon(
      b,
      [
        [-0.03, 1.405, -0.2],
        [-0.022, 1.445, -0.195],
        [0.022, 1.445, -0.195],
        [0.03, 1.405, -0.2],
      ],
      [0.006, 0.006],
      { ...trim, along: 5, around: 4 }
    );
    b.tube(
      [
        [0.96, 0.028, 0.028, 0.028, 0.158, -0.215],
        [1.12, 0.031, 0.031, 0.031, 0.162, -0.215],
        [1.15, 0.022, 0.022, 0.022, 0.162, -0.215],
        [1.155, 0.017, 0.017, 0.017, 0.162, -0.215],
        [1.185, 0.017, 0.017, 0.017, 0.162, -0.215],
        [1.188, 0.004, 0.004, 0.004, 0.162, -0.215],
      ],
      { tint: "#5f8f9b", weights, roughness: 0.3, around: 10, along: 10 }
    );
  }
  SIDES.forEach((side) =>
    ribbon(
      b,
      [
        [side * 0.075, 1.36, -0.15],
        [side * 0.088, 1.45, -0.105],
        [side * 0.1, 1.468, -0.02],
        [side * 0.108, 1.4, 0.088],
        [side * 0.118, 1.27, 0.124],
        [side * 0.142, 1.12, 0.09],
        [side * 0.172, 1.03, -0.02],
        [side * 0.13, 0.99, -0.16],
      ],
      [fine ? 0.026 : 0.024, 0.008],
      { tint, weights: torso, along: fine ? 15 : 7, around: fine ? 6 : 4, shade: 0.78 }
    )
  );
};

/** Things in the right hand. Their bones have no size until they are needed. */
const carried = (b: BodyBuilder) => {
  const phone = rigid("phone");
  b.tube(
    [
      [0.7, 0.004, 0.034, 0.034, -0.15, -0.005],
      [0.702, 0.005, 0.037, 0.037, -0.15, -0.005],
      [0.858, 0.005, 0.037, 0.037, -0.15, -0.005],
      [0.86, 0.004, 0.034, 0.034, -0.15, -0.005],
    ],
    { tint: "#17181d", weights: phone, around: 4, along: 3, roughness: 0.2 }
  );
  const keys = rigid("keys");
  b.ball([-0.162, 0.72, 0], [0.004, 0.03, 0.02], 5, 2, {
    tint: "#c79a3a",
    weights: keys,
    roughness: 0.35,
  });
  b.ball([-0.156, 0.675, 0.004], [0.003, 0.034, 0.007], 4, 2, {
    tint: "#b9bcb8",
    weights: keys,
    roughness: 0.3,
  });
};

const plain = (b: BodyBuilder, sleeves: "wrist" | "elbow", tint: Tint = "main") => {
  armWith(b, { ...coarse, tint, to: sleeves });
  hands(b, "coarse");
  shoes(b, "coarse");
};

const bun = (b: BodyBuilder) =>
  b.ball([0, 1.6, -0.125], [0.042, 0.04, 0.034], 8, 5, {
    tint: "hair",
    weights: rigid("head"),
    relief: "hair",
  });

const plait = (b: BodyBuilder, x: number, from: number, to: number) =>
  b.tube(
    [
      [to, 0.006, 0.006, 0.006, x * 1.15, -0.15],
      [to + 0.05, 0.017, 0.015, 0.015, x * 1.12, -0.152],
      [(from + to) / 2, 0.021, 0.018, 0.018, x * 1.05, -0.15],
      [from, 0.024, 0.02, 0.02, x, -0.108],
    ],
    {
      tint: "hair",
      weights: (_x, y) => {
        const up = smooth(1.36, 1.54, y);
        return [
          ["chest", 1 - up],
          ["head", up],
        ];
      },
      around: 6,
      along: 7,
      relief: "hair",
      bulge: (_a, _t, y) => 0.0035 * Math.sin(y * 150),
    }
  );

const kurta = (b: BodyBuilder) => {
  trousers(b, { ...coarse, slim: 0.012, under: true });
  top(b, { ...coarse, tint: "main", hem: 0.52, weights: skirt, flare: 0.035, loose: 0.013 });
  collar(b, "main", "coarse");
  ribbon(
    b,
    [
      [0, 1.42, 0.072],
      [0, 1.3, 0.131],
      [0, 1.16, 0.129],
    ],
    [0.013, 0.004],
    { tint: "second", weights: torso, along: 4, around: 4 }
  );
  plain(b, "wrist");
  head(b, "coarse");
  hair(b, coarse);
};

const shirt = (b: BodyBuilder) => {
  trousers(b, coarse);
  top(b, { ...coarse, tint: "main", hem: 0.82, weights: skirt, flare: 0.012, loose: 0.012 });
  collar(b, "main", "coarse");
  b.ball([0.075, 1.27, 0.122], [0.032, 0.035, 0.008], 6, 3, {
    tint: "main",
    weights: torso,
    shade: () => 0.8,
  });
  plain(b, "elbow");
  head(b, "coarse");
  hair(b, coarse);
};

const saree = (b: BodyBuilder) => {
  b.tube(
    [
      [0.045, 0.2, 0.185, 0.19],
      [0.07, 0.208, 0.19, 0.196],
      [0.3, 0.182, 0.158, 0.168],
      [0.6, 0.176, 0.138, 0.152],
      [0.86, 0.172, 0.122, 0.146],
      [1.0, 0.153, 0.112, 0.112],
      [1.06, 0.14, 0.104, 0.1],
    ],
    {
      tint: "main",
      weights: skirt,
      around: 16,
      along: 11,
      girth: 1,
      relief: "cloth",
      // Pleats gather in front.
      bulge: (angle, _t, y) =>
        0.009 * Math.sin(angle * 8) * smooth(0.95, 0.4, y) * smooth(-0.2, 0.8, Math.sin(angle)),
    }
  );
  b.tube(
    [
      [0.05, 0.207, 0.192, 0.197],
      [0.11, 0.21, 0.19, 0.197],
      [0.115, 0.2, 0.18, 0.187],
    ],
    { tint: "second", weights: skirt, around: 16, along: 2, girth: 1 }
  );
  top(b, { ...coarse, tint: "second", hem: 0.86, weights: torso, shape: 1, loose: 0.003 });
  // The pallu crosses the front to the left shoulder and hangs down the back.
  ribbon(
    b,
    [
      [-0.15, 1.02, 0.03],
      [-0.09, 1.09, 0.115],
      [0.02, 1.22, 0.147],
      [0.09, 1.36, 0.12],
      [0.115, 1.468, 0.01],
      [0.11, 1.4, -0.12],
      [0.1, 1.2, -0.145],
      [0.09, 0.95, -0.165],
      [0.09, 0.7, -0.185],
    ],
    [0.075, 0.01],
    { tint: "main", weights: skirt, along: 16, around: 6, shade: 1.06 }
  );
  plain(b, "elbow", "second");
  head(b, "coarse");
  hair(b, { ...coarse, part: true, nape: 1.51 });
  bun(b);
};

const salwar = (b: BodyBuilder) => {
  trousers(b, { ...coarse, under: true });
  top(b, {
    ...coarse,
    tint: "main",
    hem: 0.5,
    weights: skirt,
    flare: 0.05,
    shape: 1,
    loose: 0.008,
  });
  // The dupatta: a loose loop in front, both ends down the back.
  SIDES.forEach((side) =>
    ribbon(
      b,
      [
        [0, 1.33, 0.143],
        [side * 0.06, 1.39, 0.112],
        [side * 0.095, 1.468, 0.01],
        [side * 0.1, 1.4, -0.122],
        [side * 0.095, 1.15, -0.13],
        [side * 0.1, 0.82, -0.18],
      ],
      [0.045, 0.012],
      { tint: "second", weights: skirt, along: 10, around: 5 }
    )
  );
  plain(b, "wrist");
  head(b, "coarse");
  hair(b, { ...coarse, part: true, nape: 1.51 });
  plait(b, 0, 1.58, 1.12);
};

const office = (b: BodyBuilder) => {
  trousers(b, { ...coarse, slim: 0.004 });
  top(b, {
    ...coarse,
    tint: "main",
    hem: 0.8,
    weights: skirt,
    flare: 0.008,
    shape: 1,
    loose: 0.01,
  });
  collar(b, "main", "coarse");
  ribbon(
    b,
    [
      [0, 1.44, 0.056],
      [0, 1.34, 0.131],
      [0, 1.22, 0.151],
    ],
    [0.03, 0.004],
    { tint: "#ece6da", weights: torso, along: 4, around: 4 }
  );
  // A shoulder bag, held by its strap.
  ribbon(
    b,
    [
      [0.2, 0.94, 0.05],
      [0.17, 1.2, 0.1],
      [0.125, 1.472, 0],
      [0.17, 1.2, -0.12],
      [0.2, 0.94, -0.09],
    ],
    [0.012, 0.006],
    { tint: "second", weights: torso, along: 10, around: 4 }
  );
  b.tube(
    [
      [0.71, 0.03, 0.12, 0.12, 0.225, -0.02],
      [0.73, 0.045, 0.14, 0.14, 0.225, -0.02],
      [0.92, 0.035, 0.125, 0.125, 0.22, -0.02],
      [0.95, 0.01, 0.11, 0.11, 0.217, -0.02],
    ],
    { tint: "second", weights: rigid("hips"), around: 8, along: 4, square: 2.4, roughness: 0.5 }
  );
  plain(b, "wrist");
  head(b, "coarse");
  hair(b, { ...coarse, part: true, nape: 1.5, thickness: 0.02 });
  // Loose hair to the shoulders.
  b.tube(
    [
      [1.36, 0.05, 0.012, 0.03, 0, -0.105],
      [1.4, 0.088, 0.02, 0.036, 0, -0.1],
      [1.5, 0.092, 0.045, 0.05, 0, -0.07],
      [1.6, 0.09, 0.06, 0.07, 0, -0.045],
      [1.66, 0.07, 0.05, 0.06, 0, -0.04],
    ],
    {
      tint: "hair",
      weights: (_x, y) => [
        ["chest", 1 - smooth(1.38, 1.52, y)],
        ["head", smooth(1.38, 1.52, y)],
      ],
      around: 10,
      along: 6,
      relief: "hair",
    }
  );
};

const student = (b: BodyBuilder) => {
  trousers(b, coarse);
  top(b, { ...coarse, tint: "main", hem: 0.84, weights: skirt, flare: 0.01, loose: 0.012 });
  collar(b, "main", "coarse");
  ribbon(
    b,
    [
      [0, 1.44, 0.062],
      [0, 1.32, 0.133],
      [0, 1.1, 0.127],
    ],
    [0.018, 0.005],
    { tint: "second", weights: torso, along: 4, around: 4 }
  );
  backpack(b, "second", "coarse");
  plain(b, "elbow");
  head(b, "coarse");
  hair(b, { ...coarse, part: true, nape: 1.52 });
  SIDES.forEach((side) => plait(b, side * 0.07, 1.57, 1.3));
};

const cap = (b: BodyBuilder) => {
  trousers(b, coarse);
  top(b, { ...coarse, tint: "main", hem: 0.85, weights: skirt, flare: 0.006, loose: 0.012 });
  band(b, {
    y: 1.12,
    height: 0.09,
    wide: 0.171,
    deep: [0.13, 0.118],
    tint: "second",
    weights: torso,
    detail: "coarse",
    shade: 1,
  });
  plain(b, "elbow");
  head(b, "coarse");
  hair(b, coarse);
  const inHead = rigid("head");
  b.tube(
    [
      [1.65, 0.099, 0.113, 0.125],
      [1.69, 0.098, 0.108, 0.122],
      [1.735, 0.076, 0.082, 0.094],
      [1.76, 0.034, 0.038, 0.042],
      [1.765, 0, 0, 0],
    ],
    { tint: "second", weights: inHead, around: 14, along: 6, relief: "cloth" }
  );
  b.ball([0, 1.664, 0.125], [0.068, 0.007, 0.068], 10, 3, { tint: "second", weights: inHead });
};

const turban = (b: BodyBuilder) => {
  trousers(b, coarse);
  top(b, { ...coarse, tint: "main", hem: 0.82, weights: skirt, flare: 0.012, loose: 0.014 });
  collar(b, "main", "coarse");
  plain(b, "wrist");
  head(b, "coarse", true);
  b.tube(
    [
      [1.632, 0.084, 0.098, 0.11],
      [1.66, 0.105, 0.116, 0.126],
      [1.71, 0.112, 0.118, 0.13],
      [1.76, 0.088, 0.088, 0.104],
      [1.785, 0.04, 0.04, 0.05],
      [1.79, 0, 0, 0],
    ],
    {
      tint: "second",
      weights: rigid("head"),
      around: 16,
      along: 10,
      relief: "cloth",
      bulge: (angle, _t, y) => 0.005 * Math.sin(y * 170 + Math.abs(Math.cos(angle)) * 5),
      place: (p) => {
        p.y += Math.max(0, p.z) * 0.22;
      },
    }
  );
};

const elder = (b: BodyBuilder) => {
  trousers(b, { ...coarse, slim: 0.012, under: true });
  top(b, { ...coarse, tint: "main", hem: 0.48, weights: skirt, flare: 0.04, loose: 0.012 });
  // A shawl round the shoulders, open in front.
  SIDES.forEach((side) =>
    ribbon(
      b,
      [
        [side * 0.075, 0.95, 0.142],
        [side * 0.08, 1.2, 0.15],
        [side * 0.09, 1.38, 0.12],
        [side * 0.1, 1.478, 0],
        [side * 0.09, 1.38, -0.135],
        [side * 0.085, 1.1, -0.135],
      ],
      [0.082, 0.012],
      { tint: "second", weights: skirt, along: 10, around: 5 }
    )
  );
  plain(b, "wrist");
  head(b, "coarse");
  hair(b, { ...coarse, thickness: 0.012 });
};

const helmet = (b: BodyBuilder) => {
  trousers(b, coarse);
  top(b, { ...coarse, tint: "main", hem: 0.84, weights: skirt, flare: 0.012, loose: 0.013 });
  collar(b, "main", "coarse");
  plain(b, "wrist");
  head(b, "coarse");
  const inHead = rigid("head");
  b.tube(
    [
      [1.5, 0.092, 0.05, 0.11, 0, -0.01],
      [1.56, 0.11, 0.075, 0.13, 0, -0.006],
      [1.62, 0.118, 0.105, 0.138, 0, -0.004],
      [1.7, 0.108, 0.112, 0.128, 0, -0.004],
      [1.75, 0.07, 0.075, 0.085, 0, -0.006],
      [1.768, 0, 0, 0, 0, -0.006],
    ],
    { tint: "second", weights: inHead, around: 16, along: 9, roughness: 0.25 }
  );
  b.tube(
    [
      [1.565, 0.1, 0.1, 0.02],
      [1.6, 0.108, 0.122, 0.02],
      [1.645, 0.108, 0.126, 0.02],
      [1.665, 0.1, 0.118, 0.02],
    ],
    { tint: "#1c2228", weights: inHead, around: 14, along: 4, roughness: 0.12 }
  );
};

/** Aryan: a teal jacket over a grey hood, and the only mustard backpack in town. */
const aryan = (b: BodyBuilder) => {
  const fine = { detail: "fine" } as const;
  trousers(b, fine);
  shoes(b, "fine", "#e9e4d8");
  top(b, { ...fine, tint: "main", hem: 0.86, weights: torso, loose: 0.014 });
  band(b, {
    y: 0.845,
    height: 0.05,
    wide: 0.182,
    deep: [0.125, 0.145],
    tint: "main",
    weights: torso,
    detail: "fine",
    shade: 0.72,
  });
  collar(b, "second", "fine", 0.006);
  // The hood, folded down over the top of the bag.
  b.tube(
    [
      [1.402, 0.05, 0.03, 0.03, 0, -0.115],
      [1.415, 0.092, 0.06, 0.062, 0, -0.108],
      [1.45, 0.108, 0.092, 0.075, 0, -0.092],
      [1.485, 0.094, 0.084, 0.066, 0, -0.082],
      [1.495, 0.076, 0.066, 0.05, 0, -0.08],
      [1.472, 0.06, 0.05, 0.036, 0, -0.08],
    ],
    {
      tint: "second",
      weights: torso,
      around: 16,
      along: 8,
      relief: "cloth",
      shade: (_x, y) => 0.8 + 0.2 * smooth(1.41, 1.47, y),
    }
  );
  // The open zip shows the lighter shirt.
  ribbon(
    b,
    [
      [0, 1.45, 0.056],
      [0, 1.36, 0.118],
      [0, 1.2, 0.131],
      [0, 1.02, 0.122],
      [0, 0.88, 0.124],
    ],
    [0.026, 0.005],
    { tint: "second", weights: torso, along: 9, around: 4 }
  );
  const strings = (side: Side) =>
    ribbon(
      b,
      [
        [side * 0.024, 1.44, 0.066],
        [side * 0.027, 1.37, 0.123],
        [side * 0.026, 1.27, 0.139],
      ],
      [0.003, 0.003],
      { tint: "#efe8da", weights: torso, along: 4, around: 3 }
    );
  SIDES.forEach(strings);
  armWith(b, { ...fine, tint: "main", to: "wrist", loose: 0.009, cuff: "main" });
  hands(b, "fine");
  backpack(b, "#c98a2b", "fine");
  head(b, "fine");
  hair(b, { ...fine, thickness: 0.02, quiff: 0.012 });
};

export const OUTFITS = {
  kurta,
  shirt,
  saree,
  salwar,
  office,
  student,
  cap,
  turban,
  elder,
  helmet,
  aryan,
};
export type OutfitId = keyof typeof OUTFITS;

export const outfitGeometry = (id: OutfitId, cut?: Cut) => {
  const b = new BodyBuilder(cut);
  OUTFITS[id](b);
  carried(b);
  return b.build();
};

type Style = {
  id: OutfitId;
  weight: number;
  /** Pairs of main and second colours, chosen to sit well together. */
  colors: [string, string][];
  legs: string[];
  /** Skirts and long hems shorten the step. */
  step: number;
  /** Slight to stout, as extra radius in metres. */
  build: [number, number];
  height: [number, number];
};

const DARK_LEGS = ["#3a4256", "#4b4140", "#5b5f66", "#2f3a3f"];

const STYLES: Style[] = [
  {
    id: "shirt",
    weight: 20,
    colors: [
      ["#7fa8c9", "#f5ecd7"],
      ["#f0e6d0", "#7fa8c9"],
      ["#b7605a", "#f0e6d0"],
      ["#7d9b76", "#f0e6d0"],
      ["#d9a5a0", "#8a4a50"],
    ],
    legs: [...DARK_LEGS, "#8b7558"],
    step: 1,
    build: [-0.006, 0.02],
    height: [0.97, 1.06],
  },
  {
    id: "salwar",
    weight: 17,
    colors: [
      ["#3f8f8a", "#f2c9a0"],
      ["#c65d7b", "#f5e3c8"],
      ["#8a6bb0", "#f0c8d4"],
      ["#e08e55", "#5d9a8f"],
      ["#5d86c0", "#f0dca0"],
    ],
    legs: ["#f0e4cf", "#e8c9b0", "#5a4a63"],
    step: 0.85,
    build: [-0.008, 0.016],
    height: [0.92, 1],
  },
  {
    id: "kurta",
    weight: 13,
    colors: [
      ["#f3ead6", "#c9a45c"],
      ["#6d8fb5", "#f0e6d0"],
      ["#a8483f", "#e8c98a"],
      ["#8fae8b", "#f0e6d0"],
    ],
    legs: ["#efe6d3", "#e4d8c0", "#4b4b57"],
    step: 0.92,
    build: [-0.004, 0.024],
    height: [0.97, 1.05],
  },
  {
    id: "saree",
    weight: 13,
    colors: [
      ["#b83a52", "#e6b95a"],
      ["#2f7f77", "#e8a05c"],
      ["#7a4a94", "#e9b0b8"],
      ["#e0a03c", "#9a3b4a"],
      ["#4a74ad", "#ead9b0"],
    ],
    legs: ["#5a3a34"],
    step: 0.72,
    build: [-0.004, 0.024],
    height: [0.91, 0.99],
  },
  {
    id: "office",
    weight: 11,
    colors: [
      ["#46506b", "#8b5a3c"],
      ["#6b5a58", "#3b3b44"],
      ["#8a9aa0", "#7a4a3a"],
      ["#7c4a5c", "#4b4140"],
    ],
    legs: ["#333a4c", "#4a4244", "#2f3338"],
    step: 0.95,
    build: [-0.008, 0.01],
    height: [0.94, 1.03],
  },
  {
    id: "cap",
    weight: 8,
    colors: [
      ["#d8604f", "#f3ead6"],
      ["#5b9a8b", "#2f3a4a"],
      ["#f0e6d0", "#d8604f"],
      ["#5a6fa8", "#e8dcc0"],
    ],
    legs: ["#5f7ba0", "#3d4a63", "#8b7d64"],
    step: 1,
    build: [-0.008, 0.012],
    height: [0.96, 1.04],
  },
  {
    id: "turban",
    weight: 4,
    colors: [
      ["#dfe6ea", "#2f5f8f"],
      ["#8fb0a0", "#a83a48"],
      ["#e9d7b5", "#3f4f45"],
    ],
    legs: DARK_LEGS,
    step: 1,
    build: [0, 0.024],
    height: [1, 1.06],
  },
  {
    id: "elder",
    weight: 7,
    colors: [
      ["#efe7d6", "#8a4a45"],
      ["#d9d3c4", "#4f7468"],
      ["#e8dcc4", "#6a5a86"],
    ],
    legs: ["#efe6d3", "#e0d6c2"],
    step: 0.75,
    build: [-0.006, 0.016],
    height: [0.9, 0.96],
  },
];

const SCHOOL: Style = {
  id: "student",
  weight: 1,
  colors: [
    ["#f4efe2", "#3d6aa5"],
    ["#f4efe2", "#b5483f"],
    ["#a9c6dd", "#2f5a4a"],
  ],
  legs: ["#3b4a70", "#6b6f78"],
  step: 1,
  build: [-0.014, -0.004],
  height: [0.8, 0.9],
};

const SKIN = ["#9a6847", "#b37c56", "#c68f68", "#d6a279", "#e4b68f", "#83553a"];
const HAIR = ["#1f1a1c", "#2b2020", "#3a2922", "#241d26"];
const GREY = ["#b5b1ac", "#cfccc6", "#8d8987"];
const SHOES = ["#3a2d2a", "#6b4632", "#e6dcc8", "#4a4a52"];

/** Everything about a person that does not move. Colours are in the order of `TINTS`. */
export type Look = {
  outfit: OutfitId;
  colors: THREE.Color[];
  step: number;
  build: number;
  height: number;
};

const colorCache = new Map<string, THREE.Color>();
export const color = (hex: string) => {
  const cached = colorCache.get(hex) ?? new THREE.Color(hex);
  colorCache.set(hex, cached);
  return cached;
};

/** Everyone the crowd can be made of. */
export const WALKING_OUTFITS = [...STYLES, SCHOOL].map(({ id }) => id);

/** The style colours as dyed cotton in low sun, not as paint. */
const cotton = (hex: string) => {
  const key = `cotton ${hex}`;
  const cached = colorCache.get(key);
  if (cached) return cached;
  const { h, s, l } = new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 });
  const dyed = new THREE.Color().setHSL(h, s * 0.8, l * 0.9);
  colorCache.set(key, dyed);
  return dyed;
};

const WEIGHT = STYLES.reduce((sum, { weight }) => sum + weight, 0);

/** Repeatable picks from the single 0 to 1 number of the simulation. */
const dice = (value: number) => {
  const spread = (salt: number) => {
    const wave = Math.sin((value + salt) * 12989.8) * 43758.5453;
    return wave - Math.floor(wave);
  };
  const pick = <T>(list: T[], salt: number) => list[Math.floor(spread(salt) * list.length)];
  const between = ([low, high]: [number, number], salt: number) =>
    low + (high - low) * spread(salt);
  return { spread, pick, between };
};

/** Unpacks a pedestrian's number into clothes, colouring, build and height. */
export const lookOf = (value: number): Look => {
  let left = (value / ADULT_LOOKS) * WEIGHT;
  const style = STYLES.find(({ weight }) => (left -= weight) < 0) ?? SCHOOL;
  const { spread, pick, between } = dice(value);
  const [main, second] = pick(style.colors, 1);
  const grey = style.id === "elder" || (style.id !== "student" && spread(3) < 0.08);
  return {
    outfit: style.id,
    colors: [
      cotton(main),
      cotton(second),
      color(pick(SKIN, 2)),
      color(pick(grey ? GREY : HAIR, 4)),
      cotton(pick(style.legs, 5)),
      color(pick(SHOES, 6)),
    ],
    step: style.step,
    build: between(style.build, 8),
    height: between(style.height, 7),
  };
};

const RIDER_SHIRTS = ["#d8cdb8", "#a8693a", "#54788c", "#8f423c", "#6a7f55", "#5f4d74"];
const HELMETS = ["#e6e2d8", "#22252b", "#a5332c", "#2f4d74"];

/** Whoever sits in a vehicle of the traffic. */
export const riderLook = (value: number, outfit: "shirt" | "helmet", shirtHex?: string): Look => {
  const { pick, between } = dice(value);
  return {
    outfit,
    colors: [
      shirtHex ?? pick(RIDER_SHIRTS, 1),
      pick(HELMETS, 3),
      pick(SKIN, 2),
      pick(HAIR, 4),
      pick(DARK_LEGS, 5),
      pick(SHOES, 6),
    ].map(color),
    step: 1,
    build: between([-0.006, 0.018], 8),
    height: between([0.96, 1.02], 7),
  };
};

/** The outlines that people are told apart by from far away and in shadows. */
export type Outline = "shirt" | "kurta" | "office";
const LONG: OutfitId[] = ["kurta", "saree", "salwar", "elder"];
export const outlineOf = (id: OutfitId): Outline => {
  if (id === "office") return id;
  return LONG.includes(id) ? "kurta" : "shirt";
};

const HATS: OutfitId[] = ["cap", "turban", "helmet"];
/** The colours of an outfit when it is drawn as a mere outline. */
export const outlineColors = ({ outfit, colors }: Look) => {
  const [main, second, skin, own, legs, feet] = colors;
  return [
    main,
    second,
    skin,
    HATS.includes(outfit) ? second : own,
    outfit === "saree" ? main : legs,
    feet,
  ];
};

export const ARYAN: Look = {
  outfit: "aryan",
  colors: ["#2c5a63", "#8d8f8e", "#b07c55", "#17120f", "#36415a", "#d9d4c8"].map(color),
  step: 1,
  build: 0,
  height: 1,
};
