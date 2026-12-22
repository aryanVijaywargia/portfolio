import type { DistrictId } from "lib/boring/map/types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { Building } from "lib/boring/world/buildings";

import type { Atlas } from "./atlas";
import { type Batch, mix, shade, type Tint } from "./batch";

type Scheme = { walls: string[]; trims: string[]; roofs: string[]; doors: string[] };

const SCHEMES: Record<DistrictId, Scheme> = {
  "old-city": {
    walls: ["#e8c98f", "#d99a72", "#8fb8a8", "#e2b1a0", "#d8b15c", "#c98163", "#e9d9b4", "#93a9b8"],
    trims: ["#f6e7c4", "#7c3f33", "#3f7a72", "#efd9a6"],
    roofs: ["#b5694a", "#c58a5a", "#a9785a", "#cfa878", "#97695a"],
    doors: ["#2f7d73", "#3c6499", "#8f3f36", "#5d7f3c", "#7a5330"],
  },
  lakefront: {
    walls: ["#f3e8d2", "#dfe7e2", "#f0d9b8", "#c9dbe0", "#f1cdb6"],
    trims: ["#ffffff", "#4f8b96", "#d9795c"],
    roofs: ["#cf6f4e", "#c9dcdc", "#d98b62", "#e3d6bb"],
    doors: ["#3b7f8c", "#8a5637", "#d0643f"],
  },
  "shyamla-hills": {
    walls: ["#d9b98c", "#c79a72", "#e5d5b0", "#b9a27e", "#cbb79a"],
    trims: ["#8a4b34", "#f0e2c3", "#6e7a48"],
    roofs: ["#a4523a", "#8f5a42", "#7f7f58", "#b46b48"],
    doors: ["#5b4030", "#4f6a45", "#7f3f2d"],
  },
  "new-bhopal": {
    walls: ["#e6e2d8", "#cfd3d1", "#f0e4cb", "#b9c4c9", "#e3c6ab", "#d5cdbf"],
    trims: ["#4d7f8f", "#e2a13b", "#c95f45", "#5f6b75", "#7e9560"],
    roofs: ["#b8bcb8", "#d6d2c6", "#a3adb0", "#c4b9a6", "#dfe3df"],
    doors: ["#3a4f5c", "#6b5645", "#3f6f6b"],
  },
};

const FLOOR = 3.1;

