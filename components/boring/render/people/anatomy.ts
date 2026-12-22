import type * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { arm, leg, rigid, shoe, smooth, throat, torso, type BodyBuilder, type Ring, type Tint, type Weights } from "./body-builder";
import { limb, REST, type Side } from "./skeleton";

/** The player is modelled finely; everyone else is seen from further away. */
export type Detail = "fine" | "coarse";
const pick = (detail: Detail, fine: number, coarse: number) => (detail === "fine" ? fine : coarse);
export const SIDES: Side[] = [1, -1];

/** Angle around a tube as a direction: front is +1, back is -1. */
const front = (angle: number) => Math.sin(angle);

// Head

const HEAD: Ring[] = [
  [1.476, 0.024, 0.03, 0.05, 0, 0],
  [1.492, 0.041, 0.074, 0.056, 0, 0],
  [1.515, 0.054, 0.088, 0.068, 0, 0.002],
  [1.545, 0.065, 0.091, 0.085, 0, 0.002],
  [1.575, 0.072, 0.09, 0.095, 0, 0.002],
  [1.605, 0.0755, 0.09, 0.101, 0, 0],
  [1.635, 0.077, 0.093, 0.104, 0, 0],
  [1.665, 0.0745, 0.09, 0.1, 0, 0],
  [1.692, 0.065, 0.078, 0.087, 0, -0.001],
  [1.713, 0.046, 0.054, 0.062, 0, -0.003],
  [1.724, 0.022, 0.026, 0.03, 0, -0.004],
  [1.727, 0, 0, 0, 0, -0.004],
];

const bump = (value: number, centre: number, width: number) =>
  Math.exp(-(((value - centre) / width) ** 2));
const EYE_Y = 1.602;

/** Pushes the front of the skull into brow, eye sockets, nose, lips and chin. */
const features = (angle: number, _t: number, y: number) => {
  if (front(angle) <= 0) return 0;
  const x = Math.cos(angle) * 0.08;
  const nose =
    0.026 * bump(x, 0, 0.0105) * smooth(1.62, 1.566, y) * smooth(1.55, 1.56, y) +
    0.007 * bump(x, 0, 0.019) * bump(y, 1.561, 0.009);
  const sockets = -0.009 * (bump(x, 0.031, 0.015) + bump(x, -0.031, 0.015)) * bump(y, EYE_Y, 0.014);
  const brow = 0.004 * bump(Math.abs(x), 0.03, 0.03) * bump(y, 1.622, 0.01);
  const lips = 0.005 * bump(x, 0, 0.022) * (bump(y, 1.535, 0.006) + bump(y, 1.523, 0.006));
  const chin = 0.006 * bump(x, 0, 0.026) * bump(y, 1.497, 0.014);
  return nose + sockets + brow + lips + chin;
};

