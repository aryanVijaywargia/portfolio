import type { WorldLandmark } from "lib/boring/map/world-types";

import { PALETTE } from "../materials";
import type { Atlas } from "./atlas";
import { type Batch, FINISH, shade, type Tint } from "./batch";
import type { PlantKind } from "./plants";

type Tree = (kind: PlantKind, x: number, z: number, scale?: number, y?: number) => void;
type Draw = (b: Batch, atlas: Atlas, tree: Tree) => void;

const GOLD = "#b98c3a";
const MARBLE = "#d8cfbd";
const DARK = "#2b2120";
const LAWN = "#6d7743";
const POOL = "#3d6a6c";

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
    shade(tint, 0.86)
  );
  b.lathe(
    x,
    y + r * 0.34,
    z,
    ONION.map(([a, h]) => [a * r, h * r] as [number, number]),
    16,
    tint,
    {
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
    tip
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
    { flat: true }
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
      { flat: true }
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
    { flat: true }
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
    b.block(x, 0, z + (count - k) * 0.6 - 0.3, w, 0.62, rise * ((k + 1) / count), tint);
  }
};

/** Open pavilion on four posts. */
const chhatri = (b: Batch, x: number, y: number, z: number, r: number, tint: Tint, cap: Tint) => {
  [-1, 1].forEach((u) =>
    [-1, 1].forEach((v) => b.block(x + u * r * 0.7, y, z + v * r * 0.7, 0.22, 0.22, r * 1.2, tint))
  );
  b.block(x, y + r * 1.2, z, r * 2.1, r * 2.1, 0.2, tint);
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
    { smooth: true }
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
    GOLD
  );
};

/** Low boundary wall around the grounds, open at the front. */
const enclosure = (b: Batch, r: number, tint: Tint, cap: Tint, opening = 0.5) => {
  const parts = 20;
  for (let k = 0; k < parts; k += 1) {
    const a = ((k + 0.5) / parts) * Math.PI * 2;
    if (Math.min(a, Math.PI * 2 - a) < opening) continue;
    const long = 2 * r * Math.sin(Math.PI / parts) + 0.12;
    b.within(Math.sin(a) * r, 0, Math.cos(a) * r, a, () => {
      b.block(0, 0, 0, long, 0.35, 0.8, tint);
      b.block(0, 0.8, 0, long, 0.5, 0.12, cap);
    });
  }
};

