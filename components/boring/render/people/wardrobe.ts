import * as THREE from "three";

import { ADULT_LOOKS } from "lib/boring/sim/pedestrians";

import { FigureBuilder, type Tint, type TintSet } from "./figure";

/** Joint positions shared by every outfit, in metres for a person facing +Z. */
export const BODY = {
  hip: { x: 0.095, y: 0.68 },
  shoulder: { x: 0.225, y: 1.2 },
  upperArm: 0.24,
  forearm: 0.25,
};

const HEAD = 1.5;

const head = (b: FigureBuilder, neck: Tint = "skin") => {
  b.tube([0.07, 0.08], [1.22, 0.14], neck, { depth: 1, sides: 8, outline: 0 });
  b.ball(0.205, [0, HEAD, 0], "skin", { scale: [0.95, 1.05, 0.95] });
  b.ball(0.045, [0, HEAD - 0.045, 0.2], "skin", { outline: 0, shade: 0.9 });
  [-1, 1].forEach((side) => {
    b.ball(0.028, [side * 0.075, HEAD + 0.015, 0.182], "ink", { outline: 0, scale: [1, 1.3, 0.6] });
    b.ball(0.045, [side * 0.195, HEAD - 0.01, 0], "skin", { outline: 0.014, scale: [0.6, 1, 0.8] });
  });
  return b;
};

const shortHair = (b: FigureBuilder) =>
  b
    .ball(0.215, [0, HEAD + 0.055, -0.03], "hair", { scale: [1.02, 0.95, 1] })
    .ball(0.12, [0.045, HEAD + 0.145, 0.085], "hair", { scale: [1.35, 0.6, 1], outline: 0.014 });

const parting = (b: FigureBuilder) =>
  b.ball(0.218, [0, HEAD + 0.05, -0.035], "hair", { scale: [1.04, 0.98, 1] });

const shoulders = (b: FigureBuilder, tint: Tint, wide = 0.215) =>
  b.ball(wide, [0, 1.17, 0], tint, { scale: [1, 0.5, 0.66] });

const kurta = () => {
  const b = new FigureBuilder();
  b.tube([0.185, 0.235], [0.46, 0.72], "main");
  shoulders(b, "main");
  b.box([0.05, 0.3, 0.02], [0, 1.06, 0.15], "second", { outline: 0 });
  b.tube([0.24, 0.24], [0.46, 0.045], "second", { outline: 0.012 });
  b.tube([0.095, 0.105], [1.215, 0.06], "second", { depth: 1, sides: 8, outline: 0.012 });
  return shortHair(head(b)).build();
};

const shirt = () => {
  const b = new FigureBuilder();
  b.tube([0.195, 0.175], [0.64, 0.54], "main");
  shoulders(b, "main");
  b.tube([0.182, 0.18], [0.63, 0.06], "ink", { outline: 0.01 });
  b.box([0.07, 0.05, 0.04], [0, 0.66, 0.13], "gold", { outline: 0 });
  [-1, 1].forEach((side) =>
    b.box([0.1, 0.05, 0.05], [side * 0.05, 1.245, 0.1], "main", {
      rotate: [0.5, 0, side * -0.6],
      shade: 1.15,
    })
  );
  b.box([0.09, 0.1, 0.02], [0.1, 1.05, 0.142], "second", { outline: 0 });
  return shortHair(head(b)).build();
};

const saree = () => {
  const b = new FigureBuilder();
  b.tube([0.165, 0.27], [0.07, 0.66], "main", { depth: 0.82, sides: 10 });
  b.tube([0.276, 0.282], [0.07, 0.07], "second", { depth: 0.82, sides: 10, outline: 0.012 });
  b.tube([0.17, 0.165], [0.7, 0.48], "second");
  shoulders(b, "second", 0.205);
  // The pallu: over the left shoulder and down the back.
  b.box([0.15, 0.62, 0.05], [0.045, 0.98, 0.135], "main", { rotate: [0.06, 0, -0.5], shade: 1.08 });
  b.box([0.2, 0.05, 0.22], [0.13, 1.27, -0.01], "main", { rotate: [0, 0, -0.35], shade: 1.08 });
  b.box([0.27, 0.78, 0.04], [0.09, 0.86, -0.18], "main", { rotate: [0.12, 0, -0.05], shade: 1.08 });
  b.box([0.27, 0.07, 0.05], [0.07, 0.5, -0.232], "second", {
    rotate: [0.12, 0, -0.05],
    outline: 0,
  });
  head(b);
  parting(b);
  b.ball(0.1, [0, HEAD - 0.02, -0.235], "hair");
  return b.build();
};