export const head = (b: BodyBuilder, detail: Detail, beard = false) => {
  const inHead = rigid("head");
  b.tube(
    [
      [1.4, 0.075, 0.06, 0.075, 0, -0.02],
      [1.44, 0.057, 0.055, 0.062, 0, -0.014],
      [1.49, 0.054, 0.052, 0.06, 0, -0.008],
      [1.535, 0.053, 0.05, 0.062, 0, -0.008],
    ],
    {
      tint: "skin",
      weights: throat,
      around: pick(detail, 14, 7),
      along: pick(detail, 3, 2),
      roughness: 0.6,
      shade: (_x, y, z) => 1 - 0.35 * smooth(1.46, 1.52, y) * smooth(-0.02, 0.04, z),
    }
  );
  b.tube(HEAD, {
    tint: "skin",
    weights: inHead,
    around: pick(detail, 24, 12),
    along: pick(detail, 20, 8),
    bulge: features,
    roughness: 0.58,
    shade: (x, y, z) => {
      if (z < 0.05) return 1;
      const lips = bump(y, 1.529, 0.009) * bump(x, 0, 0.02);
      const lids = (bump(x, 0.031, 0.016) + bump(x, -0.031, 0.016)) * bump(y, EYE_Y, 0.012);
      return 1 - 0.3 * lips - 0.22 * lids;
    },
  });
  SIDES.forEach((side) => {
    b.ball(
      [side * 0.078, 1.585, -0.008],
      [0.009, 0.031, 0.019],
      pick(detail, 8, 4),
      pick(detail, 5, 2),
      {
        tint: "skin",
        weights: inHead,
        roughness: 0.6,
        shade: (_x, y) => 0.8 + 0.2 * smooth(1.56, 1.6, y),
      }
    );
    if (detail === "fine") {
      b.ball([side * 0.031, EYE_Y, 0.0775], [0.0125, 0.0058, 0.0065], 8, 4, {
        tint: "#e9e2d8",
        weights: inHead,
        roughness: 0.25,
      });
    }
    b.ball(
      [side * 0.031, EYE_Y, pick(detail, 0.082, 0.0865)],
      [pick(detail, 0.0068, 0.009), 0.0062, 0.005],
      pick(detail, 6, 4),
      pick(detail, 3, 2),
      {
        tint: "#21150f",
        weights: inHead,
        roughness: 0.2,
      }
    );
    b.tube(
      [
        [-0.021, 0.001, 0.001, 0.001],
        [-0.008, 0.0045, 0.003, 0.003],
        [0.01, 0.0045, 0.003, 0.003],
        [0.02, 0.002, 0.001, 0.001],
      ],
      {
        tint: "hair",
        weights: inHead,
        around: 4,
        along: pick(detail, 4, 1),
        place: (p) => {
          const spread = p.y;
          p.set(
            side * (0.032 + spread),
            1.6215 + p.x - Math.abs(spread) * 0.12,
            pick(detail, 0.0875, 0.0905) + p.z
          );
          p.z -= Math.max(0, spread) * 0.55;
        },
      }
    );
  });
  if (detail === "fine") {
    b.tube(
      [
        [-0.021, 0.001, 0.001, 0.001],
        [-0.01, 0.0055, 0.004, 0.004],
        [0, 0.0062, 0.005, 0.005],
        [0.01, 0.0055, 0.004, 0.004],
        [0.021, 0.001, 0.001, 0.001],
      ],
      {
        tint: "#7d4637",
        weights: inHead,
        around: 6,
        along: 6,
        roughness: 0.45,
        place: (p) => {
          const { x, y, z } = p;
          p.set(y, 1.528 + x, 0.0945 + z - y * y * 14);
        },
      }
    );
  }
  if (beard) {
    b.tube(HEAD.slice(0, 5), {
      tint: "hair",
      weights: inHead,
      around: 14,
      along: 6,
      relief: "hair",
      bulge: (angle, t, y) =>
        features(angle, t, y) + 0.016 * smooth(-0.35, 0.3, front(angle)) - 0.004,
    });
  }
};

type HairOptions = {
  detail: Detail;
  /** Lowest point at the back and at the sides. */
  nape?: number;
  thickness?: number;
  /** Extra height at the front. */
  quiff?: number;
  part?: boolean;
};

/** A shell over the skull that dips under the skin along the hairline. */
export const hair = (b: BodyBuilder, options: HairOptions) => {
  const { detail, nape = 1.525, thickness = 0.017, quiff = 0, part = false } = options;
  const fine = detail === "fine";
  b.tube(HEAD.slice(2), {
    tint: "hair",
    weights: rigid("head"),
    around: fine ? 26 : 12,
    along: fine ? 13 : 6,
    relief: "hair",
    roughness: 0.62,
    bulge: (angle, _t, y) => {
      const facing = front(angle);
      const temple = 1.6 + 0.018 * bump(facing, 0.25, 0.2);
      const line =
        facing > 0.3
          ? 1.6 + 0.077 * smooth(0.3, 0.72, facing)
          : nape + (temple - nape) * smooth(-0.55, 0.05, facing);
      const cover = smooth(line - 0.006, line + 0.02, y);
      const tufts = fine
        ? 0.0022 * Math.sin(angle * 11 + y * 130) + 0.0016 * Math.sin(angle * 23 - y * 90)
        : 0;
      const top = smooth(1.62, 1.71, y);
      const lift = quiff * smooth(0.1, 0.9, facing) * smooth(1.66, 1.7, y);
      const parting = part
        ? -0.008 * bump(Math.cos(angle), 0.0, 0.14) * smooth(0, 0.4, facing) * top
        : 0;
      return -0.007 + cover * (0.007 + thickness * (0.62 + 0.38 * top) + tufts + lift + parting);
    },
    place: (p) => {
      // Volume on the crown, which a sideways bulge alone cannot give.
      p.y += smooth(1.66, 1.725, p.y) * (thickness * 0.95 + quiff * smooth(-0.02, 0.06, p.z));
    },
    shade: (_x, y) => 0.8 + 0.2 * smooth(1.55, 1.68, y),
  });
};

