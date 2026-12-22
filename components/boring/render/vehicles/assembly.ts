import * as THREE from "three";

import type { Vec3 } from "lib/boring/contract";

import { SolidBuilder, type Transform } from "../materials";
import { fewer, sketching } from "./shapes";

/** What a vertex belongs to. The shader moves and lights each part per instance. */
export const PART = {
  body: 0,
  paint: 1,
  head: 2,
  /** Dim while the engine runs, bright when braking. */
  tail: 3,
  left: 4,
  right: 5,
  /** Handlebars and forks: turn with the wheel but do not roll. */
  fork: 6,
  wheel: 7,
  frontWheel: 8,
  crank: 9,
} as const;
export type Part = keyof typeof PART;

type Finish = "paint" | "glass" | "chrome" | "plastic" | "rubber" | "canvas" | "lamp";
/** Roughness and metalness. */
export const FINISH: Record<Finish, [number, number]> = {
  paint: [0.3, 0.6],
  glass: [0.06, 0.1],
  chrome: [0.22, 1],
  plastic: [0.55, 0],
  rubber: [0.92, 0],
  canvas: [0.8, 0],
  lamp: [0.15, 0],
};

export const COLORS = {
  glass: "#0d1216",
  rubber: "#1b1b1e",
  plastic: "#222327",
  steel: "#c3c6c6",
  alloy: "#a9adb0",
  seat: "#26211f",
  gap: "#0f1012",
  plate: "#e9e6da",
} as const;

const SMALL = 0.16;
const THIN = 0.03;

/** Leaves out what could not be made out from where the simpler models are used. */
class SketchBuilder extends SolidBuilder {
  add(source: THREE.BufferGeometry, color: string, transform?: Transform) {
    source.computeBoundingBox();
    const { x, y, z } = source.boundingBox!.getSize(new THREE.Vector3());
    const [, middle, longest] = [x, y, z].sort((a, b) => a - b);
    return longest < SMALL || middle < THIN ? this : super.add(source, color, transform);
  }

  cylinder(
    top: number,
    bottom: number,
    height: number,
    sides: number,
    color: string,
    transform?: Transform
  ) {
    return super.cylinder(top, bottom, height, fewer(sides, 8), color, transform);
  }
}

/** Gathers the parts of one kind of vehicle into a single geometry. */
export class Assembly {
  private readonly pieces: { part: Part; pivot: Vec3; builder: SolidBuilder }[] = [];

  part(part: Part, finish: Finish, pivot: Vec3 = [0, 0, 0]) {
    // Lamps are small but glow, so they stay.
    const Builder = sketching() && finish !== "lamp" ? SketchBuilder : SolidBuilder;
    const builder = new Builder().setSurface(...FINISH[finish]);
    this.pieces.push({ part, pivot, builder });
    return builder;
  }

  build() {
    const built = this.pieces.map(({ builder, ...piece }) => ({
      ...piece,
      solid: builder.build(),
    }));
    const total = built.reduce((sum, { solid }) => sum + solid.getAttribute("position").count, 0);
    const merged = new THREE.BufferGeometry();
    (["position", "normal", "color", "surface"] as const).forEach((name) => {
      const size = name === "surface" ? 2 : 3;
      const data = new Float32Array(total * size);
      let offset = 0;
      built.forEach(({ solid }) => {
        const { array } = solid.getAttribute(name);
        data.set(array, offset);
        offset += array.length;
      });
      merged.setAttribute(name, new THREE.BufferAttribute(data, size));
    });
    const parts = new Float32Array(total * 4);
    let at = 0;
    built.forEach(({ part, pivot, solid }) => {
      const end = at + solid.getAttribute("position").count;
      for (; at < end; at += 1) parts.set([...pivot, PART[part]], at * 4);
      solid.dispose();
    });
    merged.setAttribute("part", new THREE.BufferAttribute(parts, 4));
    return merged;
  }
}

type WheelOptions = {
  part: "wheel" | "frontWheel";
  at: Vec3;
  radius: number;
  width: number;
  /** Outer side of the rim, or 0 when both sides show. */
  side: 1 | -1 | 0;
  spokes: number;
  rim?: string;
};