/** Draws one building at exactly its collision footprint; only awnings and balconies stick out. */
export const drawBuilding = (batch: Batch, b: Building, atlas: Atlas, detail: "full" | "plain") => {
  const random = createSeededRandom(`facade:${b.id}`);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const scheme = SCHEMES[b.district];
  const walls = shade(
    scheme.walls[Math.floor(b.tint * scheme.walls.length)],
    0.95 + random() * 0.1
  );
  const trim = pick(scheme.trims);
  const roof = pick(scheme.roofs);
  const door = pick(scheme.doors);
  const full = detail === "full";
  const { patterns } = atlas;
  const { width: w, depth: d, height: h } = b;
  const front = d / 2;
  const floors = Math.max(1, Math.round(h / FLOOR));
  const rise = h / floors;
  const old = b.district === "old-city";
  const ink = 0.08;

  /** Rows of windows; sides that face away from the street get fewer. */
  const windows = (face: number, from: number, frame: Tint, cell = patterns.window) => {
    const across = face % 2 ? d : w;
    const out = (face % 2 ? w : d) / 2 + 0.03;
    const columns = Math.max(1, Math.floor(across / (face ? 4.2 : 3)));
    const wide = cell === patterns.slider ? 1.8 : 1.15;
    const tall = Math.min(rise * 0.52, cell === patterns.slider ? 1.35 : 1.7);
    for (let f = from; f < floors; f += 1) {
      for (let k = 0; k < columns; k += 1) {
        const u = ((k + 0.5) / columns - 0.5) * (across - 0.8);
        batch.panel(face, u, f * rise + rise * 0.28, out, wide, tall, frame, cell);
      }
      if (face === 0 && full) {
        // A continuous sunshade over each row.
        batch.block(
          0,
          f * rise + rise * 0.28 + tall + 0.12,
          front + 0.2,
          w - 0.4,
          0.42,
          0.1,
          trim,
          { ink: 0.025 }
        );
      }
    }
  };

  const balcony = (u: number, y: number, wide: number, rail: Tint) => {
    batch.block(u, y, front + 0.5, wide, 1, 0.16, trim, { ink: 0.04 });
    batch.block(u, y + 0.16, front + 0.95, wide, 0.08, 0.85, rail, { ink: 0.03 });
    batch.panel(0, u, y + 0.18, front + 1, wide, 0.8, rail, patterns.railing);
  };

  const tank = (x: number, z: number) => {
    const color = pick(["#2d2f36", "#2d2f36", "#e9e4d6", "#4c86a8", "#d9a441"]);
    batch.block(x, h, z, 1.5, 1.5, 0.5, "#9c9384", { ink: 0.04 });
    batch.lathe(
      x,
      h + 0.5,
      z,
      [
        [0.68, 0],
        [0.68, 1],
        [0.3, 1.25],
      ],
      8,
      color,
      { ink: 0.06 }
    );
  };

  /** Everything that makes a flat roof look lived on, seen from above. */
  const clutter = () => {
    const sx = (random() < 0.5 ? -1 : 1) * (w / 2 - 1.9);
    const sz = -d / 2 + 2.1;
    batch.block(sx, h, sz, 2.6, 2.8, 2.1, walls, { ink: 0.07, top: shade(roof, 0.9) });
    batch.panel(0, sx, h, sz + 1.43, 0.95, 1.7, door, patterns.door);
    tank(-sx * 0.95, sz + 0.1);
    if (!full) return;
    if (random() < 0.4) tank(-sx * 0.95 + Math.sign(sx) * 1.9, sz + 0.1);
    const roll = random();
    if (old || roll < 0.35) {
      // Washing on a line.
      const z = d / 2 - 2.2;
      const span = Math.min(w - 2, 5);
      batch.block(-span / 2, h, z, 0.1, 0.1, 1.5, "#4a4038", { ink: 0 });
      batch.block(span / 2, h, z, 0.1, 0.1, 1.5, "#4a4038", { ink: 0 });
      for (let k = 0; k < 4; k += 1) {
        const u = ((k + 0.5) / 4 - 0.5) * span;
        const cloth = pick(["#f5ecd7", "#df604f", "#5ca7a2", "#e9b949", "#a8587c"]);
        batch.block(u, h + 0.45, z, span / 5, 0.06, 0.95, cloth, { ink: 0.03 });
      }
    } else if (roll < 0.65 && w > 9) {
      for (let k = 0; k < 3; k += 1) {
        const x = (k - 1) * 2.4 - sx * 0.2;
        batch.quad(
          [x - 1, h + 0.25, d / 2 - 1.4],
          [x + 1, h + 0.25, d / 2 - 1.4],
          [x + 1, h + 1, d / 2 - 3],
          [x - 1, h + 1, d / 2 - 3],
          "#ffffff",
          patterns.solar
        );
      }
    } else if (w > 9) {
      for (let k = 0; k < 3; k += 1) {
        const x = (k - 1) * 2.2;
        batch.block(x, h, d / 2 - 2.6, 1.3, 1, 0.9, "#dfe0da", { ink: 0.05 });
        batch.disc(x, h + 0.92, d / 2 - 2.6, 0.36, 8, "#5a6064");
      }
    }
  };

  const plinth = () => {
    for (let face = 0; face < 4; face += 1) {
      batch.panel(
        face,
        0,
        0,
        (face % 2 ? w : d) / 2 + 0.02,
        face % 2 ? d : w,
        0.55,
        shade(walls, 0.62)
      );
    }
  };

  /** Coping band that ties the roof line together. */
  const cornice = (tint: Tint) =>
    batch.block(0, h - 0.18, front + 0.12, w, 0.24, 0.26, tint, { ink: 0.03 });

  const shopfront = () => {
    const bays = Math.max(1, Math.round(w / 3.8));
    const wide = w / bays;
    for (let k = 0; k < bays; k += 1) {
      const u = (k + 0.5) * wide - w / 2;
      const open = random() < 0.68;
      batch.panel(
        0,
        u,
        0.12,
        front + 0.05,
        wide - 0.5,
        2.15,
        open ? "#ffffff" : door,
        open ? pick(atlas.goods) : patterns.roller
      );
      batch.panel(
        0,
        u,
        Math.min(2.72, rise - 0.3),
        front + 0.08,
        wide - 0.25,
        0.82,
        "#ffffff",
        pick(atlas.shops)
      );
      if (open || !old) {
        batch.awning(u, 2.68, front + 0.05, wide - 0.2, 1.25, 0.5, "#ffffff", pick(atlas.stripes));
      }
      if (open && full) {
        // Sacks and crates on the threshold.
        const crate = pick(["#c98d4b", "#b5703c", "#d9b56b"]);
        batch.block(u - wide * 0.28, 0, front + 0.42, 0.8, 0.6, 0.55, crate, {
          ink: 0.035,
          top: pick(["#d85a45", "#e9b949", "#7c9a5a", "#e08a35"]),
        });
      }
    }
  };

  /** Overhanging bay window under a small curved hood, as on old haveli fronts. */
  const jharokha = (u: number, y: number) => {
    const color = mix(trim, "#f6e7c4", 0.5);
    batch.block(u, y - 0.35, front + 0.42, 1.5, 0.84, 0.4, shade(color, 0.8), { ink: 0.05 });
    batch.block(u, y, front + 0.45, 1.9, 0.9, 1.75, color, { ink: 0.05 });
    batch.arch(u - 0.45, y + 0.55, front + 0.92, 0.66, 1.05, "#3d3a40");
    batch.arch(u + 0.45, y + 0.55, front + 0.92, 0.66, 1.05, "#3d3a40");
    batch.panel(0, u, y, front + 0.92, 1.8, 0.5, color, patterns.jali);
    batch.block(u, y + 1.75, front + 0.5, 2.4, 1.3, 0.6, roof, { ink: 0.05 }, 0.9, 0.35);
  };

  batch.frame(b.x, 0, b.z, b.heading);
  const sloped =
    b.style === "house" &&
    (b.district === "shyamla-hills" || b.district === "lakefront") &&
    b.tint < 0.72;
  if (sloped) {
    batch.block(0, 0, 0, w, d, h, walls, { ink });
    batch.block(0, h, 0, w + 0.9, d + 0.9, 2.1, roof, { ink: 0.09 }, w * 0.5, 0.25);
    for (let k = 1; k < 4 && full; k += 1) {
      // Courses of tiles, drawn as thin shadow lines on both slopes.
      const t = k / 4;
      const half = ((w + 0.9) * (1 - t) + w * 0.5 * t) / 2 - 0.1;
      const z = ((d + 0.9) * (1 - t) + 0.25 * t) / 2;
      [1, -1].forEach((side) => {
        batch.strip(
          -half * side,
          h + 2.1 * t + 0.03,
          z * side,
          half * side,
          h + 2.1 * t + 0.03,
          z * side,
          0.16,
          shade(roof, 0.6)
        );
      });
    }
  } else {
    batch.shell(w, d, h, 0.6, walls, mix(trim, walls, 0.35), roof, ink, patterns.slabs);
    clutter();
  }
  plinth();

  if (b.style === "shop") {
    shopfront();
    windows(0, 1, old ? door : trim, old ? patterns.shutters : patterns.slider);
    if (old && floors > 1 && full) jharokha((random() - 0.5) * (w - 3.4), rise + 0.45);
    if (!old && random() < 0.35 && w > 13) {
      batch.block(0, h + 0.6, front - 0.9, 7.2, 0.3, 3.2, "#51494a", { ink: 0.06 });
      batch.panel(0, 0, h + 0.7, front - 0.72, 7, 3, "#ffffff", pick(atlas.billboards));
    }
    cornice(trim);
  } else if (b.style === "office") {
    for (let face = 0; face < 4; face += 1) {
      const across = face % 2 ? d : w;
      const out = (face % 2 ? w : d) / 2 + 0.03;
      const pieces = Math.max(1, Math.round(across / 9));
      for (let f = 1; f < floors; f += 1) {
        for (let k = 0; k < pieces; k += 1) {
          const wide = (across - 1) / pieces;
          batch.panel(
            face,
            (k + 0.5) * wide - (across - 1) / 2,
            f * rise + 0.8,
            out,
            wide,
            rise - 1.4,
            "#ffffff",
            patterns.band
          );
        }
      }
    }
    // One bold vertical fin makes each block recognisable from the street.
    const u = (random() < 0.5 ? -1 : 1) * (w * 0.3);
    batch.block(u, 0, front + 0.2, 2.2, 0.5, h + 1.4, trim, { ink: 0.07 });
    batch.panel(0, -u * 0.5, 0.1, front + 0.05, w * 0.42, 2.5, "#ffffff", patterns.glass);
    batch.block(-u * 0.5, 2.7, front + 0.75, w * 0.46, 1.5, 0.28, trim, { ink: 0.05 });
  } else {
    batch.panel(0, 0, 0, front + 0.04, 1.5, 2.3, door, patterns.door);
    batch.block(0, 2.4, front + 0.5, 2.6, 1, 0.16, trim, { ink: 0.04 });
    [-1, 1].forEach((side) => {
      batch.panel(0, side * w * 0.3, 0.9, front + 0.04, 1.5, 1.3, trim, patterns.slider);
    });
    windows(0, 1, trim, b.style === "apartment" ? patterns.slider : patterns.window);
    if (b.style === "apartment") {
      const stripe = pick(scheme.trims);
      if (random() < 0.6) {
        // Contrasting ground floor.
        for (let face = 0; face < 4; face += 1) {
          const out = (face % 2 ? w : d) / 2 + 0.01;
          batch.panel(face, 0, 0.55, out, face % 2 ? d : w, rise - 0.5, mix(stripe, walls, 0.45));
        }
      }
      batch.block(0, 2.6, front + 0.08, 2.4, 0.16, h - 2, stripe, { ink: 0.03 });
      if (full) {
        for (let f = 1; f < floors; f += 1) {
          balcony(-w * 0.32, f * rise, w * 0.26, stripe);
          balcony(w * 0.32, f * rise, w * 0.26, stripe);
        }
      }
    } else if (!sloped && floors > 1 && full) {
      balcony(0, rise, Math.min(w * 0.6, 6), trim);
    }
    if (!sloped) cornice(trim);
  }
  if (b.style !== "office") {
    const cell = old ? patterns.shutters : patterns.window;
    [1, 3, 2].forEach((face) => windows(face, 0, old ? door : trim, cell));
  }
  batch.frame(0, 0, 0, 0);
};
