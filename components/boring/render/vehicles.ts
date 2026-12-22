import * as THREE from "three";

import type { Player, Vehicle, VehicleKind } from "lib/boring/sim/types";
import { VEHICLE_SPECS } from "lib/boring/sim/vehicle-specs";

import { inkMaterial, PALETTE, ToonBuilder, toonMaterial } from "./toon";

export type VehiclesHandle = {
  group: THREE.Group;
  update(vehicles: readonly Vehicle[], player: Player, dt: number): void;
  dispose(): void;
};

/** What a vertex belongs to. The shader moves and colours each part per instance. */
const PART = {
  fixed: 0,
  paint: 1,
  person: 2,
  shirt: 3,
  brake: 4,
  left: 5,
  right: 6,
  wheel: 7,
  frontWheel: 8,
  /** Handlebars and forks: turn with the wheel but do not roll. */
  fork: 9,
} as const;
type Part = keyof typeof PART;
type Vec3 = [number, number, number];

const KINDS = Object.keys(VEHICLE_SPECS) as VehicleKind[];
const ROAD_Y = 0.05;
const GLASS = "#2c3a44";
const RUBBER = "#232329";
const STEEL = "#b9bcb8";
const SEAT = "#33302f";
const LAMP = "#fff3cf";
const SKIN = "#9c6844";
const HAIR = "#2a211e";
const AUTO_GREEN = "#2f8f56";
const AUTO_YELLOW = "#f2c02e";
const BUS_RED = "#cf3f35";
const BUS_WHITE = "#f6eedc";

const PAINTS: Record<VehicleKind, string[]> = {
  hatchback: ["#f4efe4", "#c9473d", "#5f93b5", "#c8ccc9", "#e08a3c", "#3f7f78", "#8e3b46"],
  auto: ["#ffffff"],
  scooter: ["#4c8fb0", "#d6503f", "#f0e9da", "#5b6b8c", "#e2a63a", "#6d9a72"],
  bus: ["#ffffff"],
  bicycle: ["#2f6f73", "#8c3a34", "#3b5a86", "#4f6b3f"],
};
const SHIRTS = ["#f3ead6", "#d98b3a", "#6f9fb8", "#b8524a", "#7f9a63", "#8a6aa0", "#d9b45b"];
const KHAKI = "#b89a62";

/** Gathers one kind's parts into a single fill and a single hull geometry. */
class Assembly {
  private readonly pieces: { part: Part; pivot: Vec3; builder: ToonBuilder }[] = [];

  part(part: Part, pivot: Vec3 = [0, 0, 0]) {
    const builder = new ToonBuilder();
    this.pieces.push({ part, pivot, builder });
    return builder;
  }

  build() {
    const built = this.pieces.map((piece) => ({ ...piece, ...piece.builder.build() }));
    const merged = {
      fill: merge(
        built.map((b) => ({ ...b, source: b.fill })),
        ["position", "normal", "color"]
      ),
      ink: merge(
        built.map((b) => ({ ...b, source: b.ink })),
        ["position"]
      ),
    };
    built.forEach(({ fill, ink }) => {
      fill.dispose();
      ink.dispose();
    });
    return merged;
  }
}

const merge = (
  pieces: { part: Part; pivot: Vec3; source: THREE.BufferGeometry }[],
  names: string[]
) => {
  const geometry = new THREE.BufferGeometry();
  const total = pieces.reduce((sum, { source }) => sum + source.getAttribute("position").count, 0);
  names.forEach((name) => {
    const data = new Float32Array(total * 3);
    let offset = 0;
    pieces.forEach(({ source }) => {
      const { array } = source.getAttribute(name);
      data.set(array, offset);
      offset += array.length;
    });
    geometry.setAttribute(name, new THREE.BufferAttribute(data, 3));
  });
  const parts = new Float32Array(total);
  const pivots = new Float32Array(total * 3);
  let at = 0;
  pieces.forEach(({ part, pivot, source }) => {
    const { count } = source.getAttribute("position");
    parts.fill(PART[part], at, at + count);
    for (let i = at; i < at + count; i += 1) pivots.set(pivot, i * 3);
    at += count;
  });
  geometry.setAttribute("part", new THREE.BufferAttribute(parts, 1));
  geometry.setAttribute("pivot", new THREE.BufferAttribute(pivots, 3));
  return geometry;
};

/** A box whose top is `sx` by `sz` of its base and moved by `shift` along Z. */
const taper = (size: Vec3, sx: number, sz: number, shift = 0) => {
  const geometry = new THREE.BoxGeometry(...size);
  const points = geometry.getAttribute("position");
  for (let i = 0; i < points.count; i += 1) {
    if (points.getY(i) < 0) continue;
    points.setX(i, points.getX(i) * sx);
    points.setZ(i, points.getZ(i) * sz + shift);
  }
  geometry.computeVertexNormals();
  return geometry;
};

/** A round bar between two points. */
const bar = (b: ToonBuilder, from: Vec3, to: Vec3, r: number, color: string, outline = 0.025) => {
  const a = new THREE.Vector3(...from);
  const d = new THREE.Vector3(...to).sub(a);
  const geometry = new THREE.CylinderGeometry(r, r, d.length(), 6);
  const turn = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    d.clone().normalize()
  );
  geometry.applyQuaternion(turn);
  const middle = a.addScaledVector(d, 0.5);
  b.add(geometry, color, { at: [middle.x, middle.y, middle.z] }, outline);
};

