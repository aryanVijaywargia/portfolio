import type { DistrictId } from "lib/boring/map/types";
import { createSeededRandom } from "lib/boring/simulation/fixed-step";
import type { Building } from "lib/boring/world/buildings";

import type { Atlas } from "./atlas";
import { type Batch, type Cell, FINISH, type Finish, type Hole, mix, rgb, shade, type Tint } from "./batch";

type Scheme = { walls: string[]; trims: string[]; wood: string[]; roofs: string[] };

const SCHEMES: Record<DistrictId, Scheme> = {
  "old-city": {
    walls: ["#cdb285", "#b9805a", "#84a091", "#c3988a", "#b9994f", "#a86d52", "#cfc2a2", "#8398a3"],
    trims: ["#d9cba8", "#8c5a44", "#5d8078", "#c9b78c"],
    wood: ["#37635b", "#3f5c7c", "#6e332a", "#5a6b3c", "#5f4330"],
    roofs: ["#8d5a43", "#7d7468", "#94836d"],
  },
  lakefront: {
    walls: ["#d9cfba", "#b9c3bd", "#d2b994", "#a9bcc0", "#d0ab93", "#cdbf9d"],
    trims: ["#e4ddcc", "#54787c", "#a9654c", "#b7ab94"],
    wood: ["#3b6068", "#6d4830", "#7e4a34", "#4b5b43"],
    roofs: ["#98543a", "#8a7b69", "#a2603f"],
  },
  "shyamla-hills": {
    walls: ["#bfa27a", "#b08a66", "#cbbd9b", "#a18d6d", "#b5a487"],
    trims: ["#7b4a35", "#d3c6a8", "#666f48"],
    wood: ["#4f3a2b", "#48593f", "#6b3a2a"],
    roofs: ["#8d4c36", "#7c5140", "#6f6c52"],
  },
  "new-bhopal": {
    walls: ["#cac6bb", "#b6b9b6", "#d3c8b0", "#a4adb1", "#c7ae97", "#bcb4a6"],
    trims: ["#4f6f7a", "#a9803f", "#96533f", "#5c656c"],
    wood: ["#39484f", "#5a4a3d", "#3e5f5b"],
    roofs: ["#90928e", "#a7a396", "#8b9294"],
  },
};

const SHOP_FLOOR = 3.75;
const FLOOR = 3.1;
const CONCRETE = "#8b8478";

/** `backdrop` is for blocks nobody can walk up to. */
export type Detail = "full" | "plain" | "backdrop";

/**
 * One building, exactly on its collision footprint. Only what hangs above head height or can be
 * stepped over sticks out: awnings, balconies, ledges and door steps. Small parts go in `trims`.
 * Returns the height of its outline, for the shadow it throws.
 */