// Limbs

type SleeveOptions = {
  detail: Detail;
  tint: Tint;
  to: "wrist" | "elbow";
  loose?: number;
  cuff?: Tint;
};

const ARM: Ring[] = [
  [1.45, 0.004, 0.006, 0.006, -0.034],
  [1.44, 0.033, 0.036, 0.038, -0.024],
  [1.41, 0.05, 0.053, 0.055, -0.008],
  [1.365, 0.053, 0.056, 0.057],
  [1.29, 0.048, 0.051, 0.052],
  [1.2, 0.043, 0.046, 0.045],
  [1.14, 0.0405, 0.043, 0.043],
  [1.1, 0.0405, 0.043, 0.042],
  [1.05, 0.04, 0.044, 0.041],
  [0.98, 0.034, 0.038, 0.036],
  [0.9, 0.0265, 0.031, 0.029],
  [0.862, 0.0235, 0.029, 0.027],
];

const folds = (y: number, angle: number, amount: number) =>
  amount *
  Math.sin(y * 105 + 1.6 * Math.sin(angle + 0.6)) *
  (0.6 + 0.4 * Math.sin(angle * 2 + y * 30));

export const armWith = (
  b: BodyBuilder,
  { detail, tint, to, loose = 0.006, cuff }: SleeveOptions
) => {
  const fine = detail === "fine";
  SIDES.forEach((side) => {
    const weights = arm(side);
    const place = (p: THREE.Vector3) => {
      p.x = side * (REST.upperArmL[0] + p.x);
      p.z -= 0.01;
    };
    const bare = to === "elbow";
    if (bare) {
      b.tube(ARM.slice(4), {
        tint: "skin",
        weights,
        around: 6,
        along: 5,
        place,
        roughness: 0.6,
        girth: 0.4,
      });
    }
    const sleeve = bare ? ARM.slice(0, 6) : ARM;
    b.tube(sleeve, {
      tint,
      weights,
      around: fine ? 13 : 6,
      along: bare ? 3 : fine ? 16 : 7,
      place,
      relief: "cloth",
      girth: 0.6,
      bulge: (angle, t, y) => {
        const flare = bare ? 0.012 * smooth(0.6, 1, t) : 0;
        const near = 0.35 + bump(y, 1.12, 0.07) + 0.6 * bump(y, 0.91, 0.05);
        return loose + flare + (fine ? folds(y, angle, 0.0022 * near) : 0);
      },
      shade: (x, y) => 1 - 0.22 * smooth(1.42, 1.3, y) * smooth(0.18, 0.13, Math.abs(x)),
    });
    if (cuff) {
      b.tube(
        [
          [0.9, 0.034, 0.038, 0.036],
          [0.893, 0.036, 0.04, 0.038],
          [0.868, 0.034, 0.038, 0.036],
          [0.858, 0.027, 0.031, 0.029],
        ],
        {
          tint: cuff,
          weights,
          around: fine ? 12 : 6,
          along: fine ? 3 : 2,
          place,
          shade: () => 0.85,
        }
      );
    }
  });
};

