import * as THREE from "three";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";

import type { Cell } from "./batch";

const SIZE = 1024;
const inset = (u0: number, v0: number, u1: number, v1: number): Cell => {
  const e = 4 / SIZE;
  return [u0 + e, v0 + e, u1 - e, v1 - e];
};

/** Where each cut-out sits in the leaf texture. */
export const LEAF = {
  spray: inset(0, 0.5, 0.5, 1),
  blossom: inset(0.5, 0.75, 0.75, 1),
  bracts: inset(0.75, 0.75, 1, 1),
  frond: inset(0, 0, 0.25, 0.5),
  blades: inset(0.25, 0.25, 0.625, 0.5),
  broad: inset(0.625, 0.125, 1, 0.5),
  skyline: inset(0.25, 0, 0.625, 0.25),
  /** Solid white, for wood. */
  bark: [0.985, 0.03] as const,
};

type Draw = (g: CanvasRenderingContext2D, random: () => number) => void;

const leaf = (
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  long: number,
  wide: number,
  color: string
) => {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(long * 0.4, -wide, long, 0);
  g.quadraticCurveTo(long * 0.4, wide, 0, 0);
  g.fill();
  g.restore();
};

const green = (random: () => number, low = 70, span = 62) => {
  const v = low + random() * span;
  return `rgb(${v * (0.72 + random() * 0.24)}, ${v}, ${v * 0.42})`;
};

/** A twig fan of slim leaves, as on a neem. */
const spray: Draw = (g, random) => {
  for (let twig = 0; twig < 46; twig += 1) {
    const a = random() * Math.PI * 2;
    const from = random() * 90;
    const long = 90 + random() * 105;
    const bend = (random() - 0.5) * 0.8;
    for (let t = 0; t < 1; t += 0.062) {
      const angle = a + bend * t;
      const r = from + long * t;
      if (r > 226) break;
      const x = 256 + Math.cos(angle) * r;
      const y = 256 + Math.sin(angle) * r;
      const size = 17 + random() * 11;
      [-1, 1].forEach((side) =>
        leaf(g, x, y, angle + side * (0.75 + random() * 0.4), size, 4.6, green(random))
      );
    }
  }
};

/** A spray with flowers over it; `bright` paints one petal from a brightness. */
const blossom =
  (bright: (v: number, tint: number) => string): Draw =>
  (g, random) => {
    g.scale(0.5, 0.5);
    spray(g, random);
    for (let k = 0; k < 150; k += 1) {
      const a = random() * 6.28;
      const r = Math.sqrt(random()) * 205;
      const v = 130 + random() * 85;
      const color = bright(v, random());
      for (let p = 0; p < 4; p += 1) {
        leaf(g, 256 + Math.cos(a) * r, 256 + Math.sin(a) * r, p * 1.57 + a, 17, 8, color);
      }
    }
  };

const frond: Draw = (g, random) => {
  g.strokeStyle = "#8d8a4a";
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(128, 512);
  g.lineTo(128, 14);
  g.stroke();
  for (let y = 496; y > 12; y -= 7) {
    const t = 1 - y / 512;
    const long = 118 * Math.sin(Math.PI * Math.min(0.97, 0.16 + t * 0.84)) ** 0.6;
    [-1, 1].forEach((side) => {
      const angle = -Math.PI / 2 + side * (1.12 - t * 0.55 + (random() - 0.5) * 0.16);
      leaf(g, 128, y, angle, long, 5.5, green(random, 95, 65));
    });
  }
};

const blades: Draw = (g, random) => {
  for (let k = 0; k < 120; k += 1) {
    const x = 40 + random() * 304;
    const lean = (random() - 0.5) * 110 + (x - 192) * 0.35;
    const high = 80 + random() * 168;
    const v = 120 + random() * 90;
    g.fillStyle = `rgb(${v * 0.92}, ${v * 0.88}, ${v * 0.42})`;
    g.beginPath();
    g.moveTo(x - 4, 256);
    g.quadraticCurveTo(x + lean * 0.3, 256 - high * 0.6, x + lean, 256 - high);
    g.quadraticCurveTo(x + lean * 0.3 + 5, 256 - high * 0.5, x + 4, 256);
    g.fill();
  }
};

/** Big glossy leaves, as on a peepal or banana. */
const broad: Draw = (g, random) => {
  for (let k = 0; k < 130; k += 1) {
    const a = random() * 6.28;
    const r = Math.sqrt(random()) * 140;
    leaf(
      g,
      192 + Math.cos(a) * r,
      192 + Math.sin(a) * r,
      a + (random() - 0.5) * 1.6,
      44 + random() * 14,
      19,
      green(random, 80, 85)
    );
  }
};

/** Crowded treetops with a few roofs, for the far banks. */
const skyline: Draw = (g, random) => {
  for (let k = 0; k < 9; k += 1) {
    const w = 18 + random() * 34;
    const h = 60 + random() * 90;
    const v = 120 + random() * 60;
    g.fillStyle = `rgb(${v}, ${v * 0.9}, ${v * 0.78})`;
    g.fillRect(16 + random() * 330, 256 - h, w, h);
  }
  for (let k = 0; k < 420; k += 1) {
    const x = random() * 384;
    const top = 110 + 46 * Math.sin(x * 0.049) + 26 * Math.sin(x * 0.147 + 2);
    const y = top + random() * (256 - top);
    const v = 48 + random() * 42;
    g.fillStyle = `rgb(${v * 0.85}, ${v}, ${v * 0.5})`;
    g.beginPath();
    g.arc(x, y, 9 + random() * 13, 0, 6.3);
    g.fill();
  }
};

export const createLeafTexture = (anisotropy: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  const random = createSeededRandom("leaves");
  const place = (x: number, y: number, w: number, h: number, draw: Draw) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.translate(x, y);
    draw(g, random);
    g.restore();
  };
  place(0, 0, 512, 512, spray);
  place(
    512,
    0,
    256,
    256,
    blossom((v, t) => `rgb(${v}, ${v * (0.24 + t * 0.2)}, ${v * 0.14})`)
  );
  place(
    768,
    0,
    256,
    256,
    blossom((v, t) => `rgb(${v}, ${v * (0.2 + t * 0.2)}, ${v * 0.55})`)
  );
  place(0, 512, 256, 512, frond);
  place(256, 512, 384, 256, blades);
  place(640, 512, 384, 384, broad);
  place(256, 768, 384, 256, skyline);
  g.fillStyle = "#ffffff";
  g.fillRect(970, 960, 54, 64);

  // Empty texels take a leaf colour: black ones would creep in as dark rims at a distance.
  const { data } = g.getImageData(0, 0, SIZE, SIZE);
  const flipped = new Uint8Array(data.length);
  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const from = ((SIZE - 1 - y) * SIZE + x) * 4;
      const to = (y * SIZE + x) * 4;
      const clear = data[from + 3] < 8;
      flipped[to] = clear ? 86 : data[from];
      flipped[to + 1] = clear ? 104 : data[from + 1];
      flipped[to + 2] = clear ? 44 : data[from + 2];
      flipped[to + 3] = data[from + 3];
    }
  }
  const texture = new THREE.DataTexture(flipped, SIZE, SIZE, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};