export const drawBuilding = (
  batch: Batch,
  trims: Batch,
  b: Building,
  atlas: Atlas,
  detail: Detail
) => {
  const random = createSeededRandom(`facade:${b.id}`);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const scheme = SCHEMES[b.district];
  const walls = shade(
    scheme.walls[Math.floor(b.tint * 0.999 * scheme.walls.length)],
    0.9 + random() * 0.16
  );
  const trim = pick(scheme.trims);
  const wood = pick(scheme.wood);
  const roof = pick(scheme.roofs);
  /** Window frames: old paint, never a clean colour. */
  const frames = mix(mix(trim, wood, 0.35), "#6b5f50", 0.4);
  const full = detail === "full";
  const { patterns } = atlas;
  const { width: w, depth: d, height: h } = b;
  const front = d / 2;
  const old = b.district === "old-city";
  const shop = b.style === "shop";
  const ground = Math.min(h, shop ? SHOP_FLOOR : FLOOR);
  const uppers = Math.round((h - ground) / FLOOR);
  const base = uppers ? ground : h;
  const rise = uppers ? (h - base) / uppers : 0;

  /** Runs `draw` with the given side of the building facing +Z. */
  const facing = (face: number, draw: (wide: number, out: number) => void) =>
    batch.within(0, 0, 0, (face * Math.PI) / 2, () =>
      trims.within(0, 0, 0, (face * Math.PI) / 2, () =>
        draw(face % 2 ? d : w, (face % 2 ? w : d) / 2)
      )
    );

  const pane = (
    hole: Hole,
    out: number,
    frame: Tint,
    cell: Cell,
    finish: Finish = FINISH.glass
  ) => {
    batch.finish = finish;
    batch.as("skin", () =>
      batch.panel(0, hole.u, hole.y, out - hole.deep, hole.w, hole.h, frame, cell)
    );
    batch.finish = FINISH.wall;
  };

  /** Everything around a window opening. */
  const dressing = (hole: Hole, out: number, shutters: boolean) => {
    const { u, y, w: wide, h: tall } = hole;
    trims.finish = FINISH.wall;
    trims.block(u, y - 0.07, out + 0.05, wide + 0.18, 0.12, 0.07, trim);
    batch.as("ledge", () =>
      batch.block(u, y + tall + 0.07, out + 0.22, wide + 0.42, 0.46, 0.065, shade(trim, 0.92))
    );
    if (!shutters) return;
    trims.finish = FINISH.paint;
    [-1, 1].forEach((side) => {
      const at = u + side * (wide * 0.75 + 0.02);
      trims.block(at, y, out + 0.03, wide / 2, 0.05, tall, shade(wood, 0.7));
      trims.panel(0, at, y, out + 0.058, wide / 2, tall, wood, patterns.louvres);
    });
  };

  const airConditioner = (u: number, y: number, out: number) => {
    trims.finish = FINISH.clean;
    trims.block(u, y, out + 0.24, 0.82, 0.32, 0.56, "#c9c5ba");
    trims.panel(0, u - 0.08, y + 0.05, out + 0.405, 0.5, 0.46, "#4b4a47", patterns.jali);
    trims.finish = FINISH.wall;
    trims.block(u + 0.5, 0.4, out + 0.03, 0.05, 0.05, y - 0.2, "#a9a498");
  };

  /** A storey of windows. Returns nothing: the wall and all that is in it are drawn. */
  const storey = (
    wide: number,
    out: number,
    y0: number,
    y1: number,
    options: {
      spacing: number;
      shutters: boolean;
      doorAt?: number;
      blank?: number;
      flush?: boolean;
    }
  ) => {
    const tall = y1 - y0;
    const slider = b.style === "apartment" || (!old && b.tint > 0.5);
    const holeW = slider ? 1.7 : 1.05;
    const holeH = Math.min(tall * 0.5, slider ? 1.3 : 1.5);
    const count = Math.max(1, Math.floor((wide - 0.8) / options.spacing));
    const holes: Hole[] = [];
    for (let k = 0; k < count; k += 1) {
      if (random() < (options.blank ?? 0)) continue;
      const u = ((k + 0.5) / count - 0.5) * (wide - 0.6);
      if (options.doorAt !== undefined && Math.abs(u - options.doorAt) < holeW / 2 + 0.95) continue;
      holes.push({ u, y: y0 + tall * 0.3, w: holeW, h: holeH, deep: 0.16 });
    }
    if (options.flush || detail === "backdrop") {
      batch.panel(0, 0, y0, out, wide, tall, walls);
      const cell = slider ? patterns.slider : patterns.casement;
      holes.forEach((hole) => {
        const { u, y, w: across, h: high } = hole;
        batch.finish = FINISH.glass;
        batch.as("skin", () => batch.panel(0, u, y, out + 0.02, across, high, frames, cell));
        batch.finish = FINISH.wall;
        if (detail !== "backdrop") dressing(hole, out, false);
      });
      return;
    }
    const windows = holes.length;
    if (options.doorAt !== undefined) {
      holes.push({ u: options.doorAt, y: y0, w: 1.1, h: Math.min(2.25, tall - 0.5), deep: 0.2 });
    }
    batch.facade(wide, out, y0, y1, walls, holes);
    holes.forEach((hole, k) => {
      if (k >= windows) {
        pane(hole, out, wood, patterns.door, FINISH.paint);
        return;
      }
      const roll = random();
      const cell = slider
        ? roll < 0.12
          ? patterns.sliderLit
          : patterns.slider
        : roll < 0.12
        ? patterns.casementLit
        : roll < 0.45
        ? patterns.casement
        : roll < 0.75
        ? patterns.casementB
        : patterns.louvres;
      const lit = cell === patterns.sliderLit || cell === patterns.casementLit;
      const closed = cell === patterns.louvres;
      const finish = lit ? FINISH.lit : closed ? FINISH.paint : FINISH.glass;
      pane(hole, out, closed ? wood : frames, cell, finish);
      dressing(hole, out, options.shutters && !closed);
      if (full && !old && random() < 0.22) airConditioner(hole.u, y0 + 0.12, out);
    });
  };

  const balcony = (u: number, y: number, wide: number, out: number, style: "bars" | "jali") => {
    const reach = 1.05;
    batch.block(u, y - 0.14, out + reach / 2, wide, reach, 0.14, shade(trim, 0.95));
    [-0.42, 0.42].forEach((t) =>
      trims.block(u + t * wide, y - 0.42, out + 0.25, 0.12, 0.5, 0.28, shade(trim, 0.8))
    );
    if (style === "jali") {
      batch.panel(0, u, y, out + reach, wide, 0.85, shade(trim, 1.02), patterns.jali);
      batch.panel(2, -u, y, -out - reach + 0.06, wide, 0.85, shade(trim, 0.7), patterns.jali);
      batch.block(u, y + 0.85, out + reach - 0.04, wide + 0.06, 0.14, 0.08, trim);
      [-1, 1].forEach((side) =>
        batch.block(u + side * (wide / 2 - 0.05), y, out + reach / 2, 0.08, reach, 0.9, trim)
      );
      return;
    }
    batch.finish = FINISH.paint;
    trims.finish = FINISH.paint;
    const iron = shade(wood, 0.8);
    batch.block(u, y + 0.88, out + reach - 0.04, wide, 0.06, 0.05, iron);
    batch.block(u, y + 0.08, out + reach - 0.04, wide, 0.04, 0.03, iron);
    [-1, 1].forEach((side) => {
      batch.block(u + side * (wide / 2 - 0.03), y + 0.88, out + reach / 2, 0.05, reach, 0.05, iron);
      for (let k = 0; k < 6; k += 1) {
        trims.block(u + side * (wide / 2 - 0.03), y, out + 0.1 + k * 0.16, 0.022, 0.022, 0.9, iron);
      }
    });
    const bars = Math.floor(wide / 0.15);
    for (let k = 0; k <= bars; k += 1) {
      const at = u + (k / bars - 0.5) * (wide - 0.06);
      trims.block(at, y, out + reach - 0.04, 0.022, 0.022, 0.9, iron);
    }
    batch.finish = FINISH.wall;
  };

  const washing = (u: number, y: number, wide: number, z: number) =>
    trims.as("hull", () => hangWashing(u, y, wide, z));

  const hangWashing = (u: number, y: number, wide: number, z: number) => {
    trims.finish = FINISH.cloth;
    trims.block(u, y + 0.9, z, wide, 0.012, 0.012, "#3a342e");
    let at = u - wide / 2 + 0.15;
    while (at < u + wide / 2 - 0.5) {
      const size = 0.35 + random() * 0.45;
      const cloth = pick(["#cfc6b2", "#8c3f35", "#4f7a78", "#b98a3a", "#7d4a62", "#5b6f8f"]);
      const long = 0.5 + random() * 0.45;
      trims.block(at + size / 2, y + 0.9 - long, z, size, 0.02, long, cloth);
      at += size + 0.06;
    }
    trims.finish = FINISH.wall;
  };

  const shopfront = () => {
    const step = 0.24;
    const bays = Math.max(1, Math.round(w / 3.6));
    const bay = (w - 0.3) / bays;
    const top = Math.min(2.65, base - 1.15);
    const plan = Array.from({ length: bays }, (_, k) => ({
      u: (k + 0.5) * bay - (w - 0.3) / 2,
      open: detail !== "backdrop" && random() < 0.7,
    }));
    batch.facade(
      w,
      front,
      0,
      base,
      walls,
      plan.map(({ u, open }) => ({
        u,
        y: step,
        w: bay - 0.42,
        h: top - step,
        deep: open ? 1.25 : 0.16,
      })),
      inShade(walls)
    );
    batch.as("skin", () =>
      batch.block(0, 0, front + 0.32, w - 0.1, 0.64, step, CONCRETE, { top: shade(CONCRETE, 1.1) })
    );
    plan.forEach(({ u, open }) => {
      const wide = bay - 0.42;
      if (open) {
        const stock = pick(atlas.goods);
        batch.finish = FINISH.lit;
        batch.as("skin", () =>
          batch.panel(0, u, step, front - 1.24, wide, top - step, "#ffffff", stock)
        );
        batch.finish = FINISH.wall;
        trims.finish = FINISH.wall;
        trims.panel(0, u, step, front - 0.42, wide * 0.72, 0.85, "#8a6242", patterns.wood);
        trims.block(u, step + 0.85, front - 0.62, wide * 0.76, 0.5, 0.05, "#a0784f");
        if (full) {
          trims.finish = FINISH.clean;
          for (let k = 0; k < 5; k += 1) {
            const jar = pick(["#a7672e", "#7e2f26", "#c49a45", "#6f7a3a", "#d0c3a4"]);
            const x = u + (k - 2) * wide * 0.15;
            trims.cylinder(x, step + 0.9, front - 0.6, 0.085, 0.2, 7, jar, { top: "#b8b1a2" });
          }
        }
      } else {
        batch.finish = FINISH.steel;
        const metal = mix(pick(scheme.wood), "#8d9296", 0.55 + random() * 0.4);
        batch.as("skin", () =>
          batch.panel(0, u, step, front - 0.155, wide, top - step, metal, patterns.roller)
        );
        batch.finish = FINISH.wall;
      }
      if (detail === "backdrop") return;
      // Signboard on a frame, with a lamp over some of them.
      const lift = Math.min(top + 0.32, base - 0.8);
      batch.finish = FINISH.clean;
      batch.as("detail", () =>
        batch.block(u, lift, front + 0.1, bay - 0.14, 0.17, 0.66, "#3a332c")
      );
      batch.as("skin", () =>
        batch.panel(0, u, lift + 0.03, front + 0.19, bay - 0.2, 0.6, "#ffffff", pick(atlas.shops))
      );
      if (open && random() < 0.6) {
        trims.finish = FINISH.lamp;
        trims.block(u, lift + 0.7, front + 0.3, bay * 0.4, 0.05, 0.05, "#ffe9c4");
      }
      batch.finish = FINISH.cloth;
      if (open || random() < 0.35) {
        const cloth = random() < 0.62;
        batch.awning(
          u,
          top + 0.24,
          front + 0.02,
          bay - 0.16,
          1.15 + random() * 0.35,
          0.42,
          cloth ? "#ffffff" : mix("#8a8f90", "#7d4a30", random() * 0.7),
          cloth ? pick(atlas.stripes) : patterns.tin
        );
      }
      batch.finish = FINISH.wall;
      if (open && full) wares(u, wide, step);
    });
  };

  /** Goods put out on the step: sacks, crates, a stool, a drum. */
  const wares = (u: number, wide: number, step: number) => {
    const z = front + 0.32;
    const side = random() < 0.5 ? -1 : 1;
    const at = (t: number) => u + side * wide * t;
    trims.finish = FINISH.wall;
    const roll = random();
    if (roll < 0.4) {
      for (let k = 0; k < 3; k += 1) {
        const tint = pick(["#b79b6c", "#a88b5e", "#c0ab84"]);
        trims.lathe(
          at(0.44 - k * 0.13),
          step,
          z,
          [
            [0.17, 0],
            [0.22, 0.14],
            [0.21, 0.36],
            [0.17, 0.44],
          ],
          9,
          tint,
          { smooth: true, top: pick(["#c9a24a", "#8b3f2a", "#d8cba8", "#7d8a45"]) }
        );
      }
    } else if (roll < 0.75) {
      for (let k = 0; k < 4; k += 1) {
        const x = at(0.42 - (k % 2) * 0.17);
        const y = step + Math.floor(k / 2) * 0.27;
        trims.block(x, y, z, 0.48, 0.36, 0.25, "#8f6b43", {
          top: pick(["#b5472f", "#c98c2e", "#69803a", "#c56a2c"]),
        });
      }
    } else {
      trims.finish = FINISH.paint;
      trims.cylinder(at(0.4), step, z, 0.24, 0.78, 10, pick(["#35536e", "#7d3a2c", "#3f6a55"]));
      trims.cylinder(at(0.22), step, z, 0.15, 0.42, 8, "#a33f33");
      trims.finish = FINISH.wall;
    }
  };

  /** Overhanging bay window under a small tiled hood, as on old haveli fronts. */
  const jharokha = (u: number, y: number) => {
    const color = mix(trim, wood, 0.45);
    batch.block(u, y - 0.4, front + 0.3, 1.1, 0.6, 0.4, shade(color, 0.75), {}, 1.9, 0.9);
    batch.finish = FINISH.paint;
    batch.block(u, y, front + 0.42, 1.9, 0.84, 0.75, color);
    batch.panel(0, u, y + 0.04, front + 0.845, 1.8, 0.66, color, patterns.jali);
    [-0.88, -0.3, 0.3, 0.88].forEach((x) =>
      batch.block(u + x, y + 0.75, front + 0.78, 0.09, 0.09, 1.15, color)
    );
    batch.block(u, y + 1.9, front + 0.42, 1.95, 0.9, 0.1, color);
    batch.panel(0, u, y + 0.75, front + 0.06, 1.7, 1.15, "#3b322a", patterns.casement);
    batch.finish = FINISH.wall;
    batch.block(u, y + 2, front + 0.42, 2.4, 1.2, 0.5, roof, {}, 1.3, 0.25);
  };

  const tank = (x: number, z: number) => {
    trims.finish = FINISH.wall;
    trims.block(x, h, z, 1.3, 1.3, 0.55, CONCRETE);
    batch.finish = FINISH.clean;
    const color = pick(["#25262a", "#25262a", "#25262a", "#c9c3b2", "#46697d"]);
    const rings: [number, number][] = [
      [0.56, 0],
      [0.52, 0.5],
      [0.56, 1],
      [0.42, 1.16],
      [0.2, 1.26],
    ];
    batch.as("skin", () => batch.lathe(x, h + 0.55, z, rings, 10, color));
    batch.finish = FINISH.wall;
  };

  const roofline = () => {
    if (detail === "backdrop") {
      batch.block(0, h, 0, w, d, 0.7, walls, { top: roof });
      return;
    }
    batch.roof(w, d, h, 0.75, walls, trim, roof);
    tank((random() < 0.5 ? -1 : 1) * (w / 2 - 1.2), front - 1.4);
    if (!full) return;
    const side = random() < 0.5 ? -1 : 1;
    batch.block(side * (w / 2 - 1.7), h, -d / 2 + 1.9, 2.4, 2.6, 2.2, walls, { top: roof });
    if (random() < 0.5) washing(-side * w * 0.15, h + 0.75, Math.min(4.5, w * 0.5), front - 0.8);
    if (random() < 0.45) {
      // Dish and its mast, looking south-east over the parapet.
      const x = -side * (w / 2 - 0.5);
      trims.finish = FINISH.clean;
      trims.block(x, h + 0.7, front - 0.3, 0.05, 0.05, 0.6, "#77736b");
      trims.lathe(
        x,
        h + 1.25,
        front - 0.2,
        [
          [0.05, 0],
          [0.24, 0.05],
          [0.36, 0.16],
        ],
        10,
        "#b9b5aa"
      );
    }
  };

  const tiledRoof = () => {
    const eave = 0.55;
    const peak = 1.1 + d * 0.13;
    const low = h - 0.12;
    const long = w + 0.7;
    const parts = Math.max(1, Math.round(long / 3));
    [0, 1].forEach((back) =>
      batch.within(0, 0, 0, back * Math.PI, () => {
        for (let k = 0; k < parts; k += 1) {
          const l = (k / parts - 0.5) * long;
          const r = ((k + 1) / parts - 0.5) * long;
          const foot = front + eave;
          for (let t = 0; t < 2; t += 1) {
            const z0 = foot * (1 - t / 2);
            const z1 = foot * (1 - (t + 1) / 2);
            const y0 = low + (peak * t) / 2;
            const y1 = low + (peak * (t + 1)) / 2;
            batch.quad([l, y0, z0], [r, y0, z0], [r, y1, z1], [l, y1, z1], roof, patterns.tiles);
          }
          batch.quad(
            [r, low - 0.02, foot],
            [l, low - 0.02, foot],
            [l, low - 0.02, front],
            [r, low - 0.02, front],
            "#4a382b"
          );
        }
        batch.block(0, low - 0.14, front + eave - 0.03, long, 0.05, 0.16, shade(roof, 0.6));
        // Gable end.
        const n = batch.vertices;
        const tint = rgb(walls);
        batch.vertex(w / 2, h - 0.2, front, 1, 0, 0, tint);
        batch.vertex(w / 2, h - 0.2, -front, 1, 0, 0, tint);
        batch.vertex(w / 2, low + peak, 0, 1, 0, 0, tint);
        batch.tri(n, n + 1, n + 2);
      })
    );
    batch.block(0, low + peak - 0.05, 0, long, 0.26, 0.14, shade(roof, 0.8));
  };

  /** Bare brick on a party wall that nobody plastered. */
  const brickwork = (wide: number, out: number) => {
    const across = Math.max(1, Math.round(wide / 2.8));
    const up = Math.max(1, Math.round(h / 2));
    for (let i = 0; i < across; i += 1) {
      for (let j = 0; j < up; j += 1) {
        const u = ((i + 0.5) / across - 0.5) * wide;
        batch.panel(0, u, (j * h) / up, out, wide / across, h / up, "#b8b2a8", patterns.brick);
      }
    }
  };

  batch.finish = FINISH.wall;
  batch.frame(b.x, 0, b.z, b.heading);
  trims.frame(b.x, 0, b.z, b.heading);
  const sloped = b.style === "house" && !old && b.tint < 0.62;
  const doorAt = shop ? undefined : (random() - 0.5) * w * 0.4;
  if (shop) shopfront();
  else {
    storey(w, front, 0, base, { spacing: 2.9, shutters: false, doorAt });
    batch.as("ledge", () => {
      batch.block(doorAt!, 0, front + 0.35, 1.7, 0.7, 0.16, CONCRETE);
      batch.block(doorAt!, 2.45, front + 0.45, 2.1, 0.9, 0.1, shade(trim, 0.92));
    });
  }
  for (let f = 0; f < uppers; f += 1) {
    const y0 = base + f * rise;
    const spacing = b.style === "apartment" ? 3.1 : 2.6;
    const shutters = old && random() < 0.55 && full;
    storey(w, front, y0, y0 + rise, { spacing, shutters });
    // Floor band.
    batch.as("detail", () => batch.block(0, y0 - 0.06, front + 0.04, w, 0.09, 0.14, trim));
    if (detail === "backdrop") continue;
    const roll = random();
    if (b.style === "apartment") {
      [-1, 1].forEach((side) => {
        balcony(
          side * w * 0.27,
          y0,
          Math.min(3.4, w * 0.36),
          front,
          b.tint > 0.5 ? "bars" : "jali"
        );
        if (full && random() < 0.4) washing(side * w * 0.27, y0 + 0.75, 2.4, front + 0.8);
      });
    } else if (f === 0 && old && w > 6.6 && roll < 0.3 && rise > 2.6) {
      jharokha((random() - 0.5) * (w - 3.4), y0 + 0.5);
    } else if (roll < 0.75 && full) {
      const wide = Math.min(w - 0.8, 2.6 + random() * 3.4);
      const u = (random() - 0.5) * (w - wide - 0.4);
      balcony(u, y0 + 0.05, wide, front, random() < 0.6 ? "bars" : "jali");
      if (random() < 0.45) washing(u, y0 + 0.85, wide - 0.6, front + 0.85);
    }
  }
  [1, 2, 3].forEach((face) =>
    facing(face, (wide, out) => {
      if (old && face !== 2 && random() < 0.35) {
        brickwork(wide, out);
        return;
      }
      const levels = uppers + 1;
      for (let f = 0; f < levels; f += 1) {
        const y0 = f ? base + (f - 1) * rise : 0;
        const y1 = f ? y0 + rise : base;
        const blank = f ? 0.35 : 0.65;
        storey(wide, out, y0, y1, { spacing: 4.2, shutters: false, blank, flush: true });
      }
      if (detail === "backdrop") return;
      // Drainpipe, and layers of old posters by the corner.
      trims.finish = FINISH.wall;
      trims.block(wide / 2 - 0.5, 0, out + 0.05, 0.09, 0.09, h, "#6f6a60");
      if (full && random() < 0.4) {
        trims.panel(0, -wide / 2 + 1.5, 0.9, out + 0.01, 2, 1.4, "#ffffff", pick(atlas.posters));
      }
    })
  );
  if (sloped) tiledRoof();
  else roofline();
  batch.frame(0, 0, 0, 0);
  trims.frame(0, 0, 0, 0);
  return h + (sloped ? 0.7 + d * 0.08 : 0.8);
};

/** Inside an open shop the bare walls lie in shade. */
const inShade = (walls: Tint) => shade(mix(walls, "#5a4636", 0.5), 0.75);