const wheel = (
  assembly: Assembly,
  part: "wheel" | "frontWheel",
  at: Vec3,
  radius: number,
  width: number,
  hub: string = STEEL
) => {
  const b = assembly.part(part, at);
  const rotate: Vec3 = [0, 0, Math.PI / 2];
  b.cylinder(radius, radius, width, 12, RUBBER, { at, rotate }, 0.03);
  b.cylinder(radius * 0.55, radius * 0.55, width + 0.03, 8, hub, { at, rotate }, 0);
  b.box([width + 0.05, radius * 0.9, 0.05], RUBBER, { at }, 0);
};

const GLYPHS: Record<string, string[]> = {
  B: ["1110", "1001", "1001", "1110", "1001", "1001", "1110"],
  C: ["0110", "1001", "1000", "1000", "1000", "1001", "0110"],
  I: ["1", "1", "1", "1", "1", "1", "1"],
  S: ["0111", "1000", "1000", "0110", "0001", "0001", "1110"],
  T: ["111", "010", "010", "010", "010", "010", "010"],
  U: ["1001", "1001", "1001", "1001", "1001", "1001", "0110"],
  Y: ["101", "101", "101", "010", "010", "010", "010"],
  // Simplified Devanagari: letters of one word share the bar along the top.
  न: ["111111", "000010", "000010", "011110", "110010", "000010", "000010"],
  ग: ["111111", "010010", "010010", "010010", "110010", "000010", "000010"],
  र: ["11111", "00100", "00010", "00110", "01100", "00110", "00011"],
  ब: ["1111111", "0000010", "0111110", "1010010", "1001010", "0111110", "0000010"],
  स: ["11111111", "00100010", "00010010", "00111110", "01100010", "00110010", "00011010"],
  " ": ["00", "00", "00", "00", "00", "00", "00"],
};

const isLatin = (letter: string) => letter < "\u0900";

/**
 * Lettering from thin boxes, one per run of pixels. `right` and `down` are the reading axes on
 * the surface, and `at` is the centre of the text.
 */
const letter = (
  b: ToonBuilder,
  text: string,
  pixel: number,
  color: string,
  at: Vec3,
  right: Vec3,
  down: Vec3
) => {
  const widths = [...text].map((c) => GLYPHS[c][0].length + (isLatin(c) ? 1 : 0));
  const total = widths.reduce((sum, w) => sum + w, 0);
  const axis = (i: number, along: number) => Math.abs(right[i]) * along + Math.abs(down[i]) * pixel;
  let start = -total / 2;
  [...text].forEach((c, index) => {
    GLYPHS[c].forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        if (row[x] !== "1") continue;
        const from = x;
        while (row[x + 1] === "1") x += 1;
        const run = (x - from + 1) * pixel;
        const u = (start + (from + x + 1) / 2) * pixel;
        const v = (y - 3) * pixel;
        const spot = at.map((p, i) => p + right[i] * u + down[i] * v) as Vec3;
        b.box(
          [axis(0, run) || 0.03, axis(1, run) || 0.03, axis(2, run) || 0.03],
          color,
          { at: spot },
          0
        );
      }
    });
    start += widths[index];
  });
};

/** Lamps wrap over the top edge, because the camera mostly sees them from above. */
const lamps = (
  assembly: Assembly,
  x: number,
  y: number,
  front: number,
  back: number,
  size: number
) => {
  [1, -1].forEach((side) => {
    const turn = assembly.part(side > 0 ? "left" : "right");
    [front, back].forEach((z) => {
      turn.box([size, size * 1.1, size], "#ffffff", { at: [side * x, y, z] }, 0.02);
    });
  });
};

const seatedPerson = (
  assembly: Assembly,
  hip: Vec3,
  options: { hands: Vec3; feet: Vec3; head: "helmet" | "hair" | "cap"; lean?: number }
) => {
  const [x, y, z] = hip;
  const lean = options.lean ?? 0.12;
  const shirt = assembly.part("shirt");
  const body = assembly.part("person");
  const top = [x, y + 0.5, z + Math.sin(lean) * 0.5] as Vec3;
  shirt.add(
    taper([0.34, 0.54, 0.26], 1.28, 1),
    "#ffffff",
    {
      at: [x, y + 0.27, z + Math.sin(lean) * 0.25],
      rotate: [lean, 0, 0],
    },
    0.03
  );
  [1, -1].forEach((side) => {
    const shoulder: Vec3 = [x + side * 0.23, top[1] - 0.06, top[2]];
    const hand: Vec3 = [x + side * options.hands[0], options.hands[1], options.hands[2]];
    const elbow: Vec3 = [
      x + side * (options.hands[0] + 0.08),
      (shoulder[1] + hand[1]) / 2 - 0.06,
      (shoulder[2] + hand[2]) / 2,
    ];
    bar(shirt, shoulder, elbow, 0.07, "#ffffff");
    bar(body, elbow, hand, 0.05, SKIN);
    const knee: Vec3 = [x + side * 0.15, y + 0.04, z + 0.36];
    const foot: Vec3 = [x + side * options.feet[0], options.feet[1], options.feet[2]];
    bar(body, [x + side * 0.1, y + 0.05, z], knee, 0.085, "#3d4660");
    bar(body, knee, foot, 0.065, "#3d4660");
    body.box([0.1, 0.07, 0.22], "#4a332a", { at: [foot[0], foot[1], foot[2] + 0.04] }, 0.02);
  });
  const head: Vec3 = [top[0], top[1] + 0.2, top[2] + 0.03];
  body.sphere(0.155, SKIN, { at: head }, 0.03);
  if (options.head === "helmet") {
    body.sphere(0.2, PALETTE.paper, { at: [head[0], head[1] + 0.04, head[2] - 0.02] }, 0.03);
    body.box([0.25, 0.1, 0.06], GLASS, { at: [head[0], head[1] + 0.02, head[2] + 0.17] }, 0);
    body.box(
      [0.07, 0.03, 0.36],
      PALETTE.coral,
      { at: [head[0], head[1] + 0.225, head[2] - 0.02] },
      0
    );
  } else {
    body.dome(
      0.17,
      options.head === "hair" ? HAIR : KHAKI,
      { at: [head[0], head[1] + 0.03, head[2] - 0.02] },
      0.02
    );
    if (options.head === "cap") {
      body.box([0.2, 0.03, 0.14], KHAKI, { at: [head[0], head[1] + 0.05, head[2] + 0.19] }, 0.015);
    }
  }
};

