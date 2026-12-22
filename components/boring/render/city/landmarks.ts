import type { WorldLandmark } from "lib/boring/map/world-types";

import { PALETTE } from "../toon";
import type { Atlas } from "./atlas";
import { type Batch, type Cell, shade, type Tint } from "./batch";
import type { PlantKind } from "./plants";

type Tree = (kind: PlantKind, x: number, z: number, scale?: number, y?: number) => void;
type Draw = (b: Batch, atlas: Atlas, tree: Tree) => void;

const GOLD = "#e2ac3c";
const MARBLE = "#f7f1e4";
const DARK = "#4a3038";
const LAWN = "#86a155";
const POOL = "#4fa3a3";
const INK = 0.1;

const ONION: [number, number][] = [
  [0.86, 0],
  [1, 0.24],
  [1.02, 0.46],
  [0.9, 0.76],
  [0.62, 1.02],
  [0.28, 1.22],
  [0.05, 1.4],
];

const onion = (
  b: Batch,
  x: number,
  y: number,
  z: number,
  r: number,
  tint: Tint,
  tip: Tint = GOLD
) => {
  b.lathe(
    x,
    y,
    z,
    [
      [r * 0.84, 0],
      [r * 0.84, r * 0.34],
    ],
    14,
    shade(tint, 0.86),
    { ink: INK }
  );
  b.lathe(
    x,
    y + r * 0.34,
    z,
    ONION.map(([a, h]) => [a * r, h * r] as [number, number]),
    16,
    tint,
    {
      ink: INK,
      smooth: true,
    }
  );
  b.lathe(
    x,
    y + r * 1.7,
    z,
    [
      [r * 0.1, 0],
      [r * 0.14, r * 0.12],
      [0.02, r * 0.62],
    ],
    6,
    tip,
    { ink: 0.05 }
  );
};

const minaret = (
  b: Batch,
  x: number,
  z: number,
  r: number,
  h: number,
  tint: Tint,
  band: Tint,
  cap: Tint
) => {
  b.lathe(
    x,
    0,
    z,
    [
      [r * 1.3, 0],
      [r * 1.3, 1.2],
      [r, 1.6],
      [r * 0.82, h],
    ],
    8,
    tint,
    { ink: INK, flat: true }
  );
  [0.36, 0.68, 1].forEach((t) => {
    b.lathe(
      x,
      h * t - 0.5,
      z,
      [
        [r * 0.95, 0],
        [r * 1.42, 0.35],
        [r * 1.42, 0.8],
      ],
      8,
      band,
      { ink: 0.08, flat: true }
    );
  });
  b.lathe(
    x,
    h + 0.3,
    z,
    [
      [r * 0.7, 0],
      [r * 0.7, 1.6],
    ],
    8,
    shade(tint, 0.8),
    { ink: 0.07, flat: true }
  );
  onion(b, x, h + 1.7, z, r * 0.98, cap);
};

/** Row of pointed openings on a wall that faces the front of the current frame. */
const arcade = (
  b: Batch,
  x: number,
  y: number,
  z: number,
  count: number,
  pitch: number,
  h: number,
  rim: Tint
) => {
  for (let k = 0; k < count; k += 1) {
    const u = x + (k - (count - 1) / 2) * pitch;
    b.arch(u, y, z, pitch * 0.78, h + 0.25, rim);
    b.arch(u, y, z + 0.04, pitch * 0.56, h, DARK);
  }
};

const steps = (
  b: Batch,
  x: number,
  z: number,
  w: number,
  count: number,
  rise: number,
  tint: Tint
) => {
  for (let k = 0; k < count; k += 1) {
    b.block(x, 0, z + (count - k) * 0.6 - 0.3, w, 0.62, rise * ((k + 1) / count), tint, {
      ink: 0.03,
    });
  }
};

/** Open pavilion on four posts. */
const chhatri = (b: Batch, x: number, y: number, z: number, r: number, tint: Tint, cap: Tint) => {
  [-1, 1].forEach((u) =>
    [-1, 1].forEach((v) =>
      b.block(x + u * r * 0.7, y, z + v * r * 0.7, 0.22, 0.22, r * 1.2, tint, { ink: 0.04 })
    )
  );
  b.block(x, y + r * 1.2, z, r * 2.1, r * 2.1, 0.2, tint, { ink: 0.06 });
  b.lathe(
    x,
    y + r * 1.4,
    z,
    [
      [r * 0.86, 0],
      [r * 0.8, r * 0.4],
      [r * 0.45, r * 0.78],
      [0.04, r * 0.95],
    ],
    10,
    cap,
    { ink: 0.07, smooth: true }
  );
  b.lathe(
    x,
    y + r * 2.3,
    z,
    [
      [0.1, 0],
      [0.02, r * 0.5],
    ],
    5,
    GOLD,
    { ink: 0.03 }
  );
};

/** Vault running along Z. */
const vault = (
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  long: number,
  h: number,
  tint: Tint,
  cell?: Cell
) => {
  const parts = 8;
  const at = (k: number) => {
    const a = (k / parts) * Math.PI;
    return [x + (Math.cos(a) * w) / 2, y + Math.sin(a) * h];
  };
  for (let k = 0; k < parts; k += 1) {
    const [x0, y0] = at(k);
    const [x1, y1] = at(k + 1);
    const f = z + long / 2;
    const r = z - long / 2;
    b.quad([x0, y0, f], [x0, y0, r], [x1, y1, r], [x1, y1, f], shade(tint, k % 2 ? 0.93 : 1), cell);
    [f, r].forEach((end, side) => {
      const s = side ? -1 : 1;
      const o = 0.16;
      b.inkSheet(
        [side ? x1 : x0, (side ? y1 : y0) - 0.03, end - o * s],
        [side ? x1 : x0, (side ? y1 : y0) - 0.03, end + o * s],
        [side ? x0 : x1, (side ? y0 : y1) - 0.03, end + o * s],
        [side ? x0 : x1, (side ? y0 : y1) - 0.03, end - o * s]
      );
    });
  }
};

const post = (b: Batch, x: number, z: number, h: number, tint: Tint, w = 0.24, y = 0) =>
  b.block(x, y, z, w, w, h, tint, { ink: 0.05 });