const salwar = () => {
  const b = new FigureBuilder();
  b.tube([0.17, 0.27], [0.42, 0.75], "main", { depth: 0.74 });
  b.tube([0.274, 0.278], [0.42, 0.05], "second", { depth: 0.74, outline: 0.012 });
  shoulders(b, "main", 0.205);
  // Dupatta: a soft loop in front, two ends down the back.
  b.add(
    new THREE.TorusGeometry(0.16, 0.05, 5, 10),
    "second",
    { at: [0, 1.2, 0.02], rotate: [Math.PI / 2 - 0.45, 0, 0], scale: [1.15, 1, 1] },
    1,
    0.018
  );
  [-1, 1].forEach((side) =>
    b.box([0.13, 0.6, 0.035], [side * 0.14, 0.95, -0.17], "second", {
      rotate: [0.12, 0, side * 0.08],
    })
  );
  head(b);
  parting(b);
  b.ball(0.075, [0, HEAD - 0.12, -0.21], "hair");
  b.tube([0.055, 0.035], [1, 0.38], "hair", { depth: 1, sides: 7, z: -0.235 });
  return b.build();
};

const office = () => {
  const b = new FigureBuilder();
  b.tube([0.2, 0.2], [0.58, 0.6], "main");
  shoulders(b, "main", 0.22);
  b.box([0.1, 0.32, 0.02], [0, 1.06, 0.15], "paper", { outline: 0 });
  [-1, 1].forEach((side) =>
    b.box([0.05, 0.3, 0.03], [side * 0.065, 1.08, 0.156], "main", {
      rotate: [0, 0, side * -0.18],
      shade: 0.8,
      outline: 0,
    })
  );
  // Laptop bag on a strap.
  b.box([0.04, 0.78, 0.03], [0, 0.95, 0.168], "second", { rotate: [0, 0, 0.62], outline: 0 });
  b.box([0.09, 0.24, 0.32], [0.26, 0.64, 0], "second");
  head(b);
  b.ball(0.225, [0, HEAD + 0.03, -0.045], "hair", { scale: [1.06, 1.02, 0.98] });
  b.tube([0.215, 0.2], [HEAD - 0.17, 0.2], "hair", { depth: 0.62, z: -0.085 });
  return b.build();
};

const backpack = (b: FigureBuilder, tint: Tint, size = 1) => {
  b.box([0.32 * size, 0.42 * size, 0.17], [0, 0.98, -0.225], tint);
  b.box([0.24 * size, 0.18 * size, 0.07], [0, 0.88, -0.335], tint, { shade: 0.85 });
  [-1, 1].forEach((side) =>
    b.box([0.055, 0.36, 0.03], [side * 0.125, 1.08, 0.142], tint, { shade: 0.85, outline: 0.01 })
  );
};

const student = () => {
  const b = new FigureBuilder();
  b.tube([0.175, 0.18], [0.62, 0.55], "main");
  shoulders(b, "main", 0.2);
  b.box([0.05, 0.28, 0.02], [0, 1.02, 0.14], "second", { outline: 0 });
  backpack(b, "second", 1.12);
  head(b);
  parting(b);
  // Two plaits.
  [-1, 1].forEach((side) => {
    b.tube([0.05, 0.035], [1.16, 0.27], "hair", { depth: 1, sides: 6, x: side * 0.2, z: -0.05 });
    b.ball(0.04, [side * 0.2, 1.17, -0.05], "second", { outline: 0.01 });
  });
  return b.build();
};

const cap = () => {
  const b = new FigureBuilder();
  b.tube([0.2, 0.19], [0.6, 0.58], "main");
  shoulders(b, "main", 0.22);
  b.tube([0.201, 0.198], [0.86, 0.13], "second", { outline: 0 });
  head(b);
  b.ball(0.21, [0, HEAD + 0.03, -0.03], "hair", { scale: [1, 0.8, 1] });
  b.add(new THREE.SphereGeometry(0.225, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2), "second", {
    at: [0, HEAD + 0.07, -0.01],
  });
  b.box([0.26, 0.03, 0.18], [0, HEAD + 0.085, 0.25], "second", {
    rotate: [0.15, 0, 0],
    shade: 0.85,
  });
  return b.build();
};