const buildHatchback = () => {
  const a = new Assembly();
  const paint = a.part("paint");
  const fixed = a.part("fixed");
  paint.add(taper([1.68, 0.5, 3.72], 0.96, 0.97), "#ffffff", { at: [0, 0.6, 0] });
  // Short bonnet, upright tail: the slope at the front tells the two ends apart.
  paint.add(taper([1.5, 0.14, 1], 0.92, 0.7, -0.14), "#ffffff", { at: [0, 0.91, 1.2] }, 0.03);
  fixed.add(taper([1.56, 0.52, 2.36], 0.84, 0.72, -0.08), GLASS, { at: [0, 1.1, -0.42] });
  paint.box([1.32, 0.09, 1.72], "#ffffff", { at: [0, 1.4, -0.5] }, 0.04);
  paint.box([0.96, 0.04, 1.3], "#e9e6df", { at: [0, 1.46, -0.5] }, 0);
  [1, -1].forEach((side) => {
    bar(paint, [side * 0.77, 0.86, 0.72], [side * 0.63, 1.38, 0.34], 0.045, "#ffffff", 0);
    bar(paint, [side * 0.78, 0.86, -0.45], [side * 0.66, 1.38, -0.5], 0.045, "#ffffff", 0);
    bar(paint, [side * 0.77, 0.86, -1.55], [side * 0.63, 1.38, -1.32], 0.07, "#ffffff", 0);
    paint.box([0.14, 0.12, 0.2], "#ffffff", { at: [side * 0.88, 0.95, 0.62] }, 0.025);
    fixed.box([0.34, 0.16, 0.16], LAMP, { at: [side * 0.6, 0.76, 1.83] }, 0.02);
    fixed.box([0.02, 0.05, 2.2], "#5b5b60", { at: [side * 0.845, 0.6, 0] }, 0);
    wheel(a, "frontWheel", [side * 0.74, 0.31, 1.18], 0.31, 0.22);
    wheel(a, "wheel", [side * 0.74, 0.31, -1.2], 0.31, 0.22);
    a.part("brake").box([0.3, 0.2, 0.16], "#ffffff", { at: [side * 0.64, 0.8, -1.83] }, 0.02);
  });
  fixed.box([1.62, 0.18, 0.2], "#45464c", { at: [0, 0.42, 1.84] }, 0.03);
  fixed.box([1.62, 0.18, 0.2], "#45464c", { at: [0, 0.42, -1.84] }, 0.03);
  fixed.box([0.7, 0.1, 0.05], "#2d2e33", { at: [0, 0.7, 1.86] }, 0);
  fixed.box([0.5, 0.13, 0.04], PALETTE.paper, { at: [0, 0.47, 1.95] }, 0);
  fixed.box([0.5, 0.13, 0.04], PALETTE.paper, { at: [0, 0.47, -1.95] }, 0);
  lamps(a, 0.8, 0.76, 1.78, -1.72, 0.13);
  // Right-hand drive. The glass is opaque, so the driver sits just proud of the windscreen.
  a.part("person").sphere(0.17, SKIN, { at: [-0.34, 1.2, 0.42] }, 0.02);
  a.part("person").dome(0.18, HAIR, { at: [-0.34, 1.23, 0.39] }, 0);
  a.part("shirt").box(
    [0.46, 0.2, 0.2],
    "#ffffff",
    { at: [-0.34, 1.0, 0.58], rotate: [-0.6, 0, 0] },
    0
  );
  return a.build();
};