/** Low boundary wall around the grounds, open at the front. */
const enclosure = (b: Batch, r: number, tint: Tint, cap: Tint, opening = 0.5) => {
  const parts = 20;
  for (let k = 0; k < parts; k += 1) {
    const a = ((k + 0.5) / parts) * Math.PI * 2;
    if (Math.min(a, Math.PI * 2 - a) < opening) continue;
    const long = 2 * r * Math.sin(Math.PI / parts) + 0.12;
    b.within(Math.sin(a) * r, 0, Math.cos(a) * r, a, () => {
      b.block(0, 0, 0, long, 0.35, 0.8, tint, { ink: 0.05 });
      b.block(0, 0.8, 0, long, 0.5, 0.12, cap, { ink: 0.04 });
    });
  }
};

const DRAW: Record<string, Draw> = {
  "taj-ul-masajid": (b) => {
    const pink = "#dc8f80";
    const rose = "#b9675d";
    b.disc(0, 0.04, 0, 26.6, 32, "#c99a80");
    b.disc(0, 0.07, 0, 26.2, 32, "#ecd6bd");
    b.within(0, 0, 15, 0, () => {
      b.block(0, 0, -6, 36, 11, 7, pink, { ink: 0.12, top: "#e9b3a2" });
      b.block(0, 7, -0.8, 36, 0.6, 0.8, MARBLE, { ink: 0.05 });
      [-1, 1].forEach((side) => {
        b.within(side * 11.4, 0, 0, 0, () => arcade(b, 0, 0.3, -0.45, 4, 3.2, 5, MARBLE));
        onion(b, side * 11, 7, -5.6, 3.5, MARBLE);
        minaret(b, side * 18.9, 0.4, 1.6, 15.5, pink, MARBLE, MARBLE);
      });
      b.block(0, 0, 0.6, 10, 2.6, 9.4, pink, { ink: 0.12, top: "#e9b3a2" });
      b.arch(0, 0.1, 1.95, 7.6, 8.4, MARBLE);
      b.arch(0, 0.1, 2, 6.2, 7.5, rose);
      b.arch(0, 0.1, 2.05, 3.2, 4.6, DARK);
      onion(b, 0, 8, -5.4, 4.5, MARBLE);
      steps(b, 0, 1.9, 9, 3, 0.5, "#f7e3cd");
    });
    // Court behind the prayer hall: tank, cloisters and a gate with two small pavilions.
    for (let k = -5; k <= 5; k += 1) b.mat(k * 3, 0.09, -6, 0.16, 16, "#d3ab95");
    b.block(0, 0.05, -8, 9, 6, 0.4, MARBLE, { ink: 0.07 });
    b.mat(0, 0.48, -8, 8, 5, POOL);
    [-1, 1].forEach((side) => {
      b.block(side * 18, 0, -5.5, 2.6, 15, 2.9, pink, { ink: INK, top: "#e9b3a2" });
      b.within(side * 16.68, 0, -5.5, (-side * Math.PI) / 2, () =>
        arcade(b, 0, 0.1, 0.03, 5, 2.8, 2.2, MARBLE)
      );
      [1, -12].forEach((z) => onion(b, side * 18, 2.9, z, 0.85, MARBLE));
    });
    b.within(0, 0, -21.6, Math.PI, () => {
      b.block(0, 0, 0, 7.5, 2.6, 5, pink, { ink: INK, top: "#e9b3a2" });
      b.arch(0, 0, 1.35, 4, 4.2, MARBLE);
      b.arch(0, 0, 1.4, 3, 3.6, DARK);
      [-3, 3].forEach((x) => chhatri(b, x, 5, 0, 0.95, pink, MARBLE));
    });
  },

  "gohar-mahal": (b, atlas) => {
    const wall = "#f1d7a4";
    const wood = "#8a4f34";
    b.disc(0, 0.05, 0, 13.6, 24, "#dcc095");
    // Four wings around an open court.
    b.block(0, 0, 6, 20, 4.4, 5.6, wall, { ink: INK, top: "#e3bd86" });
    b.block(0, 0, -6, 20, 4.4, 7.6, wall, { ink: INK, top: "#e3bd86" });
    [-1, 1].forEach((side) => {
      b.block(side * 7.8, 0, 0, 4.4, 7.8, 6.4, wall, { ink: INK, top: "#e3bd86" });
      chhatri(b, side * 8.4, 5.6, 6.4, 1.15, wall, "#f7f1e4");
      chhatri(b, side * 8.4, 7.6, -6.4, 1.25, wall, "#f7f1e4");
      b.within(side * 10.02, 0, 0, (side * Math.PI) / 2, () => {
        arcade(b, 0, 0.6, 0.02, 4, 2.2, 2, "#fff4dc");
        arcade(b, 0, 3.7, 0.02, 4, 2.2, 1.7, "#fff4dc");
      });
    });
    b.mat(0, 0.1, 0, 11, 7.6, "#c98f66", atlas.patterns.slabs);
    b.lathe(
      0,
      0.1,
      0,
      [
        [1.5, 0],
        [1.5, 0.45],
      ],
      8,
      MARBLE,
      { ink: 0.06, top: POOL }
    );
    arcade(b, 0, 3.4, 8.24, 7, 2.6, 1.7, "#fff4dc");
    arcade(b, -6.2, 0.1, 8.24, 3, 2.4, 2.4, "#fff4dc");
    arcade(b, 6.2, 0.1, 8.24, 3, 2.4, 2.4, "#fff4dc");
    // Timber balcony on brackets over a tall doorway.
    b.block(0, 0, 8.4, 4.6, 1, 4, wall, { ink: 0.07 });
    b.arch(0, 0, 8.94, 3.4, 3.7, "#fff4dc");
    b.arch(0, 0, 8.98, 2.5, 3.1, wood);
    b.block(0, 3.9, 8.9, 5.6, 1.6, 0.3, wood, { ink: 0.06 });
    b.panel(0, 0, 4.2, 9.72, 5.6, 0.8, wood, atlas.patterns.railing);
    b.block(0, 6, 8.8, 6, 1.9, 0.5, wood, { ink: 0.07 }, 5, 0.6);
    [-7, 7].forEach((x) => b.block(x, 3.3, 8.7, 3, 1, 0.22, wood, { ink: 0.05 }));
    b.block(0, 5.6, 8.1, 20, 0.35, 0.5, wood, { ink: 0.05 });
    b.block(0, 7.6, -3.95, 20, 0.35, 0.5, wood, { ink: 0.05 });
    [-1, 1].forEach((side) => b.block(side * 5.75, 6.4, 0, 0.35, 7.4, 0.45, wood, { ink: 0.05 }));
    arcade(b, 0, 0.3, -3.77, 4, 2.6, 2.6, "#fff4dc");
    arcade(b, 0, 4.2, -3.77, 4, 2.6, 2.1, "#fff4dc");
    // Tiled ridge over the rear hall.
    b.block(0, 7.6, -6.3, 13, 3.4, 1.5, "#b5654a", { ink: 0.09 }, 11.6, 0.3);
  },

  "moti-masjid": (b) => {
    const red = "#a24a3d";
    b.disc(0, 0.05, 0, 14.6, 24, "#d8b795");
    b.block(0, 0, -1, 21, 17, 1.1, red, { ink: INK, top: "#efe0c6" });
    steps(b, 0, 7.5, 7, 4, 1.1, "#e6c3a0");
    b.block(0, 1.1, 2.6, 17, 6.4, 5.4, MARBLE, { ink: INK, top: "#e6dcc8" });
    arcade(b, 0, 1.2, 5.84, 5, 3.2, 3.6, "#d9c2a0");
    [-1, 1].forEach((side) => {
      onion(b, side * 5.2, 6.5, 2.6, 1.9, MARBLE);
      minaret(b, side * 9.6, 6.2, 0.95, 11.5, red, MARBLE, MARBLE);
      b.block(side * 9.6, 1.1, -4.6, 1.5, 7.6, 2.6, red, { ink: INK, top: "#c26a56" });
      b.within(side * 8.82, 1.1, -4.6, (-side * Math.PI) / 2, () =>
        arcade(b, 0, 0, 0.02, 3, 2.3, 1.9, MARBLE)
      );
      onion(b, side * 9.6, 3.7, -8, 0.7, MARBLE);
    });
    onion(b, 0, 6.5, 2.6, 2.7, MARBLE);
    b.block(0, 1.1, -5, 5, 3.6, 0.25, MARBLE, { ink: 0.05, top: POOL });
  },

  "kamla-park": (b, atlas, tree) => {
    b.disc(0, 0.04, 0, 14.6, 28, "#e4d3aa");
    [0, 1, 2, 3].forEach((q) => {
      b.within(0, 0, 0, (q * Math.PI) / 2 + Math.PI / 4, () => {
        // Quarter lawns with clipped hedges and flower beds.
        b.block(0, 0.04, 7.6, 8, 5.6, 0.14, LAWN, { ink: 0.04 }, 6.4, 5.2);
        b.block(0, 0.1, 11.2, 7, 0.7, 0.65, PALETTE.leaf, { ink: 0.06 });
        b.block(0, 0.1, 6, 3.4, 1.3, 0.35, q % 2 ? PALETTE.coral : PALETTE.mustard, { ink: 0.05 });
      });
      const a = (q * Math.PI) / 2 + Math.PI / 4;
      tree("palm", Math.sin(a) * 8.4, Math.cos(a) * 8.4, 0.95);
      tree("palm", Math.sin(a + 0.42) * 12, Math.cos(a + 0.42) * 12, 0.8);
    });
    b.lathe(
      0,
      0,
      0,
      [
        [3.4, 0],
        [3.4, 0.6],
      ],
      16,
      MARBLE,
      { ink: 0.08, top: MARBLE }
    );
    b.disc(0, 0.63, 0, 3, 16, POOL);
    b.lathe(
      0,
      0.6,
      0,
      [
        [0.5, 0],
        [0.3, 1.2],
        [1.5, 1.7],
      ],
      10,
      MARBLE,
      { ink: 0.07, top: "#9fd2cd" }
    );
    b.lathe(
      0,
      2.3,
      0,
      [
        [0.25, 0],
        [0.18, 0.7],
        [0.7, 1],
      ],
      8,
      MARBLE,
      { ink: 0.06, top: "#c9e8e2" }
    );
    enclosure(b, 14.2, "#b9d3d6", PALETTE.coral, 0.45);
    [-1, 1].forEach((side) => {
      b.block(side * 6.4, 0, 12.2, 1.2, 1.2, 3, "#b9d3d6", { ink: 0.08 });
      b.block(side * 6.4, 3, 12.2, 1.6, 1.6, 0.6, PALETTE.coral, { ink: 0.07 }, 0.5, 0.5);
    });
    b.panel(0, 0, 3.2, 12.32, 12, 1.5, "#ffffff", atlas.names["kamla-park"]);
    b.block(0, 3.1, 12.1, 12.4, 0.3, 1.7, "#2f7f8a", { ink: 0.07 });
  },

  "chowk-bazaar": (b, atlas) => {
    const ochre = "#e0a451";
    b.disc(0, 0.05, 0, 13.7, 24, "#d7b083");
    b.block(0, 0, 7.6, 17, 3.6, 6.4, ochre, { ink: INK, top: "#c98a4a" });
    b.block(0, 6.4, 7.6, 7.4, 3.6, 2.6, ochre, { ink: INK, top: "#c98a4a" });
    [1, -1].forEach((face) => {
      b.within(0, 0, 7.6, face === 1 ? 0 : Math.PI, () => {
        b.arch(0, 0, 1.85, 6.4, 7.4, "#fbe9c4");
        b.arch(0, 0, 1.9, 5.2, 6.6, DARK);
        [-6, 6].forEach((x) => {
          b.arch(x, 0, 1.85, 3.6, 4.4, "#fbe9c4");
          b.arch(x, 0, 1.9, 2.7, 3.8, DARK);
          b.block(x, 4.6, 2.1, 2.8, 1, 0.9, "#2f7d73", { ink: 0.05 });
        });
        b.panel(0, 0, 7.2, 1.86, 6.4, 1.6, "#ffffff", atlas.names["chowk-bazaar"]);
      });
    });
    [-7.4, 7.4].forEach((x) => chhatri(b, x, 6.4, 7.6, 1.35, ochre, "#2f7d73"));
    chhatri(b, 0, 9, 7.6, 1.6, ochre, "#2f7d73");
    // Market canopies packed behind the gate.
    const spots = [
      [-10.5, 1.6],
      [-5.4, 0.6],
      [5.4, 0.6],
      [10.5, 1.6],
      [-8.2, -4.6],
      [-2.8, -5.2],
      [2.8, -5.2],
      [8.2, -4.6],
      [-3.4, -10.4],
      [3.4, -10.4],
    ];
    spots.forEach(([x, z], i) => {
      b.block(x, 0.3, z, 3.2, 1.8, 0.6, "#8a5a3c", { ink: 0.05 });
      b.panel(0, x, 0.35, z + 0.95, 3, 0.55, "#ffffff", atlas.goods[i % 3]);
      b.panel(2, -x, 0.35, -z + 0.95, 3, 0.55, "#ffffff", atlas.goods[(i + 1) % 3]);
      [-1.6, 1.6].forEach((u) => post(b, x + u, z, 2.4, "#5b4a3d", 0.12));
      const stripe = atlas.stripes[i % 5];
      b.awning(x, 2.9, z, 3.9, 1.7, 0.7, "#ffffff", stripe);
      b.within(x, 0, z, Math.PI, () => b.awning(0, 2.9, 0, 3.9, 1.7, 0.7, "#ffffff", stripe));
    });
  },

  "bharat-bhavan": (b, _atlas, tree) => {
    const brick = "#b5654a";
    const concrete = "#d8cfbd";
    b.disc(0, 0.05, 0, 19.5, 28, LAWN);
    // Terraces step up from the road to a planted roof.
    b.block(0, 0, 3.6, 27, 20, 1.2, brick, { ink: INK, top: "#dcc29a" });
    b.block(-2, 1.2, 0, 21, 12, 1.4, brick, { ink: INK, top: "#9bb163" });
    b.block(-4, 2.6, -2, 15, 7, 1.5, brick, { ink: INK, top: "#dcc29a" });
    steps(b, 2.6, 13.6, 7, 4, 1.2, concrete);
    // Sunken court.
    b.block(2.6, 1.21, 9.6, 8.4, 5, 0.12, "#7b5145", { ink: 0.05, top: "#8a5a4a" });
    b.block(2.6, 1.33, 9.6, 6.2, 3.2, 0.05, "#5e4038", { ink: 0, top: "#f0dcae" });
    // Light shells: cones with their tops sliced open to the sky.
    const cone = (x: number, y: number, z: number, r: number, h: number, yaw: number) => {
      b.lathe(
        x,
        y,
        z,
        [
          [r, 0],
          [r * 0.95, h * 0.25],
          [r * 0.42, h],
        ],
        12,
        concrete,
        { ink: 0.12, top: "#5e8f98" }
      );
      b.within(x, y, z, yaw, () => {
        b.quad(
          [-r * 0.36, h * 0.42, r * 0.84],
          [r * 0.36, h * 0.42, r * 0.84],
          [r * 0.24, h * 0.92, r * 0.52],
          [-r * 0.24, h * 0.92, r * 0.52],
          "#4d7f8f"
        );
      });
    };
    cone(-9.6, 1.2, 10, 2.5, 3.8, 0.3);
    cone(-4.6, 1.2, 10.6, 1.7, 2.7, 0);
    cone(10.6, 1.2, 8.6, 2.5, 4, -0.4);
    cone(-8.6, 4.1, -2, 2.4, 3.8, 0.2);
    cone(-2.6, 4.1, -2, 2.4, 3.8, -0.1);
    cone(10.8, 1.2, 1, 2, 3.2, -0.6);
    // Open-air theatre: rings of seats stepping down to a small stage.
    b.lathe(
      0,
      0,
      -13,
      [
        [6.4, 0],
        [6.4, 1.5],
        [5.4, 1.5],
        [5.4, 1.05],
        [4.3, 1.05],
        [4.3, 0.6],
        [3.2, 0.6],
        [3.2, 0.15],
      ],
      20,
      concrete,
      { ink: 0.08, top: "#c98a5a" }
    );
    [5.9, 4.85, 3.75].forEach((r, k) =>
      b.annulus(0, 1.52 - k * 0.45, -13, r - 0.42, r + 0.1, 20, brick)
    );
    tree("neem", 14.5, -9, 0.9);
    tree("neem", -14, -9, 1);
    tree("gulmohar", 9, -13, 0.8);
  },

  "tribal-museum": (b, atlas, tree) => {
    const earth = "#c4633f";
    const roofs = ["#a8452f", "#c98a35", "#8d3b2c", "#b9632f"];
    b.disc(0, 0.05, 0, 21.4, 28, "#c9a273");
    b.disc(0, 0.07, 10, 10, 20, "#ddb988");
    // Overlapping mono-pitch roofs at different heights, on splayed posts.
    const pavilion = (
      x: number,
      z: number,
      w: number,
      d: number,
      h: number,
      yaw: number,
      roof: string
    ) =>
      b.within(x, 0, z, yaw, () => {
        b.block(0, 0, 0, w - 2, d - 2.4, h, earth, { ink: INK });
        b.panel(0, 0, 0.4, d / 2 - 1.17, w - 2.4, 2, "#ffffff", atlas.patterns.mural);
        const lift = 1.7;
        const f = d / 2;
        b.quad(
          [-w / 2, h + 0.4, f],
          [w / 2, h + 0.4, f],
          [w / 2, h + 0.4 + lift, -f],
          [-w / 2, h + 0.4 + lift, -f],
          roof,
          atlas.patterns.tiles
        );
        b.inkSheet(
          [-w / 2 - 0.14, h + 0.22, f + 0.16],
          [w / 2 + 0.14, h + 0.22, f + 0.16],
          [w / 2 + 0.14, h + 0.24 + lift, -f - 0.14],
          [-w / 2 - 0.14, h + 0.24 + lift, -f - 0.14]
        );
        b.panel(0, 0, h - 0.1, f, w, 0.5, shade(roof, 0.7));
        for (let k = 0; k <= 4; k += 1)
          post(b, (k / 4 - 0.5) * (w - 0.8), f - 0.5, h + 0.3, "#5a3a2c", 0.26);
      });
    pavilion(-9.6, 8.4, 13, 8, 3.6, 0.14, roofs[0]);
    pavilion(1, -3.5, 17, 9, 5.8, -0.06, roofs[1]);
    pavilion(9.6, 8.4, 12, 7.5, 4.2, -0.2, roofs[2]);
    pavilion(-13, -5.5, 9.5, 7.5, 4.4, 0.4, roofs[3]);
    // Painted totems in the forecourt.
    [
      [-2.6, 17.4],
      [0, 14.6],
      [2.6, 17.4],
    ].forEach(([x, z], i) => {
      b.lathe(
        x,
        0,
        z,
        [
          [0.4, 0],
          [0.4, 3],
        ],
        8,
        ["#1f5f62", "#7a2f3d", "#c97a24"][i],
        { ink: 0.07 }
      );
      [0.6, 1.4, 2.2].forEach((y) =>
        b.lathe(
          x,
          y,
          z,
          [
            [0.46, 0],
            [0.46, 0.3],
          ],
          8,
          "#f3e2bd",
          { ink: 0 }
        )
      );
      b.blob(x, 3.3, z, 0.55, 0.5, 0.55, PALETTE.mustard, { ink: 0.06 });
    });
    b.block(-9, 0, 16, 9, 0.5, 1.3, "#d98a7a", { ink: 0.07 });
    b.block(9, 0, 16, 9, 0.5, 1.3, "#d98a7a", { ink: 0.07 });
    b.panel(0, -9, 0.15, 16.28, 8.6, 1, "#ffffff", atlas.patterns.mural);
    b.panel(0, 9, 0.15, 16.28, 8.6, 1, "#ffffff", atlas.patterns.mural);
    tree("neem", 0, 5, 0.9);
    tree("neem", 15, -8, 0.9);
    tree("neem", -6, -15, 1);
  },

  "manav-sangrahalaya": (b, atlas, tree) => {
    b.disc(0, 0.05, 0, 21.4, 28, "#a7a262");
    b.disc(0, 0.07, 7, 12, 22, "#d2a878");
    // Round mud huts under conical thatch, around a shared yard.
    const hut = (x: number, z: number, r: number, wall: string, yaw: number) => {
      b.lathe(
        x,
        0,
        z,
        [
          [r, 0],
          [r, 2.1],
        ],
        12,
        wall,
        { ink: INK }
      );
      b.lathe(
        x,
        0.55,
        z,
        [
          [r + 0.03, 0],
          [r + 0.03, 0.35],
        ],
        12,
        "#f6ead0",
        { ink: 0 }
      );
      b.within(x, 0, z, yaw, () => b.panel(0, 0, 0, r + 0.02, 1.1, 1.7, DARK));
      b.lathe(
        x,
        1.8,
        z,
        [
          [r * 1.42, 0],
          [r * 0.98, r * 0.62],
          [r * 0.5, r * 1.2],
          [0.08, r * 1.72],
        ],
        12,
        "#d6ab5c",
        { ink: 0.12 }
      );
      b.lathe(
        x,
        1.8 + r * 1.12,
        z,
        [
          [r * 0.6, 0],
          [r * 0.52, 0.18],
        ],
        12,
        "#a87b3c",
        { ink: 0 }
      );
    };
    hut(-9, 11.5, 2.9, "#c4633f", 0.8);
    hut(-13.5, 4.6, 2.3, "#e5c79a", 0.4);
    hut(9.6, 12, 2.7, "#a8553c", -0.7);
    hut(-5, 3, 2.4, "#e5c79a", 0.5);
    // Long house on stilts with a saddle roof.
    b.within(9.5, 0, 3.6, -0.35, () => {
      [-4, 0, 4].forEach((x) => [-1.4, 1.4].forEach((z) => post(b, x, z, 1.5, "#5a3f30", 0.3)));
      b.block(0, 1.5, 0, 9.4, 3.6, 1.9, "#9a6a42", { ink: INK });
      b.block(0, 3.4, 0, 11, 5, 3, "#c79a4f", { ink: 0.12 }, 12, 0.3);
    });
    // Rock shelter with ochre paintings.
    b.lathe(
      -13,
      0,
      -9.5,
      [
        [5.2, 0],
        [4.8, 1.8],
      ],
      9,
      "#a98062",
      { ink: INK, flat: true, top: "#93a35c" }
    );
    b.lathe(
      -13.4,
      1.8,
      -10,
      [
        [4, 0],
        [4.5, 1.9],
      ],
      9,
      "#bd9472",
      { ink: INK, flat: true, top: "#a7a262", yaw: 0.4 }
    );
    b.within(-13, 0, -9.5, 0.7, () =>
      b.panel(0, 0, 0.3, 4.98, 4, 1.2, "#e2b48a", atlas.patterns.mural)
    );
    b.blob(14.6, 0.3, 8, 1.6, 1, 1.3, "#a98062", { ink: 0.08, detail: 0 });
    [-1, 1].forEach((side) => {
      b.lathe(
        side * 3.2,
        0,
        17.6,
        [
          [0.36, 0],
          [0.32, 4],
        ],
        7,
        "#7a4a34",
        { ink: 0.07 }
      );
      b.block(side * 3.2, 3.2, 17.6, 1.3, 0.4, 0.5, PALETTE.mustard, { ink: 0.05 });
    });
    b.block(0, 4, 17.6, 8.6, 0.5, 0.5, "#7a4a34", { ink: 0.07 });
    tree("neem", 2.4, 9, 0.85);
    tree("neem", -17, -1, 1);
    tree("neem", 16.5, -4, 0.95);
    tree("neem", 0, -15, 1.1);
  },

  "van-vihar": (b, atlas, tree) => {
    const stone = "#b39a78";
    b.disc(0, 0.05, 0, 17.5, 26, "#7f9a50");
    b.mat(0, 0.08, 4, 7, 26, "#c9a273");
    b.within(0, 0, 2.6, 0, () => {
      [-1, 1].forEach((side) => {
        b.block(side * 5.4, 0, 9, 2.4, 2.4, 4.4, stone, { ink: INK }, 1.9, 1.9);
        b.block(side * 5.4, 1.2, 9, 2.5, 2.5, 0.3, shade(stone, 0.7), { ink: 0 });
        // Bamboo fence running off into the trees.
        b.within(side * 10.2, 0, 8, side * 0.32, () => {
          for (let k = -3; k <= 3; k += 1) post(b, k * 1.05, 0, 1.7, "#a88a4c", 0.18);
          b.block(0, 0.5, 0, 7, 0.12, 0.14, "#8c703a", { ink: 0.04 });
          b.block(0, 1.2, 0, 7, 0.12, 0.14, "#8c703a", { ink: 0.04 });
        });
        tree("neem", side * 12, 2, 1.15);
        tree("neem", side * 8, -6, 1.1);
        tree("neem", side * 13, -7, 1);
        tree("neem", side * 5, -13, 1.1);
        // Deer cut-outs grazing by the drive.
        b.within(side * 5.6, 0, 1.4, side * 0.9, () => {
          const hide = "#b5713f";
          b.block(0, 0.9, 0, 1.5, 0.5, 0.65, hide, { ink: 0.06, top: "#d9a064" });
          [-0.55, 0.55].forEach((x) =>
            [-0.15, 0.15].forEach((z) => b.block(x, 0, z, 0.12, 0.12, 0.95, hide, { ink: 0.03 }))
          );
          b.block(0.85, 1.35, 0, 0.3, 0.3, 0.75, hide, { ink: 0.05 });
          b.block(1.05, 2, 0, 0.6, 0.3, 0.32, hide, { ink: 0.05 });
          b.block(0.85, 2.3, 0, 0.1, 0.7, 0.5, "#6b4a30", { ink: 0.03 }, 0.1, 1);
        });
      });
      // Gate beam under a wide green pitched roof.
      b.block(0, 4.4, 9, 14.6, 3, 0.5, "#6b4a30", { ink: 0.07 });
      b.block(0, 4.9, 9, 16, 4.6, 2.1, "#4f7a45", { ink: 0.12 }, 13, 0.3);
      b.block(0, 3, 10.6, 7, 0.2, 1.5, "#4f7a45", { ink: 0.06 });
      b.panel(0, 0, 3.05, 10.75, 6.6, 1.4, "#ffffff", atlas.names["van-vihar"]);
      for (let k = 0; k < 6; k += 1) {
        b.block(-3.2 + k * 1.25, 1, 11.4, 1.25, 0.18, 0.2, k % 2 ? MARBLE : PALETTE.coral, {
          ink: 0.03,
        });
      }
    });
    // Watchtower.
    b.within(-6.5, 0, -2.5, 0.2, () => {
      [-1, 1].forEach((x) => [-1, 1].forEach((z) => post(b, x * 1.1, z * 1.1, 6, "#6b4a30", 0.24)));
      b.block(0, 4.2, 0, 3.2, 3.2, 1.2, "#a88a4c", { ink: 0.07 });
      b.block(0, 6, 0, 3.8, 3.8, 1.5, "#4f7a45", { ink: 0.09 }, 0.2, 0.2);
    });
  },

  "new-market": (b, atlas, tree) => {
    b.disc(0, 0.05, 0, 16.6, 26, "#dccdb0");
    b.annulus(0, 0.08, 1, 3, 3.5, 24, "#b7a88c");
    const row = (
      x: number,
      z: number,
      w: number,
      d: number,
      yaw: number,
      wall: string,
      first: number
    ) =>
      b.within(x, 0, z, yaw, () => {
        b.block(0, 0, 0, w, d, 5, wall, { ink: INK, top: "#c9cfca" });
        const bays = Math.round(w / 3.4);
        for (let k = 0; k < bays; k += 1) {
          const u = ((k + 0.5) / bays - 0.5) * w;
          b.panel(
            0,
            u,
            0.1,
            d / 2 + 0.03,
            w / bays - 0.4,
            2.2,
            "#ffffff",
            atlas.goods[(k + first) % 3]
          );
          b.panel(
            0,
            u,
            3.2,
            d / 2 + 0.05,
            w / bays - 0.2,
            1.1,
            "#ffffff",
            atlas.shops[(first * 3 + k) % atlas.shops.length]
          );
          b.awning(
            u,
            3,
            d / 2,
            w / bays - 0.1,
            1.7,
            0.6,
            "#ffffff",
            atlas.stripes[(k + first) % 5]
          );
        }
        for (let k = -1; k <= 1; k += 1)
          b.block(k * w * 0.3, 5, -0.6, 1.3, 1.1, 0.8, "#eceae2", { ink: 0.05 });
      });
    row(0, -7, 24, 6, 0, "#efe0c0", 0);
    row(-7.3, 7.6, 9, 5.4, 0, "#e8b79a", 1);
    row(7.3, 7.6, 9, 5.4, 0, "#bcd3d0", 2);
    // Clock pylon in the plaza.
    b.block(0, 0, 13, 4.4, 4.4, 0.7, "#c95f45", { ink: 0.08, top: "#f0e4cb" });
    b.block(0, 0.7, 13, 2, 2, 4.6, "#f0e4cb", { ink: INK }, 1.7, 1.7);
    b.block(0, 5.3, 13, 2.6, 2.6, 2.2, "#c95f45", { ink: INK });
    for (let face = 0; face < 4; face += 1) {
      b.within(0, 5.4, 13, (face * Math.PI) / 2, () => {
        b.panel(0, 0, 0.15, 1.33, 1.8, 1.8, MARBLE);
        b.panel(0, 0, 0.95, 1.36, 0.14, 0.8, PALETTE.ink);
        b.panel(0, 0.26, 0.95, 1.36, 0.6, 0.14, PALETTE.ink);
      });
    }
    b.block(0, 7.5, 13, 3.2, 3.2, 1.3, "#2f7d73", { ink: 0.09 }, 0.2, 0.2);
    [-1, 1].forEach((side) => {
      b.block(side * 6.6, 0, 13.6, 3.6, 1.5, 0.6, "#c95f45", { ink: 0.06, top: "#7c9a5a" });
      tree("gulmohar", side * 6.6, 13.6, 0.6, 0.5);
    });
  },

  "birla-mandir": (b, _atlas, tree) => {
    const cream = "#f2d9ae";
    const rust = "#c4573a";
    b.disc(0, 0.05, 0, 17.5, 26, LAWN);
    /** Curvilinear spire: ribbed square plan, ringed stone and gold finial. */
    const spire = (x: number, y: number, z: number, r: number, h: number) => {
      b.block(x, y, z, r * 1.75, r * 1.75, h * 0.24, cream, { ink: INK });
      const curve: [number, number][] = [
        [1, 0],
        [0.98, 0.2],
        [0.9, 0.42],
        [0.74, 0.65],
        [0.52, 0.84],
        [0.34, 0.95],
      ];
      const profile = curve.map(([a, t]) => [a * r, t * h * 0.76] as [number, number]);
      b.lathe(
        x,
        y + h * 0.24,
        z,
        profile.map(([a, t]) => [a * 1.18, t]),
        4,
        cream,
        { ink: INK, flat: true, yaw: Math.PI / 4 }
      );
      b.lathe(
        x,
        y + h * 0.24,
        z,
        profile.map(([a, t]) => [a * 0.96, t * 1.01]),
        4,
        rust,
        { ink: 0.06, flat: true }
      );
      b.lathe(
        x,
        y + h * 0.95,
        z,
        [
          [r * 0.34, 0],
          [r * 0.5, r * 0.14],
          [r * 0.34, r * 0.3],
        ],
        12,
        rust,
        { ink: 0.07 }
      );
      b.lathe(
        x,
        y + h * 0.95 + r * 0.3,
        z,
        [
          [r * 0.16, 0],
          [r * 0.2, r * 0.18],
          [0.02, r * 0.6],
        ],
        8,
        GOLD,
        { ink: 0.05 }
      );
    };
    b.mat(0, 0.09, 14.4, 6, 5, "#e8cfa4");
    b.within(0, 0, 3.3, 0, () => {
      b.block(0, 0, -1.5, 23, 21, 1.5, rust, { ink: INK, top: "#efd9b4" });
      steps(b, 0, 9, 9, 5, 1.5, "#e8cfa4");
      spire(0, 1.5, -5, 4.1, 14.5);
      [-1, 1].forEach((side) => {
        spire(side * 7.6, 1.5, -7, 2.2, 8);
        spire(side * 8.6, 1.5, 5.6, 1.6, 6);
        tree("palm", side * 13.6, 9.5, 0.85);
      });
    });
    b.within(0, 0, 3.3, 0, () => {
      // Pillared hall under a stepped pyramid.
      b.block(0, 1.5, 2.6, 12, 8, 0.4, rust, { ink: 0.06 });
      b.block(0, 1.9, 2.2, 9, 6, 3.2, "#8c5340", { ink: 0 });
      for (let k = 0; k < 5; k += 1) {
        [-0.9, 6].forEach((z) => post(b, (k - 2) * 2.6, z, 3.3, cream, 0.55, 1.9));
      }
      [
        [13, 9, 0.7],
        [10.4, 7, 0.8],
        [7.6, 5, 0.8],
        [4.6, 3, 0.8],
      ].forEach(([w, d, h], k) => {
        b.block(
          0,
          5.2 + k * 0.78,
          2.6,
          w,
          d,
          h,
          k % 2 ? rust : cream,
          { ink: 0.08 },
          w - 0.9,
          d - 0.9
        );
      });
      b.lathe(
        0,
        8.3,
        2.6,
        [
          [0.7, 0],
          [0.9, 0.3],
          [0.05, 1.3],
        ],
        8,
        GOLD,
        { ink: 0.06 }
      );
      // Saffron pennant.
      b.block(1.9, 14.4, -5, 0.1, 0.1, 3, "#6b4a30", { ink: 0.03 });
      b.block(2.8, 16.3, -5, 1.7, 0.08, 0.9, "#ee8a2c", { ink: 0.05 });
    });
  },

  "shaurya-smarak": (b, _atlas, tree) => {
    const granite = "#4b4a50";
    b.disc(0, 0.05, 0, 19.5, 32, LAWN);
    b.disc(0, 0.08, 4, 14.4, 32, "#e3d8c4");
    b.within(0, 0, 8.6, 0, () => {
      // Reflecting ring around a tall banded pillar.
      b.lathe(
        0,
        0,
        0,
        [
          [7.6, 0],
          [7.6, 0.5],
        ],
        28,
        MARBLE,
        { ink: 0.08, top: MARBLE }
      );
      b.annulus(0, 0.54, 0, 3.6, 7.1, 28, POOL);
      b.lathe(
        0,
        0.5,
        0,
        [
          [3.4, 0],
          [3.1, 0.7],
        ],
        20,
        granite,
        { ink: 0.08 }
      );
      b.lathe(
        0,
        1.2,
        0,
        [
          [1.5, 0],
          [1.35, 5],
        ],
        8,
        granite,
        { ink: 0.12, flat: true }
      );
      b.lathe(
        0,
        6.2,
        0,
        [
          [1.35, 0],
          [1.2, 5],
        ],
        8,
        MARBLE,
        { ink: 0.12, flat: true }
      );
      b.lathe(
        0,
        11.2,
        0,
        [
          [1.2, 0],
          [1.05, 4.6],
        ],
        8,
        "#a43b34",
        { ink: 0.12, flat: true }
      );
      b.lathe(
        0,
        15.8,
        0,
        [
          [1.5, 0],
          [1.5, 0.4],
          [0.05, 2],
        ],
        8,
        GOLD,
        { ink: 0.08, flat: true }
      );
    });
    // Arc of dark name walls and three grass-covered galleries behind.
    for (let k = 0; k < 9; k += 1) {
      const a = Math.PI + ((k - 4) / 4) * 1.35;
      b.within(Math.sin(a) * 11.4, 0, 6 + Math.cos(a) * 11.4, a + Math.PI, () => {
        b.block(0, 0, 0, 2.7, 0.5, 2.6, granite, { ink: 0.08 });
        b.panel(0, 0, 0.5, 0.28, 2.1, 1.5, "#77767d");
        b.block(0, 2.6, 0, 2.9, 0.7, 0.2, "#a43b34", { ink: 0.04 });
      });
    }
    [
      [-12.5, -7],
      [0, -13],
      [12.5, -7],
    ].forEach(([x, z]) => {
      b.lathe(
        x,
        0,
        z,
        [
          [3.6, 0],
          [3.2, 1.2],
          [1.9, 2.3],
          [0.9, 2.6],
        ],
        14,
        "#8fae58",
        { ink: INK, smooth: true }
      );
      b.lathe(
        x,
        2.5,
        z,
        [
          [0.9, 0],
          [0.9, 0.5],
        ],
        10,
        MARBLE,
        { ink: 0.06, top: "#6fa6ad" }
      );
    });
    [-1, 1].forEach((side) => {
      for (let k = 0; k < 3; k += 1) {
        b.block(side * (9 + k * 1.5), 0, 14 - k * 2.6, 0.5, 0.5, 1, granite, {
          ink: 0.06,
          top: "#ffe3a0",
        });
      }
      tree("palm", side * 15.6, 4, 0.8);
      tree("palm", side * 6, -16, 0.8);
    });
  },

  "rani-kamlapati-station": (b, atlas) => {
    const steel = "#eef1ee";
    const blue = "#2f6f96";
    b.disc(0, 0.05, 0, 25.6, 32, "#cbc7bc");
    b.within(0, 0, 8, 0, () => {
      // Glass concourse under three white vaults.
      b.block(0, 0, 1, 38, 11, 6.6, "#5b8ea6", { ink: 0.12, top: "#c9d3d2" });
      for (let k = 0; k < 9; k += 1) {
        b.panel(0, (k - 4) * 4.2, 0.2, 6.55, 3.9, 6, "#ffffff", atlas.patterns.glass);
      }
      [-13, 0, 13].forEach((x, k) => {
        const h = k === 1 ? 4.4 : 3;
        vault(b, x, 6.6, 1.5, 12.9, 14, h, steel, atlas.patterns.slabs);
        b.within(x, 6.6, 8.4, 0, () => {
          const w = 12.2;
          b.panel(0, 0, 0, 0, w * 0.86, h * 0.5, blue);
          b.panel(0, 0, h * 0.5, 0, w * 0.6, h * 0.32, blue);
        });
        [-5.9, 5.9].forEach((u) => b.block(x + u, 0, 8, 0.5, 0.5, 7, steel, { ink: 0.07 }));
      });
      b.block(0, 4.6, 8.9, 15, 0.4, 2.4, blue, { ink: 0.08 });
      b.panel(0, 0, 4.7, 9.13, 7, 2.2, "#ffffff", atlas.names["rani-kamlapati-station"]);
      // Platforms, canopies and a waiting train behind.
      b.block(0, 0, -8, 42, 4, 0.9, "#d8cfbd", { ink: 0.07 });
      b.block(0, 0, -18.4, 32, 3.4, 0.9, "#d8cfbd", { ink: 0.07 });
      b.mat(0, 0.06, -13, 43, 5.6, "#7f7669");
      for (let k = -14; k <= 14; k += 1) b.mat(k * 1.45, 0.09, -13, 0.42, 5, "#54423a");
      [-14.6, -13.4, -11.8, -10.8].forEach((z) => b.mat(0, 0.12, z, 43, 0.16, "#b9bcc0"));
      for (let k = -2; k <= 2; k += 1) post(b, k * 8.6, -8, 4.2, blue, 0.4, 0);
      b.block(0, 4.2, -8, 40, 4.6, 0.3, steel, { ink: 0.08 }, 40, 3.8);
      b.block(0, 4.2, -18.6, 30, 3.6, 0.3, steel, { ink: 0.08 }, 30, 3);
      for (let k = -1; k <= 1; k += 2) post(b, k * 10, -18.6, 4.2, blue, 0.4, 0);
      for (let k = 0; k < 3; k += 1) {
        const x = (k - 1) * 11.4;
        b.block(x, 0.5, -13.9, 11, 2.7, 2.9, k === 2 ? "#df604f" : "#2f6f96", {
          ink: INK,
          top: "#e9e6da",
        });
        b.block(x, 3.4, -13.9, 10.4, 1.6, 0.35, "#c9cdca", { ink: 0.04 });
        for (let n = -2; n <= 2; n += 1) {
          b.panel(0, x + n * 2, 1.9, -12.52, 1.4, 0.9, "#ffffff", atlas.patterns.slider);
        }
        b.panel(0, x, 1.2, -12.52, 11, 0.35, "#f5ecd7");
      }
    });
  },

  "db-mall": (b, atlas, tree) => {
    const wall = "#efe6d3";
    const accent = "#c95038";
    b.disc(0, 0.05, 0, 20.6, 28, "#cfc8b8");
    b.within(0, 0, 6, 0, () => {
      b.block(-2, 0, -4.5, 29, 19, 10, wall, { ink: 0.12, top: "#c4c9c6" });
      b.block(-6, 10, -7, 14, 10, 2.4, "#c9b79a", { ink: INK, top: "#dfe0da" });
      // Glazed drum at the corner, taller than everything around it.
      b.lathe(
        9.5,
        0,
        4,
        [
          [6, 0],
          [6, 11.6],
        ],
        18,
        "#5f98a8",
        { ink: 0.12, top: "#3f6f80" }
      );
      [2.8, 5.6, 8.4].forEach((y) =>
        b.lathe(
          9.5,
          y,
          4,
          [
            [6.08, 0],
            [6.08, 0.4],
          ],
          18,
          MARBLE,
          { ink: 0 }
        )
      );
      b.lathe(
        9.5,
        11.6,
        4,
        [
          [6.8, 0],
          [6.8, 0.8],
        ],
        18,
        accent,
        { ink: INK, top: "#e9e2d2" }
      );
      b.lathe(
        9.5,
        12.4,
        4,
        [
          [4.6, 0],
          [3.2, 1.3],
          [0.3, 1.9],
        ],
        16,
        "#8cc3c8",
        { ink: 0.09, smooth: true }
      );
      // Colour panels and posters along the front.
      b.block(-6.5, 0, 5.3, 18, 0.9, 10.8, accent, { ink: INK });
      b.panel(0, -11.2, 5.4, 5.8, 7.6, 3.6, "#ffffff", atlas.billboards[0]);
      b.panel(0, -2.6, 5.4, 5.8, 7.6, 3.6, "#ffffff", atlas.billboards[3]);
      for (let k = 0; k < 4; k += 1) {
        b.panel(0, -13 + k * 4.3, 0.1, 5.8, 3.9, 3.6, "#ffffff", atlas.patterns.glass);
      }
      b.block(-5.6, 3.9, 7, 16, 3.2, 0.4, MARBLE, { ink: 0.08 });
      [-13, -5.6, 1.8].forEach((x) => post(b, x, 8.2, 3.9, "#5f6b75", 0.4));
      for (let face = 1; face < 4; face += 1) {
        b.within(-2, 0, -4.5, (face * Math.PI) / 2, () => {
          const out = (face % 2 ? 14.5 : 9.5) + 0.04;
          [-6, 0, 6].forEach((u) => b.panel(0, u, 6, out, 4.6, 2, "#ffffff", atlas.patterns.band));
          b.panel(0, 0, 4.2, out, face % 2 ? 19 : 29, 0.7, accent);
        });
      }
      // Rooftop plant.
      [
        [-12, -11],
        [-12, -7],
        [3.5, -11],
        [3.5, -7.5],
      ].forEach(([x, z]) => {
        b.block(x, 10, z, 2.4, 2.2, 1.3, "#e6e8e2", { ink: 0.06 });
        b.disc(x, 11.33, z, 0.8, 10, "#5a6064");
      });
      b.panel(0, -6, 10.3, -1.96, 13, 1.7, "#ffffff", atlas.patterns.band);
    });
    [-1, 1].forEach((side) => tree("palm", side * 16, -6, 0.75));
  },
};

/** Original low-poly stand-ins, recognisable by outline and colour. Front faces +Z. */
export const drawLandmark = (b: Batch, landmark: WorldLandmark, atlas: Atlas, tree: Tree) =>
  DRAW[landmark.id]?.(b, atlas, tree);