export const hands = (b: BodyBuilder, detail: Detail) => {
  const fine = detail === "fine";
  SIDES.forEach((side) => {
    const skin = { tint: "skin" as const, roughness: 0.58 };
    const inHand = rigid(limb("hand", side));
    const place = (p: THREE.Vector3) => {
      p.x = side * (REST.upperArmL[0] + p.x);
      p.z -= 0.01;
    };
    b.tube(
      [
        [0.885, 0.02, 0.027, 0.025],
        [0.862, 0.0185, 0.027, 0.025],
        [0.835, 0.0165, 0.036, 0.033],
        [0.8, 0.0145, 0.041, 0.037],
        [0.775, 0.012, 0.038, 0.035],
        [0.762, 0.004, 0.03, 0.028],
      ],
      { ...skin, weights: inHand, around: fine ? 9 : 5, along: fine ? 5 : 2, square: 1.25, place }
    );
    const finger = (z: number, top: number, length: number, r: number, weights: Weights) =>
      b.tube(
        [
          [top + 0.012, r * 0.9, r * 0.9, r * 0.9],
          [top - length * 0.3, r, r, r],
          [top - length * 0.7, r * 0.92, r * 0.92, r * 0.92],
          [top - length, r * 0.35, r * 0.35, r * 0.35],
        ],
        {
          ...skin,
          weights,
          around: fine ? 5 : 3,
          along: fine ? 4 : 1,
          place: (p) => {
            // Relaxed fingers curve towards the palm.
            const down = Math.max(0, top - p.y);
            p.x -= down * down * 2.6;
            p.z += z;
            place(p);
          },
          shade: (_x, y) => 0.86 + 0.14 * smooth(top, top - 0.03, y),
        }
      );
    const inFingers = rigid(limb("fingers", side));
    finger(0.029, 0.775, 0.072, 0.0088, inFingers);
    finger(0.0095, 0.773, 0.08, 0.009, inFingers);
    finger(-0.0095, 0.774, 0.075, 0.0087, inFingers);
    finger(-0.0275, 0.778, 0.06, 0.0078, inFingers);
    b.tube(
      [
        [0.85, 0.011, 0.013, 0.013, -0.002, 0.024],
        [0.825, 0.0115, 0.0125, 0.0125, -0.01, 0.041],
        [0.795, 0.01, 0.0105, 0.0105, -0.017, 0.053],
        [0.77, 0.0045, 0.005, 0.005, -0.022, 0.058],
      ],
      { ...skin, weights: inHand, around: fine ? 6 : 3, along: fine ? 4 : 2, place }
    );
  });
};

const LEG: Ring[] = [
  [0.985, 0.04, 0.05, 0.06, -0.012],
  [0.93, 0.074, 0.086, 0.1, -0.006],
  [0.86, 0.09, 0.096, 0.108],
  [0.78, 0.086, 0.09, 0.094],
  [0.68, 0.077, 0.08, 0.082],
  [0.58, 0.066, 0.07, 0.069],
  [0.5, 0.058, 0.064, 0.059],
  [0.44, 0.056, 0.06, 0.062],
  [0.35, 0.056, 0.056, 0.069],
  [0.25, 0.05, 0.05, 0.061],
  [0.14, 0.044, 0.045, 0.05, 0, -0.004],
  [0.065, 0.045, 0.05, 0.05, 0, -0.004],
];

type TrouserOptions = {
  detail: Detail;
  slim?: number;
  /** Only the lower legs show below a long hem. */
  under?: boolean;
};