const buildAuto = () => {
  const a = new Assembly();
  const f = a.part("fixed");
  // Tub, nose and floor.
  f.add(taper([1.34, 0.42, 1.3], 0.98, 0.96), AUTO_GREEN, { at: [0, 0.56, -0.7] });
  f.box([1.18, 0.12, 1.5], "#3a4a40", { at: [0, 0.36, 0.25] }, 0.03);
  f.add(taper([1.02, 0.66, 0.42], 0.86, 0.62, -0.1), AUTO_GREEN, { at: [0, 0.68, 1.02] });
  f.add(taper([0.4, 0.22, 0.46], 0.8, 0.8), AUTO_YELLOW, { at: [0, 0.52, 1.18] }, 0.03);
  f.box([1.36, 0.09, 1.3], AUTO_YELLOW, { at: [0, 0.79, -0.7] }, 0);
  f.add(
    new THREE.CylinderGeometry(0.13, 0.13, 0.08, 10),
    LAMP,
    {
      at: [0, 0.84, 1.22],
      rotate: [Math.PI / 2, 0, 0],
    },
    0.025
  );
  // Windscreen and posts.
  // The screen is left open, so the driver shows from the front.
  f.box([1.02, 0.1, 0.08], AUTO_YELLOW, { at: [0, 1.03, 0.92] }, 0.02);
  [1, -1].forEach((side) => {
    bar(f, [side * 0.52, 1, 0.92], [side * 0.6, 1.6, 0.58], 0.04, PALETTE.ink, 0);
    bar(f, [side * 0.62, 0.8, -0.12], [side * 0.6, 1.6, -0.12], 0.03, PALETTE.ink, 0);
  });
  // Canopy: a rounded soft top with dark piping.
  const canopy = new THREE.CylinderGeometry(0.74, 0.74, 1.94, 12, 1, false, -Math.PI / 2, Math.PI);
  canopy.rotateX(-Math.PI / 2);
  canopy.scale(0.94, 0.38, 1);
  f.add(canopy, AUTO_YELLOW, { at: [0, 1.52, -0.38] });
  f.box([1.4, 0.07, 1.96], PALETTE.ink, { at: [0, 1.52, -0.38] }, 0.02);
  [0.26, -0.38, -1.02].forEach((z) => {
    const hoop = new THREE.CylinderGeometry(0.74, 0.74, 0.05, 12, 1, false, -Math.PI / 2, Math.PI);
    hoop.rotateX(-Math.PI / 2);
    hoop.scale(0.955, 0.4, 1);
    f.add(hoop, "#c98f1c", { at: [0, 1.52, z] }, 0);
  });
  f.box([1.24, 0.72, 0.08], AUTO_YELLOW, { at: [0, 1.16, -1.3] }, 0.03);
  f.box([0.62, 0.26, 0.04], GLASS, { at: [0, 1.28, -1.35] }, 0);
  f.box([1.1, 0.14, 0.42], "#8a2f2c", { at: [0, 0.86, -0.85] }, 0.02);
  f.box([1.1, 0.5, 0.12], "#8a2f2c", { at: [0, 1.12, -1.14] }, 0);
  f.box([0.5, 0.12, 0.3], SEAT, { at: [0, 0.7, 0.32] }, 0.02);
  f.box([0.42, 0.13, 0.04], AUTO_YELLOW, { at: [0, 0.5, -1.4] }, 0);
  f.box([1.3, 0.1, 0.1], "#45464c", { at: [0, 0.36, -1.36] }, 0.02);
  bar(
    a.part("fork", [0, 0.9, 0.82]),
    [0.34, 0.98, 0.78],
    [-0.34, 0.98, 0.78],
    0.035,
    PALETTE.ink,
    0
  );
  wheel(a, "frontWheel", [0, 0.25, 1.1], 0.25, 0.16);
  [1, -1].forEach((side) => {
    wheel(a, "wheel", [side * 0.6, 0.27, -0.82], 0.27, 0.17);
    f.box([0.2, 0.06, 0.62], AUTO_GREEN, { at: [side * 0.6, 0.58, -0.82] }, 0.02);
    a.part("brake").box([0.18, 0.18, 0.12], "#ffffff", { at: [side * 0.56, 0.68, -1.36] }, 0.02);
    bar(f, [side * 0.52, 1.2, 0.86], [side * 0.68, 1.24, 0.86], 0.02, PALETTE.ink, 0);
    f.box([0.05, 0.17, 0.12], "#45464c", { at: [side * 0.69, 1.24, 0.86] }, 0.015);
  });
  lamps(a, 0.6, 0.86, 0.92, -1.36, 0.12);
  seatedPerson(a, [0, 0.72, 0.36], {
    hands: [0.28, 0.99, 0.76],
    feet: [0.2, 0.45, 0.72],
    head: "cap",
    lean: 0.05,
  });
  return a.build();
};

const buildScooter = () => {
  const a = new Assembly();
  const paint = a.part("paint");
  const f = a.part("fixed");
  // Tail, seat and step-through floor.
  paint.add(taper([0.42, 0.36, 0.86], 0.8, 0.86, 0.02), "#ffffff", { at: [0, 0.54, -0.42] }, 0.035);
  f.add(taper([0.34, 0.12, 0.78], 0.86, 0.94), SEAT, { at: [0, 0.79, -0.34] }, 0.03);
  f.box([0.38, 0.07, 0.5], "#4a4b50", { at: [0, 0.3, 0.2] }, 0.025);
  // Apron and steering head.
  paint.add(
    taper([0.46, 0.66, 0.12], 0.74, 1, 0.02),
    "#ffffff",
    {
      at: [0, 0.64, 0.5],
      rotate: [-0.18, 0, 0],
    },
    0.035
  );
  const fork = a.part("fork", [0, 0.9, 0.5]);
  const mudguard = a.part("fork", [0, 0.9, 0.62]);
  mudguard.add(taper([0.17, 0.1, 0.44], 0.8, 0.7), PALETTE.paper, { at: [0, 0.5, 0.68] }, 0.025);
  fork.add(taper([0.32, 0.2, 0.2], 0.8, 0.8), PALETTE.paper, { at: [0, 1, 0.46] }, 0.03);
  fork.sphere(0.09, LAMP, { at: [0, 1, 0.58] }, 0.015);
  bar(fork, [0.36, 1.06, 0.36], [-0.36, 1.06, 0.36], 0.03, PALETTE.ink, 0.015);
  [1, -1].forEach((side) => {
    bar(fork, [side * 0.24, 1.06, 0.4], [side * 0.3, 1.24, 0.42], 0.014, PALETTE.ink, 0);
    fork.box([0.14, 0.1, 0.03], "#53565c", { at: [side * 0.3, 1.27, 0.42] }, 0.015);
  });
  wheel(a, "frontWheel", [0, 0.24, 0.68], 0.24, 0.12);
  wheel(a, "wheel", [0, 0.24, -0.62], 0.24, 0.13);
  a.part("brake").box([0.24, 0.12, 0.1], "#ffffff", { at: [0, 0.68, -0.86] }, 0.02);
  bar(f, [0.14, 0.78, -0.72], [0.14, 0.82, -0.92], 0.02, STEEL, 0);
  bar(f, [-0.14, 0.78, -0.72], [-0.14, 0.82, -0.92], 0.02, STEEL, 0);
  f.box([0.28, 0.1, 0.03], PALETTE.paper, { at: [0, 0.52, -0.9] }, 0);
  lamps(a, 0.21, 0.72, 0.55, -0.82, 0.09);
  seatedPerson(a, [0, 0.82, -0.26], {
    hands: [0.32, 1.08, 0.34],
    feet: [0.14, 0.38, 0.22],
    head: "helmet",
  });
  return a.build();
};