/** A tyre with a rounded tread, a dished rim and spokes. */
export const addWheel = (assembly: Assembly, options: WheelOptions) => {
  const { part, at, radius, width, side, spokes, rim = COLORS.alloy } = options;
  const half = width / 2;
  const inner = radius * 0.66;
  if (sketching()) {
    // Spokes and the dark between them, run together.
    const spun = `#${new THREE.Color(rim).multiplyScalar(0.4).getHexString()}`;
    const builder = assembly.part(part, "rubber", at);
    builder.cylinder(radius, radius, width, 22, COLORS.rubber, {
      at,
      rotate: [0, 0, Math.PI / 2],
    });
    (side ? [side] : [1, -1]).forEach((s) =>
      builder.add(new THREE.CircleGeometry(inner, 8).rotateY((s * Math.PI) / 2), spun, {
        at: [at[0] + s * (half + 0.006), at[1], at[2]],
      })
    );
    return;
  }
  const tread: [number, number][] = [
    [inner, -half * 0.8],
    [radius * 0.88, -half],
    [radius * 0.985, -half * 0.68],
    [radius, 0],
    [radius * 0.985, half * 0.68],
    [radius * 0.88, half],
    [inner, half * 0.8],
  ];
  const lathe = (points: [number, number][], segments = 18) =>
    new THREE.LatheGeometry(
      points.map(([r, x]) => new THREE.Vector2(r, x)),
      segments
    ).rotateZ(-Math.PI / 2);
  assembly.part(part, "rubber", at).add(lathe(tread), COLORS.rubber, { at });
  const metal = assembly.part(part, "chrome", at).setSurface(0.38, 0.8);
  const dark = assembly.part(part, "plastic", at);
  (side ? [side] : [1, -1]).forEach((s) => {
    const face = (points: [number, number][]) =>
      lathe(
        s > 0
          ? points.map(([r, x]) => [r, x * half])
          : (points.map(([r, x]) => [r, -x * half]).reverse() as [number, number][]),
        16
      );
    metal.add(
      face(
        [
          [inner * 0.86, 0.35],
          [inner * 0.93, 0.78],
          [inner * 1.03, 0.82],
        ].reverse() as [number, number][]
      ),
      rim,
      { at }
    );
    dark.add(new THREE.CircleGeometry(inner * 0.9, 16).rotateY((s * Math.PI) / 2), "#131416", {
      at: [at[0] + s * half * 0.3, at[1], at[2]],
    });
    metal.add(
      new THREE.CylinderGeometry(inner * 0.2, inner * 0.26, half * 0.5, 10).rotateZ(
        (-s * Math.PI) / 2
      ),
      rim,
      { at: [at[0] + s * half * 0.5, at[1], at[2]] }
    );
    for (let i = 0; i < spokes; i += 1) {
      const angle = (i / spokes) * Math.PI * 2;
      metal.box([half * 0.24, inner * 0.72, inner * (spokes > 6 ? 0.1 : 0.24)], rim, {
        at: [
          at[0] + s * half * 0.55,
          at[1] + Math.cos(angle) * inner * 0.52,
          at[2] + Math.sin(angle) * inner * 0.52,
        ],
        rotate: [angle, 0, 0],
      });
    }
  });
};

const GLYPHS: Record<string, string[]> = {
  "0": ["111", "101", "101", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "010", "010", "111"],
  "2": ["111", "001", "001", "111", "100", "100", "111"],
  "4": ["101", "101", "101", "111", "001", "001", "001"],
  "6": ["111", "100", "100", "111", "101", "101", "111"],
  "7": ["111", "001", "001", "010", "010", "010", "010"],
  "8": ["111", "101", "101", "111", "101", "101", "111"],
  "9": ["111", "101", "101", "111", "001", "001", "111"],
  B: ["1110", "1001", "1001", "1110", "1001", "1001", "1110"],
  C: ["0110", "1001", "1000", "1000", "1000", "1001", "0110"],
  I: ["1", "1", "1", "1", "1", "1", "1"],
  L: ["1000", "1000", "1000", "1000", "1000", "1000", "1111"],
  P: ["1110", "1001", "1001", "1110", "1000", "1000", "1000"],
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

/** Flat lettering, one rectangle per run of pixels, facing `yaw` from its centre at `at`. */
export const addText = (
  b: SolidBuilder,
  text: string,
  pixel: number,
  color: string,
  at: Vec3,
  yaw: number
) => {
  if (sketching()) return;
  const widths = [...text].map((c) => GLYPHS[c][0].length + (isLatin(c) ? 1 : 0));
  const total = widths.reduce((sum, width) => sum + width, 0);
  let start = -total / 2;
  [...text].forEach((c, index) => {
    GLYPHS[c].forEach((row, y) => {
      for (let x = 0; x < row.length; x += 1) {
        if (row[x] !== "1") continue;
        const from = x;
        while (row[x + 1] === "1") x += 1;
        const across = (start + (from + x + 1) / 2) * pixel;
        b.add(new THREE.PlaneGeometry((x - from + 1) * pixel, pixel), color, {
          at: [
            at[0] + Math.cos(yaw) * across,
            at[1] + (3 - y) * pixel,
            at[2] - Math.sin(yaw) * across,
          ],
          rotate: [0, yaw, 0],
        });
      }
    });
    start += widths[index];
  });
};

/** A number plate in a made-up format that no real vehicle carries. */
export const addPlate = (
  assembly: Assembly,
  at: Vec3,
  facing: 1 | -1,
  text: string,
  wide = 0.42
) => {
  const b = assembly.part("body", "plastic");
  b.box([wide + 0.02, 0.125, 0.012], COLORS.plastic, { at });
  b.box([wide, 0.105, 0.014], COLORS.plate, { at });
  const spot: Vec3 = [at[0], at[1], at[2] + facing * 0.0125];
  addText(b, text, wide / 48, "#17181d", spot, facing > 0 ? 0 : Math.PI);
};