const turban = () => {
  const b = new FigureBuilder();
  b.tube([0.2, 0.19], [0.62, 0.56], "main");
  shoulders(b, "main", 0.22);
  b.tube([0.194, 0.192], [0.61, 0.06], "ink", { outline: 0.01 });
  [-1, 1].forEach((side) =>
    b.box([0.1, 0.05, 0.05], [side * 0.05, 1.245, 0.1], "main", {
      rotate: [0.5, 0, side * -0.6],
      shade: 1.15,
    })
  );
  head(b);
  b.ball(0.17, [0, HEAD - 0.12, 0.055], "hair", { scale: [1, 0.72, 0.95] });
  b.ball(0.235, [0, HEAD + 0.13, -0.02], "second", { scale: [1.04, 0.72, 1.06] });
  b.add(
    new THREE.TorusGeometry(0.19, 0.06, 5, 10),
    "second",
    { at: [0, HEAD + 0.09, -0.01], rotate: [Math.PI / 2 - 0.22, 0, 0] },
    0.9,
    0.016
  );
  return b.build();
};

const elder = () => {
  const b = new FigureBuilder();
  b.tube([0.18, 0.235], [0.36, 0.8], "main");
  // Shawl round both shoulders, one end hanging in front.
  b.tube([0.17, 0.3], [0.8, 0.45], "second", { depth: 0.74 });
  b.tube([0.303, 0.308], [0.8, 0.04], "gold", { depth: 0.74, outline: 0 });
  b.box([0.13, 0.5, 0.04], [0.09, 0.84, 0.2], "second", { rotate: [-0.1, 0, 0.05], shade: 0.9 });
  head(b);
  b.ball(0.212, [0, HEAD + 0.045, -0.045], "hair", { scale: [1.02, 0.9, 0.96] });
  // Round spectacles.
  [-1, 1].forEach((side) =>
    b.add(
      new THREE.TorusGeometry(0.05, 0.011, 3, 8),
      "ink",
      { at: [side * 0.075, HEAD + 0.015, 0.205] },
      1,
      0
    )
  );
  return b.build();
};

/** Aryan: the only mustard hoodie in town. */
const aryan = () => {
  const b = new FigureBuilder();
  b.tube([0.205, 0.215], [0.6, 0.58], "main");
  shoulders(b, "main", 0.228);
  b.tube([0.222, 0.222], [0.58, 0.07], "main", { shade: 0.78, outline: 0.014 });
  b.box([0.24, 0.14, 0.03], [0, 0.78, 0.155], "main", { shade: 0.84, outline: 0.01 });
  b.add(
    new THREE.TorusGeometry(0.135, 0.06, 5, 10),
    "main",
    { at: [0, 1.25, -0.04], rotate: [Math.PI / 2 - 0.35, 0, 0], scale: [1.1, 1.15, 1] },
    0.86,
    0.018
  );
  [-1, 1].forEach((side) =>
    b.box([0.018, 0.14, 0.015], [side * 0.05, 1.12, 0.168], "paper", { outline: 0 })
  );
  backpack(b, "second", 0.92);
  head(b);
  shortHair(b);
  // A bit of a quiff.
  b.ball(0.12, [0.03, HEAD + 0.21, 0.07], "hair", { scale: [1.35, 0.6, 1] });
  return b.build();
};

export const legGeometry = () =>
  new FigureBuilder()
    .tube([0.092, 0.07], [-0.62, 0.64], "main", { depth: 1, sides: 6 })
    .box([0.125, 0.085, 0.25], [0, -0.635, 0.045], "second")
    .build();

export const upperArmGeometry = () =>
  new FigureBuilder()
    .ball(0.072, [0, 0, 0], "main", { outline: 0.018 })
    .tube([0.07, 0.058], [-BODY.upperArm, BODY.upperArm], "main", {
      depth: 1,
      sides: 6,
      outline: 0.018,
    })
    .build();

export const forearmGeometry = () =>
  new FigureBuilder()
    .ball(0.054, [0, 0, 0], "second", { outline: 0.016 })
    .tube([0.055, 0.046], [-0.19, 0.19], "second", { depth: 1, sides: 6, outline: 0.016 })
    .ball(0.062, [0, -BODY.forearm + 0.01, 0], "skin", { scale: [0.75, 1.2, 1], outline: 0.016 })
    .build();

/** Joined palms, fingers up. Clearer than two separate hands at any distance. */
export const palmsGeometry = () => {
  const b = new FigureBuilder();
  [-1, 1].forEach((side) => {
    const rotate: [number, number, number] = [-0.25, 0, side * 0.07];
    b.box([0.042, 0.13, 0.1], [side * 0.025, 0.02, 0], "skin", { rotate, outline: 0.016 });
    b.box([0.036, 0.12, 0.075], [side * 0.019, 0.135, 0.03], "skin", {
      rotate,
      outline: 0.016,
      shade: 1.06,
    });
  });
  return b.build();
};

export const phoneGeometry = () =>
  new FigureBuilder()
    .box([0.1, 0.19, 0.025], [0, 0.04, 0.03], "ink", { outline: 0.01 })
    .box([0.08, 0.15, 0.01], [0, 0.04, 0.013], "paper", { outline: 0 })
    .build();