const buildBus = () => {
  const a = new Assembly();
  const f = a.part("fixed");
  f.box([2.4, 1.15, 9.2], BUS_RED, { at: [0, 0.98, 0] }, 0.07);
  f.box([2.42, 0.16, 9.22], BUS_WHITE, { at: [0, 1.1, 0] }, 0);
  f.box([2.34, 0.85, 9.1], GLASS, { at: [0, 1.95, 0] }, 0.06);
  f.box([2.4, 0.4, 9.2], BUS_WHITE, { at: [0, 2.56, 0] }, 0.07);
  f.add(taper([2.3, 0.14, 9], 0.92, 0.97), BUS_WHITE, { at: [0, 2.83, 0] }, 0.05);
  // Window posts.
  [-3.5, -2.35, -1.2, -0.05, 1.1, 2.25].forEach((z) => {
    f.box([2.38, 0.86, 0.12], BUS_RED, { at: [0, 1.95, z] }, 0);
  });
  // Roof: red shoulders, two hatches, and the name in both scripts.
  [1, -1].forEach((side) => {
    f.box([0.26, 0.03, 8.5], BUS_RED, { at: [side * 0.86, 2.9, 0] }, 0);
  });
  f.box([1, 0.16, 1.1], "#d9d2c2", { at: [0, 2.96, -3.5] }, 0.04);
  [-0.2, 0.2].forEach((x) => f.box([0.2, 0.02, 0.8], "#8d897f", { at: [x, 3.05, -3.5] }, 0));
  f.box([0.8, 0.1, 0.8], "#d9d2c2", { at: [0, 2.94, 3.7] }, 0.04);
  const roof = [0, 2.905, 0] as Vec3;
  letter(f, "बस", 0.15, BUS_RED, [roof[0], roof[1], 1.65], [0, 0, -1], [1, 0, 0]);
  letter(f, "BUS", 0.15, BUS_RED, [roof[0], roof[1], -1.35], [0, 0, -1], [1, 0, 0]);
  // Destination board, sides and tail.
  f.box([2.24, 0.34, 0.08], PALETTE.ink, { at: [0, 2.56, 4.62] }, 0);
  letter(f, "नगर बस", 0.032, PALETTE.mustard, [-0.48, 2.56, 4.67], [1, 0, 0], [0, -1, 0]);
  letter(f, "CITY BUS", 0.026, PALETTE.mustard, [0.58, 2.56, 4.67], [1, 0, 0], [0, -1, 0]);
  [1, -1].forEach((side) => {
    const right: Vec3 = [0, 0, -side];
    letter(f, "नगर बस", 0.06, BUS_RED, [side * 1.215, 2.56, side * 1.4], right, [0, -1, 0]);
    letter(f, "CITY BUS", 0.05, BUS_RED, [side * 1.215, 2.56, side * -1.4], right, [0, -1, 0]);
    f.box([0.3, 0.2, 0.1], LAMP, { at: [side * 0.9, 0.78, 4.62] }, 0.025);
    f.box([0.05, 0.32, 0.18], "#33343a", { at: [side * 1.33, 2.1, 4.5] }, 0.02);
    wheel(a, "frontWheel", [side * 1.08, 0.46, 2.9], 0.46, 0.3);
    wheel(a, "wheel", [side * 1.08, 0.46, -2.7], 0.46, 0.3);
    a.part("brake").box([0.24, 0.42, 0.12], "#ffffff", { at: [side * 1, 1.1, -4.62] }, 0.025);
    // A high pair as well, for the camera above.
    a.part("brake").box([0.4, 0.14, 0.16], "#ffffff", { at: [side * 0.7, 2.82, -4.54] }, 0.02);
  });
  // Doors on the kerb side.
  [3.55, -1.78].forEach((z) => {
    f.box([0.04, 1.75, 0.92], "#e8dfca", { at: [1.2, 1.42, z] }, 0.02);
    f.box([0.05, 1.2, 0.34], GLASS, { at: [1.21, 1.6, z + 0.21] }, 0);
    f.box([0.05, 1.2, 0.34], GLASS, { at: [1.21, 1.6, z - 0.21] }, 0);
  });
  f.box([2.44, 0.24, 0.16], "#45464c", { at: [0, 0.5, 4.62] }, 0.03);
  f.box([2.44, 0.24, 0.16], "#45464c", { at: [0, 0.5, -4.62] }, 0.03);
  f.box([1.5, 0.5, 0.05], GLASS, { at: [0, 2.0, -4.6] }, 0);
  lamps(a, 1.14, 2.74, 4.5, -4.5, 0.2);
  a.part("person").sphere(0.2, SKIN, { at: [-0.62, 2.05, 4.5] }, 0.02);
  a.part("person").dome(0.21, KHAKI, { at: [-0.62, 2.1, 4.48] }, 0);
  a.part("shirt").box([0.5, 0.26, 0.14], "#ffffff", { at: [-0.62, 1.74, 4.54] }, 0);
  return a.build();
};