export const trousers = (b: BodyBuilder, { detail, slim = 0, under = false }: TrouserOptions) => {
  const fine = detail === "fine";
  SIDES.forEach((side) => {
    b.tube(under ? LEG.slice(4) : LEG, {
      tint: "legs",
      weights: leg(side),
      around: fine ? 14 : 7,
      along: under ? 6 : fine ? 17 : 8,
      relief: "cloth",
      girth: 0.6,
      place: (p) => {
        p.x = side * (0.09 + p.x);
      },
      bulge: (angle, _t, y) => {
        const near = 0.3 + bump(y, 0.47, 0.09) + 1.3 * bump(y, 0.1, 0.05);
        return -slim * smooth(0.95, 0.6, y) + (fine ? folds(y * 0.9, angle, 0.0026 * near) : 0);
      },
      shade: (x, y) => 1 - 0.35 * smooth(0.07, 0.01, Math.abs(x)) * smooth(0.55, 0.8, y),
    });
  });
  if (under) return;
  b.tube(
    [
      [0.805, 0.05, 0.05, 0.06],
      [0.83, 0.12, 0.085, 0.11],
      [0.89, 0.16, 0.101, 0.124],
      [0.97, 0.148, 0.098, 0.106],
      [1.03, 0.13, 0.085, 0.085],
    ],
    {
      tint: "legs",
      weights: torso,
      around: fine ? 18 : 8,
      along: 4,
      relief: "cloth",
      girth: 0.8,
    }
  );
};

export const shoes = (b: BodyBuilder, detail: Detail, sole: Tint = "#2a2624") => {
  const fine = detail === "fine";
  SIDES.forEach((side) => {
    const weights = shoe(side);
    /** Tubes run heel to toe: across, up and down. */
    const place = (lift: number) => (p: THREE.Vector3) => {
      const { x, y, z } = p;
      p.set(side * (0.092 + x), lift + z, y);
    };
    b.tube(
      [
        [-0.078, 0.008, 0.02, 0.012, 0, 0.01],
        [-0.07, 0.03, 0.062, 0.03, 0, 0.006],
        [-0.035, 0.036, 0.08, 0.034],
        [0.015, 0.036, 0.078, 0.034],
        [0.055, 0.039, 0.056, 0.034, 0.001],
        [0.1, 0.044, 0.034, 0.034, 0.002],
        [0.145, 0.043, 0.02, 0.034, 0.001],
        [0.18, 0.03, 0.008, 0.032, -0.003],
        [0.192, 0.008, 0, 0.026, -0.005],
      ],
      {
        tint: "shoes",
        weights,
        around: fine ? 12 : 6,
        along: fine ? 10 : 5,
        square: 1.25,
        place: place(0.04),
        roughness: 0.55,
      }
    );
    b.tube(
      [
        [-0.083, 0.01, 0.012, 0.012],
        [-0.074, 0.034, 0.013, 0.014],
        [-0.03, 0.04, 0.012, 0.014],
        [0.04, 0.04, 0.011, 0.014, 0.001],
        [0.1, 0.048, 0.011, 0.014, 0.002],
        [0.15, 0.046, 0.012, 0.013, 0.001],
        [0.187, 0.03, 0.014, 0.01, -0.003],
        [0.2, 0.008, 0.012, 0.004, -0.005],
      ],
      {
        tint: sole,
        weights,
        around: fine ? 10 : 5,
        along: fine ? 7 : 3,
        square: 2,
        place: place(0.0155),
        roughness: 0.8,
      }
    );
  });
};

// Clothes on the trunk

type TopOptions = {
  detail: Detail;
  tint: Tint;
  /** Height of the lower edge. Below the hips the cloth follows the legs. */
  hem: number;
  weights: Weights;
  flare?: number;
  loose?: number;
  /** 1 gives a woman's waist and bust. */
  shape?: number;
};