const DRAW: Record<string, Draw> = {
  "gohar-mahal": (b, atlas) => {
    const wall = "#c9a878";
    const wood = "#5e3a28";
    b.disc(0, 0.05, 0, 13.6, 24, "#a08c70");
    // Four wings around an open court.
    b.block(0, 0, 6, 20, 4.4, 5.6, wall, { top: "#a58d6c" });
    b.block(0, 0, -6, 20, 4.4, 7.6, wall, { top: "#a58d6c" });
    [-1, 1].forEach((side) => {
      b.block(side * 7.8, 0, 0, 4.4, 7.8, 6.4, wall, { top: "#a58d6c" });
      chhatri(b, side * 8.4, 5.6, 6.4, 1.15, wall, "#d8cfbd");
      chhatri(b, side * 8.4, 7.6, -6.4, 1.25, wall, "#d8cfbd");
      b.within(side * 10.02, 0, 0, (side * Math.PI) / 2, () => {
        arcade(b, 0, 0.6, 0.02, 4, 2.2, 2, "#ddcfb0");
        arcade(b, 0, 3.7, 0.02, 4, 2.2, 1.7, "#ddcfb0");
      });
    });
    b.mat(0, 0.1, 0, 11, 7.6, "#94694c");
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
      { top: POOL }
    );
    arcade(b, 0, 3.4, 8.24, 7, 2.6, 1.7, "#ddcfb0");
    arcade(b, -6.2, 0.1, 8.24, 3, 2.4, 2.4, "#ddcfb0");
    arcade(b, 6.2, 0.1, 8.24, 3, 2.4, 2.4, "#ddcfb0");
    // Timber balcony on brackets over a tall doorway.
    b.block(0, 0, 8.4, 4.6, 1, 4, wall);
    b.arch(0, 0, 8.94, 3.4, 3.7, "#ddcfb0");
    b.arch(0, 0, 8.98, 2.5, 3.1, wood);
    b.block(0, 3.9, 8.9, 5.6, 1.6, 0.3, wood);
    b.panel(0, 0, 4.2, 9.72, 5.6, 0.8, wood, atlas.patterns.jali);
    b.block(0, 6, 8.8, 6, 1.9, 0.5, wood, {}, 5, 0.6);
    [-7, 7].forEach((x) => b.block(x, 3.3, 8.7, 3, 1, 0.22, wood));
    b.block(0, 5.6, 8.1, 20, 0.35, 0.5, wood);
    b.block(0, 7.6, -3.95, 20, 0.35, 0.5, wood);
    [-1, 1].forEach((side) => b.block(side * 5.75, 6.4, 0, 0.35, 7.4, 0.45, wood));
    arcade(b, 0, 0.3, -3.77, 4, 2.6, 2.6, "#ddcfb0");
    arcade(b, 0, 4.2, -3.77, 4, 2.6, 2.1, "#ddcfb0");
    // Tiled ridge over the rear hall.
    b.block(0, 7.6, -6.3, 13, 3.4, 1.5, "#8a4d38", {}, 11.6, 0.3);
  },

  "moti-masjid": (b) => {
    const red = "#864236";
    b.disc(0, 0.05, 0, 14.6, 24, "#a5907a");
    b.block(0, 0, -1, 21, 17, 1.1, red, { top: "#bcae95" });
    steps(b, 0, 7.5, 7, 4, 1.1, "#a88c70");
    b.block(0, 1.1, 2.6, 17, 6.4, 5.4, MARBLE, { top: "#b9ae9b" });
    arcade(b, 0, 1.2, 5.84, 5, 3.2, 3.6, "#b8a481");
    [-1, 1].forEach((side) => {
      onion(b, side * 5.2, 6.5, 2.6, 1.9, MARBLE);
      minaret(b, side * 9.6, 6.2, 0.95, 11.5, red, MARBLE, MARBLE);
      b.block(side * 9.6, 1.1, -4.6, 1.5, 7.6, 2.6, red, { top: "#955242" });
      b.within(side * 8.82, 1.1, -4.6, (-side * Math.PI) / 2, () =>
        arcade(b, 0, 0, 0.02, 3, 2.3, 1.9, MARBLE)
      );
      onion(b, side * 9.6, 3.7, -8, 0.7, MARBLE);
    });
    onion(b, 0, 6.5, 2.6, 2.7, MARBLE);
    b.block(0, 1.1, -5, 5, 3.6, 0.25, MARBLE, { top: POOL });
  },

  "kamla-park": (b, atlas, tree) => {
    b.disc(0, 0.04, 0, 14.6, 28, "#a4947a");
    [0, 1, 2, 3].forEach((q) => {
      b.within(0, 0, 0, (q * Math.PI) / 2 + Math.PI / 4, () => {
        // Quarter lawns with clipped hedges and flower beds.
        b.block(0, 0.04, 7.6, 8, 5.6, 0.14, LAWN, {}, 6.4, 5.2);
        b.block(0, 0.1, 11.2, 7, 0.7, 0.65, PALETTE.leaf);
        b.block(0, 0.1, 6, 3.4, 1.3, 0.35, q % 2 ? PALETTE.coral : PALETTE.mustard);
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
      { top: MARBLE }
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
      { top: "#567f80" }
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
      { top: "#6d9391" }
    );
    enclosure(b, 14.2, "#a9b4b2", PALETTE.coral, 0.45);
    [-1, 1].forEach((side) => {
      b.block(side * 6.4, 0, 12.2, 1.2, 1.2, 3, "#a9b4b2");
      b.block(side * 6.4, 3, 12.2, 1.6, 1.6, 0.6, PALETTE.coral, {}, 0.5, 0.5);
    });
    b.panel(0, 0, 3.2, 12.32, 12, 1.5, "#ffffff", atlas.names["kamla-park"]);
    b.block(0, 3.1, 12.1, 12.4, 0.3, 1.7, "#2b5a62");
  },
};

/** Original low-poly stand-ins, recognisable by outline and colour. Front faces +Z. */
export const drawLandmark = (b: Batch, landmark: WorldLandmark, atlas: Atlas, tree: Tree) =>
  DRAW[landmark.id]?.(b, atlas, tree);