const buildBicycle = () => {
  const a = new Assembly();
  const paint = a.part("paint");
  const f = a.part("fixed");
  (["wheel", "frontWheel"] as const).forEach((part) => {
    const at: Vec3 = [0, 0.34, part === "wheel" ? -0.52 : 0.54];
    const b = a.part(part, at);
    b.add(
      new THREE.TorusGeometry(0.31, 0.035, 5, 14),
      RUBBER,
      { at, rotate: [0, Math.PI / 2, 0] },
      0.02
    );
    b.box([0.02, 0.6, 0.03], STEEL, { at }, 0);
    b.box([0.02, 0.03, 0.6], STEEL, { at }, 0);
  });
  const seat: Vec3 = [0, 0.8, -0.2];
  const crank: Vec3 = [0, 0.36, -0.02];
  const head: Vec3 = [0, 0.82, 0.4];
  bar(paint, seat, crank, 0.035, "#ffffff");
  bar(paint, head, crank, 0.035, "#ffffff");
  bar(paint, seat, head, 0.035, "#ffffff");
  bar(paint, crank, [0, 0.34, -0.52], 0.03, "#ffffff");
  bar(paint, seat, [0, 0.34, -0.52], 0.03, "#ffffff");
  f.box([0.18, 0.07, 0.28], SEAT, { at: [0, 0.88, -0.22] }, 0.02);
  // Carrier with a bundle, which also gives the bike some body from above.
  f.box([0.2, 0.04, 0.44], "#53565c", { at: [0, 0.74, -0.62] }, 0.015);
  f.box([0.34, 0.2, 0.36], "#c69a5b", { at: [0, 0.86, -0.64] }, 0.03);
  f.box([0.36, 0.21, 0.05], "#7c4a33", { at: [0, 0.86, -0.64] }, 0);
  a.part("brake").box([0.1, 0.08, 0.05], "#ffffff", { at: [0, 0.66, -0.87] }, 0.015);
  const fork = a.part("fork", [0, 0.8, 0.42]);
  bar(fork, [0, 0.98, 0.38], [0, 0.34, 0.54], 0.03, STEEL);
  bar(fork, [0.27, 1.02, 0.34], [-0.27, 1.02, 0.34], 0.025, PALETTE.ink, 0.012);
  fork.sphere(0.06, LAMP, { at: [0, 0.94, 0.47] }, 0.012);
  seatedPerson(a, [0, 0.9, -0.2], {
    hands: [0.24, 1.05, 0.32],
    feet: [0.13, 0.34, 0.06],
    head: "hair",
    lean: 0.2,
  });
  // A loose cotton scarf, bright against the road.
  a.part("person").box([0.36, 0.08, 0.26], PALETTE.coral, { at: [0, 1.42, -0.1] }, 0.02);
  return a.build();
};

/** A big key, bow up and tip at the origin, so it also works as an arrow at the vehicle. */
const buildMarker = () => {
  const b = new ToonBuilder();
  const ring = new THREE.TorusGeometry(0.34, 0.12, 6, 14);
  b.add(ring, PALETTE.mustard, { at: [0, 1.36, 0] }, 0.07);
  b.box([0.2, 0.62, 0.17], PALETTE.mustard, { at: [0, 0.74, 0] }, 0.07);
  b.box([0.24, 0.13, 0.14], PALETTE.mustard, { at: [0.2, 0.82, 0] }, 0.07);
  b.box([0.18, 0.13, 0.14], PALETTE.mustard, { at: [0.17, 0.6, 0] }, 0.07);
  b.add(
    new THREE.ConeGeometry(0.42, 0.46, 3),
    PALETTE.mustard,
    {
      at: [0, 0.23, 0],
      rotate: [Math.PI, 0, 0],
      scale: [1, 1, 0.5],
    },
    0.07
  );
  return b.build();
};

const VERTEX_HEAD = /* glsl */ `
  attribute float part;
  attribute vec3 pivot;
  attribute vec4 lampState;
  attribute vec3 motion;
  vec3 placePart(vec3 p) {
    if (part > 1.5 && part < 3.5) return p * motion.z;
    if (part > 6.5) {
      vec3 q = p - pivot;
      if (part < 8.5) {
        float c = cos(motion.y), s = sin(motion.y);
        q.yz = vec2(c * q.y - s * q.z, s * q.y + c * q.z);
      }
      if (part > 7.5) {
        float c = cos(motion.x), s = sin(motion.x);
        q.xz = vec2(c * q.x + s * q.z, c * q.z - s * q.x);
      }
      return q + pivot;
    }
    return p;
  }
`;