export const top = (b: BodyBuilder, options: TopOptions) => {
  const { detail, tint, hem, weights, flare = 0, loose = 0.008, shape = 0 } = options;
  const fine = detail === "fine";
  const trunk: Ring[] = [
    [0.86, 0.165, 0.108, 0.128],
    [0.92, 0.163, 0.107, 0.122],
    [1.0, 0.15 - shape * 0.006, 0.104, 0.102],
    [1.08, 0.145 - shape * 0.016, 0.105 - shape * 0.008, 0.094],
    [1.17, 0.155 - shape * 0.012, 0.114 + shape * 0.004, 0.103],
    [1.26, 0.166 - shape * 0.01, 0.12 + shape * 0.022, 0.114],
    [1.34, 0.167 - shape * 0.008, 0.113 + shape * 0.006, 0.117],
    [1.395, 0.161 - shape * 0.008, 0.092, 0.107, 0, -0.004],
    [1.43, 0.148 - shape * 0.008, 0.064, 0.084, 0, -0.01],
    [1.455, 0.1, 0.05, 0.068, 0, -0.012],
    [1.475, 0.06, 0.046, 0.056, 0, -0.012],
  ];
  const drop = 0.86 - hem;
  const lower: Ring[] =
    drop > 0.02
      ? [1, 0.66, 0.33].map((part) => [
          0.86 - drop * part,
          0.165 + flare * part,
          0.108 + flare * part * 0.9,
          0.128 + flare * part * 0.7,
        ])
      : [];
  const rings = [...lower, ...trunk];
  b.tube(rings, {
    tint,
    weights,
    around: fine ? 22 : 11,
    along: fine ? 17 : 7 + lower.length,
    relief: "cloth",
    girth: 1,
    bulge: (angle, _t, y) =>
      loose * smooth(1.46, 1.38, y) +
      (fine ? folds(y * 0.7, angle, 0.003 * bump(y, 1.03, 0.1)) : 0),
    shade: (x, y) =>
      1 - 0.3 * smooth(0.13, 0.17, Math.abs(x)) * smooth(1.42, 1.34, y) * smooth(1.1, 1.24, y),
  });
};

/** A band that hugs the trunk: hems, belts and waistbands. */
export const band = (
  b: BodyBuilder,
  {
    y,
    height,
    wide,
    deep,
    tint,
    weights,
    detail,
    shade = 0.85,
  }: {
    y: number;
    height: number;
    wide: number;
    deep: [number, number];
    tint: Tint;
    weights: Weights;
    detail: Detail;
    shade?: number;
  }
) =>
  b.tube(
    [
      [y, wide - 0.012, deep[0] - 0.012, deep[1] - 0.012],
      [y + 0.004, wide, deep[0], deep[1]],
      [y + height * 0.5, wide + 0.003, deep[0] + 0.003, deep[1] + 0.003],
      [y + height - 0.004, wide, deep[0], deep[1]],
      [y + height, wide - 0.012, deep[0] - 0.012, deep[1] - 0.012],
    ],
    {
      tint,
      weights,
      around: detail === "fine" ? 22 : 11,
      along: 4,
      girth: 1,
      shade: () => shade,
    }
  );

/** A soft ribbon between points, for straps, strings and scarves. */
export const ribbon = (
  b: BodyBuilder,
  points: Vec3[],
  [wide, thick]: [number, number],
  options: { tint: Tint; weights: Weights; along: number; around?: number; shade?: number }
) => {
  const { tint, weights, along, around = 6, shade = 1 } = options;
  const steps = points.length - 1;
  const at = (t: number, k: number) => {
    const i = Math.min(steps - 1, Math.max(0, Math.floor(t)));
    const p = (n: number) => points[Math.max(0, Math.min(steps, n))][k];
    const u = t - i;
    return (
      p(i) +
      0.5 *
        u *
        (p(i + 1) -
          p(i - 1) +
          u *
            (2 * p(i - 1) -
              5 * p(i) +
              4 * p(i + 1) -
              p(i + 2) +
              u * (3 * (p(i) - p(i + 1)) + p(i + 2) - p(i - 1))))
    );
  };
  b.tube(
    points.map((_, i) => [i, wide, thick, thick]),
    {
      tint,
      weights,
      around,
      along,
      square: 1.6,
      girth: 0.9,
      relief: "cloth",
      shade: () => shade,
      place: (p) => {
        const { x, y: t, z } = p;
        p.set(at(t, 0) + x, at(t, 1), at(t, 2));
        // Thickness goes across the direction of travel, in the plane seen from the side.
        const dy = at(Math.min(steps, t + 0.05), 1) - at(Math.max(0, t - 0.05), 1);
        const dz = at(Math.min(steps, t + 0.05), 2) - at(Math.max(0, t - 0.05), 2);
        const length = Math.hypot(dy, dz) || 1;
        p.y += (-dz / length) * z;
        p.z += (dy / length) * z;
      },
    }
  );
};