/** Larger than life, so that it reads from the game camera. */
export const keyGeometry = () =>
  new FigureBuilder()
    .add(new THREE.TorusGeometry(0.085, 0.025, 6, 12), "gold", { at: [0, 0.14, 0.03] }, 1, 0.018)
    .box([0.045, 0.24, 0.035], [0, -0.06, 0.03], "gold")
    .box([0.09, 0.04, 0.035], [0.05, -0.15, 0.03], "gold")
    .box([0.075, 0.04, 0.035], [0.045, -0.075, 0.03], "gold")
    .build();

export type OutfitId =
  | "kurta"
  | "shirt"
  | "saree"
  | "salwar"
  | "office"
  | "student"
  | "cap"
  | "turban"
  | "elder"
  | "aryan";

export const OUTFITS: Record<OutfitId, () => THREE.BufferGeometry> = {
  kurta,
  shirt,
  saree,
  salwar,
  office,
  student,
  cap,
  turban,
  elder,
  aryan,
};

type Style = {
  id: OutfitId;
  weight: number;
  /** Pairs of main and second colours, chosen to sit well together. */
  colors: [string, string][];
  legs: string[];
  sleeves: "long" | "short";
  /** Skirts and long hems shorten the visible step. */
  step: number;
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
    sleeves: "short",
    step: 1,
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
    sleeves: "long",
    step: 0.6,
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
    sleeves: "long",
    step: 0.6,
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
    sleeves: "short",
    step: 0.24,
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
    sleeves: "long",
    step: 0.95,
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
    sleeves: "short",
    step: 1,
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
    sleeves: "long",
    step: 1,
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
    sleeves: "long",
    step: 0.5,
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
  sleeves: "short",
  step: 1,
  height: [0.8, 0.9],
};

const SKIN = ["#9a6847", "#b37c56", "#c68f68", "#d6a279", "#e4b68f", "#83553a"];
const HAIR = ["#1f1a1c", "#2b2020", "#3a2922", "#241d26"];
const GREY = ["#b5b1ac", "#cfccc6", "#8d8987"];
const SHOES = ["#3a2d2a", "#6b4632", "#e6dcc8", "#4a4a52"];

/** Everything about a person that does not move. */
export type Look = {
  outfit: OutfitId;
  body: TintSet;
  legs: TintSet;
  arms: TintSet;
  step: number;
  height: number;
};

const colorCache = new Map<string, THREE.Color>();
const color = (hex: string) => {
  const cached = colorCache.get(hex) ?? new THREE.Color(hex);
  colorCache.set(hex, cached);
  return cached;
};

const WEIGHT = STYLES.reduce((sum, { weight }) => sum + weight, 0);

/** Unpacks the single 0 to 1 number of the simulation into clothes, colouring and height. */
export const lookOf = (value: number): Look => {
  let left = (value / ADULT_LOOKS) * WEIGHT;
  const style = STYLES.find(({ weight }) => (left -= weight) < 0) ?? SCHOOL;
  const spread = (salt: number) => {
    const wave = Math.sin((value + salt) * 12989.8) * 43758.5453;
    return wave - Math.floor(wave);
  };
  const pick = <T>(list: T[], salt: number) => list[Math.floor(spread(salt) * list.length)];
  const [main, second] = pick(style.colors, 1);
  const skin = color(pick(SKIN, 2));
  const grey = style.id === "elder" || (style.id !== "student" && spread(3) < 0.08);
  const hair = color(pick(grey ? GREY : HAIR, 4));
  const legs = color(pick(style.legs, 5));
  const shoes = color(pick(SHOES, 6));
  const upper = color(style.id === "saree" || style.id === "elder" ? second : main);
  const lower = style.sleeves === "short" ? skin : color(main);
  const [low, high] = style.height;
  return {
    outfit: style.id,
    body: [color(main), color(second), skin, hair],
    legs: [legs, shoes, skin, hair],
    arms: [upper, lower, skin, hair],
    step: style.step,
    height: low + (high - low) * spread(7),
  };
};

const hoodie = color("#e9ae32");
const aryanSkin = color("#cd9669");
const aryanHair = color("#1d181b");
export const ARYAN: Look = {
  outfit: "aryan",
  body: [hoodie, color("#3f7f86"), aryanSkin, aryanHair],
  legs: [color("#2f3b57"), color("#f5ecd7"), aryanSkin, aryanHair],
  arms: [hoodie, hoodie, aryanSkin, aryanHair],
  step: 1,
  height: 1.05,
};