const COLOR_VERTEX = /* glsl */ `
  vColor = color;
  vGlow = 0.0;
  if (part > 0.5 && part < 1.5) vColor *= paintColor;
  if (part > 2.5 && part < 3.5) vColor *= shirtColor;
  if (part > 3.5 && part < 6.5) {
    float lit = part < 4.5 ? lampState.x : part < 5.5 ? lampState.y : lampState.z;
    vec3 off = part < 4.5 ? vec3(0.35, 0.03, 0.03) : vec3(0.6, 0.25, 0.05);
    vec3 on = part < 4.5 ? vec3(1.0, 0.08, 0.04) : vec3(1.0, 0.45, 0.02);
    vColor = mix(off, on, lit);
    vGlow = lit;
  }
`;

const patch = (material: THREE.Material, colored: boolean) => {
  material.onBeforeCompile = (shader) => {
    const extra = colored
      ? "attribute vec3 paintColor;\nattribute vec3 shirtColor;\nvarying float vGlow;\n"
      : "";
    shader.vertexShader = (VERTEX_HEAD + extra + shader.vertexShader).replace(
      "#include <begin_vertex>",
      "vec3 transformed = placePart(position);"
    );
    if (!colored) return;
    shader.vertexShader = shader.vertexShader.replace("#include <color_vertex>", COLOR_VERTEX);
    shader.fragmentShader = `varying float vGlow;\n${shader.fragmentShader}`.replace(
      "#include <emissivemap_fragment>",
      "totalEmissiveRadiance += vColor * vGlow * 0.9;"
    );
  };
  material.customProgramCacheKey = () => `boring-vehicle-${colored}`;
  return material;
};

/** Markers always face the camera, whatever its yaw and pitch. */
const billboard = (material: THREE.Material, behind: number) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <project_vertex>",
      `vec4 mvPosition = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
      mvPosition.xyz += transformed;
      mvPosition.xyz *= 1.0 - ${behind.toFixed(2)} / mvPosition.z;
      gl_Position = projectionMatrix * mvPosition;`
    );
  };
  material.customProgramCacheKey = () => `boring-vehicle-marker-${behind}`;
  return material;
};

type Fleet = {
  kind: VehicleKind;
  fill: THREE.InstancedMesh;
  ink: THREE.InstancedMesh;
  lampState: THREE.InstancedBufferAttribute;
  motion: THREE.InstancedBufferAttribute;
  paint: THREE.InstancedBufferAttribute;
  shirt: THREE.InstancedBufferAttribute;
};

/** Smoothed, purely visual state per pool slot. */
type Sway = { speed: number; heading: number; roll: number; pitch: number; spin: number };

const BUILDERS: Record<
  VehicleKind,
  () => { fill: THREE.BufferGeometry; ink: THREE.BufferGeometry }
> = {
  hatchback: buildHatchback,
  auto: buildAuto,
  scooter: buildScooter,
  bus: buildBus,
  bicycle: buildBicycle,
};
const WHEEL_RADIUS: Record<VehicleKind, number> = {
  hatchback: 0.31,
  auto: 0.26,
  scooter: 0.24,
  bus: 0.46,
  bicycle: 0.34,
};
/** Cars roll out of a bend a little; two-wheelers lean into it. */
const LEAN: Record<VehicleKind, number> = {
  hatchback: 0.008,
  auto: 0.012,
  scooter: -0.075,
  bus: 0.007,
  bicycle: -0.07,
};
/** The simulation pools 48 vehicles; the rest is slack. */
const CAPACITY = 64;

const toColors = (hex: string[]) => hex.map((value) => new THREE.Color(value));

/** At most twelve draw calls for every vehicle: one fill and one hull per kind, plus the marker. */
export const createVehicles = ({ shadows }: { shadows: boolean }): VehiclesHandle => {
  const group = new THREE.Group();
  group.name = "vehicles";
  const body = patch(toonMaterial(), true);
  const outline = patch(inkMaterial(), false);
  const depth = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), false);
  const paints = Object.fromEntries(KINDS.map((kind) => [kind, toColors(PAINTS[kind])])) as Record<
    VehicleKind,
    THREE.Color[]
  >;
  const shirts = toColors(SHIRTS);
  const khaki = new THREE.Color(KHAKI);
  const playerShirt = new THREE.Color(PALETTE.mustard);

  const fleets: Fleet[] = KINDS.map((kind) => {
    const geometry = BUILDERS[kind]();
    const attribute = (size: number) => {
      const buffer = new THREE.InstancedBufferAttribute(new Float32Array(CAPACITY * size), size);
      buffer.setUsage(THREE.DynamicDrawUsage);
      return buffer;
    };
    const lampState = attribute(4);
    const motion = attribute(3);
    const paint = attribute(3);
    const shirt = attribute(3);
    [geometry.fill, geometry.ink].forEach((part) => {
      part.setAttribute("lampState", lampState);
      part.setAttribute("motion", motion);
    });
    geometry.fill.setAttribute("paintColor", paint);
    geometry.fill.setAttribute("shirtColor", shirt);
    const fill = new THREE.InstancedMesh(geometry.fill, body, CAPACITY);
    const ink = new THREE.InstancedMesh(geometry.ink, outline, CAPACITY);
    ink.instanceMatrix = fill.instanceMatrix;
    fill.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    fill.castShadow = shadows;
    fill.receiveShadow = shadows;
    fill.customDepthMaterial = depth;
    [fill, ink].forEach((mesh) => {
      // Instances are spread around the player, so one bounding sphere would never cull.
      mesh.frustumCulled = false;
      mesh.count = 0;
      group.add(mesh);
    });
    return { kind, fill, ink, lampState, motion, paint, shirt };
  });

  const markerParts = buildMarker();
  const markerFill = new THREE.InstancedMesh(
    markerParts.fill,
    billboard(new THREE.MeshBasicMaterial({ color: PALETTE.mustard }), 0),
    CAPACITY
  );
  const markerInk = new THREE.InstancedMesh(
    markerParts.ink,
    billboard(inkMaterial(), 0.3),
    CAPACITY
  );
  markerInk.instanceMatrix = markerFill.instanceMatrix;
  [markerFill, markerInk].forEach((mesh) => {
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
  });

  const sways: Sway[] = [];
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const one = new THREE.Vector3(1, 1, 1);
  let time = 0;

  const swayOf = (vehicle: Vehicle, dt: number) => {
    let sway = sways[vehicle.id];
    if (!sway) {
      sway = { speed: vehicle.speed, heading: vehicle.heading, roll: 0, pitch: 0, spin: 0 };
      sways[vehicle.id] = sway;
    }
    if (dt <= 0) return sway;
    let turned = (vehicle.heading - sway.heading) % (Math.PI * 2);
    if (turned > Math.PI) turned -= Math.PI * 2;
    if (turned < -Math.PI) turned += Math.PI * 2;
    // A recycled slot jumps to a new pose; that is not cornering.
    const rate = Math.abs(turned) > 0.5 ? 0 : turned / dt;
    const push = Math.max(-7, Math.min(7, rate * vehicle.speed));
    const surge = Math.max(-9, Math.min(9, (vehicle.speed - sway.speed) / dt));
    const ease = 1 - Math.exp(-dt * 7);
    sway.roll += (push * LEAN[vehicle.kind] - sway.roll) * ease;
    sway.pitch += (-surge * 0.006 - sway.pitch) * ease;
    sway.spin = (sway.spin + (vehicle.speed / WHEEL_RADIUS[vehicle.kind]) * dt) % (Math.PI * 2);
    sway.speed = vehicle.speed;
    sway.heading = vehicle.heading;
    return sway;
  };

  const write = (fleet: Fleet, vehicle: Vehicle, player: Player, dt: number) => {
    const index = fleet.fill.count;
    if (index >= CAPACITY) return;
    const sway = swayOf(vehicle, dt);
    euler.set(sway.pitch, vehicle.heading, sway.roll);
    matrix.compose(position.set(vehicle.x, ROAD_Y, vehicle.z), quaternion.setFromEuler(euler), one);
    fleet.fill.setMatrixAt(index, matrix);
    const blink = time % 0.8 < 0.45;
    fleet.lampState.setXYZW(
      index,
      vehicle.braking && vehicle.occupied ? 1 : 0,
      blink && vehicle.indicator < 0 ? 1 : 0,
      blink && vehicle.indicator > 0 ? 1 : 0,
      0
    );
    fleet.motion.setXYZ(index, vehicle.steer, sway.spin, vehicle.occupied ? 1 : 0);
    const choices = paints[vehicle.kind];
    const paint = choices[Math.min(choices.length - 1, Math.floor(vehicle.tint * choices.length))];
    fleet.paint.setXYZ(index, paint.r, paint.g, paint.b);
    const uniform = vehicle.kind === "auto" || vehicle.kind === "bus";
    // A second, unrelated pick from the same number.
    const pick = Math.floor(((vehicle.tint * 37.7) % 1) * shirts.length);
    const shirt = vehicle === player.vehicle ? playerShirt : uniform ? khaki : shirts[pick];
    fleet.shirt.setXYZ(index, shirt.r, shirt.g, shirt.b);
    fleet.fill.count = index + 1;
  };

  const mark = (vehicle: Vehicle) => {
    const index = markerFill.count;
    if (index >= CAPACITY) return;
    const lift = VEHICLE_SPECS[vehicle.kind].height + 0.45 + Math.sin(time * 3.4) * 0.16;
    matrix.makeTranslation(vehicle.x, lift, vehicle.z);
    markerFill.setMatrixAt(index, matrix);
    markerFill.count = index + 1;
  };

  return {
    group,
    update(vehicles, player, dt) {
      time += dt;
      fleets.forEach((fleet) => (fleet.fill.count = 0));
      markerFill.count = 0;
      vehicles.forEach((vehicle) => {
        if (!vehicle.active) return;
        write(fleets[KINDS.indexOf(vehicle.kind)], vehicle, player, dt);
        if (vehicle.consented && !vehicle.occupied) mark(vehicle);
      });
      fleets.forEach((fleet) => {
        fleet.ink.count = fleet.fill.count;
        fleet.fill.visible = fleet.fill.count > 0;
        fleet.ink.visible = fleet.fill.visible;
        if (!fleet.fill.visible) return;
        fleet.fill.instanceMatrix.needsUpdate = true;
        fleet.lampState.needsUpdate = true;
        fleet.motion.needsUpdate = true;
        fleet.paint.needsUpdate = true;
        fleet.shirt.needsUpdate = true;
      });
      markerInk.count = markerFill.count;
      markerFill.visible = markerFill.count > 0;
      markerInk.visible = markerFill.visible;
      markerFill.instanceMatrix.needsUpdate = markerFill.visible;
    },
    dispose() {
      group.children.forEach((child) => {
        const mesh = child as THREE.InstancedMesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        mesh.dispose();
      });
      depth.dispose();
      group.clear();
    },
  };
};
