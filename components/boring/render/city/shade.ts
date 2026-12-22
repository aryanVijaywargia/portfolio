import * as THREE from "three";

import { SUN } from "../sun";
import type { Field } from "./field";

const { smoothstep } = THREE.MathUtils;

const TEXEL = 0.5;
/** Metres per unit of the red channel, which holds a height. */
const TALLEST = 25.5;

type Block = {
  x: number;
  z: number;
  heading: number;
  width: number;
  depth: number;
  height: number;
};
type Spot = { x: number; z: number; r: number; height: number };
type Contact = { x: number; z: number; r: number; strength: number };

/**
 * The still part of the light, drawn once from above, two texels a metre:
 * red is the height up to which a point is in the shadow of a building or tree, green is how much
 * open sky the ground sees, blue the distance to the kerb and alpha the distance to the shore.
 * It gives every surface its long evening shadows, at any distance and on any device.
 */
export class Shade {
  private readonly blocks: Block[] = [];
  private readonly spots: Spot[] = [];
  private readonly contacts: Contact[] = [];

  block(block: Block) {
    this.blocks.push(block);
  }

  tree(x: number, z: number, r: number, height: number) {
    this.spots.push({ x, z, r, height });
  }

  /** Soft darkening where something small meets the ground. */
  contact(x: number, z: number, r: number, strength = 0.5) {
    this.contacts.push({ x, z, r, strength });
  }

  build(field: Field) {
    const nx = Math.floor((field.nx - 1) / TEXEL);
    const nz = Math.floor((field.nz - 1) / TEXEL);
    const { minX, minZ } = field;
    const count = nx * nz;
    const tops = new Float32Array(count);
    const cover = new Float32Array(count);
    const around = (
      x: number,
      z: number,
      reach: number,
      visit: (cell: number, dx: number, dz: number) => void
    ) => {
      const i0 = Math.max(0, Math.floor((x - reach - minX) / TEXEL));
      const i1 = Math.min(nx - 1, Math.ceil((x + reach - minX) / TEXEL));
      const j0 = Math.max(0, Math.floor((z - reach - minZ) / TEXEL));
      const j1 = Math.min(nz - 1, Math.ceil((z + reach - minZ) / TEXEL));
      for (let j = j0; j <= j1; j += 1) {
        for (let i = i0; i <= i1; i += 1) {
          visit(j * nx + i, (i + 0.5) * TEXEL + minX - x, (j + 0.5) * TEXEL + minZ - z);
        }
      }
    };
    this.blocks.forEach(({ x, z, heading, width, depth, height }) => {
      const sin = Math.sin(heading);
      const cos = Math.cos(heading);
      around(x, z, Math.hypot(width, depth) / 2, (cell, dx, dz) => {
        const u = Math.abs(dx * cos - dz * sin);
        const v = Math.abs(dx * sin + dz * cos);
        if (u > width / 2 || v > depth / 2) return;
        tops[cell] = Math.max(tops[cell], height);
        cover[cell] = 1;
      });
    });
    this.spots.forEach(({ x, z, r, height }) =>
      around(x, z, r, (cell, dx, dz) => {
        const near = Math.hypot(dx, dz) / r;
        if (near < 1) tops[cell] = Math.max(tops[cell], height * Math.sqrt(1 - near * near * 0.6));
      })
    );

    // March the shadow away from the sun, one row at a time.
    const drift = SUN.x / SUN.z;
    const fall = (TEXEL * SUN.y) / SUN.z;
    for (let j = nz - 2; j >= 0; j -= 1) {
      for (let i = 0; i < nx; i += 1) {
        const from = Math.max(0, Math.min(nx - 1.001, i + drift));
        const k = Math.floor(from);
        const row = (j + 1) * nx + k;
        const shadow = tops[row] + (tops[row + 1] - tops[row]) * (from - k) - fall;
        if (shadow > tops[j * nx + i]) tops[j * nx + i] = shadow;
      }
    }
    blur(cover, nx, nz, 3);
    blur(cover, nx, nz, 2);
    this.contacts.forEach(({ x, z, r, strength }) =>
      around(x, z, r, (cell, dx, dz) => {
        const near = Math.min(1, Math.hypot(dx, dz) / r);
        cover[cell] = Math.min(1, cover[cell] + strength * (1 - near) * (1 - near * 0.5));
      })
    );

    const data = new Uint8Array(count * 4);
    const level = (value: number) => Math.max(0, Math.min(255, value));
    for (let j = 0; j < nz; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const cell = j * nx + i;
        const raster = Math.round(j * TEXEL) * field.nx + Math.round(i * TEXEL);
        data[cell * 4] = level((tops[cell] / TALLEST) * 255);
        data[cell * 4 + 1] = level(255 * (1 - cover[cell] * 0.85));
        data[cell * 4 + 2] = level((field.edge[raster] + 8) * 16);
        data[cell * 4 + 3] = level((field.shore[raster] + 8) * 16);
      }
    }
    const texture = new THREE.DataTexture(data, nx, nz, THREE.RGBAFormat);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    const height = (i: number, j: number) => data[(j * nx + i) * 4] * (TALLEST / 255);
    return {
      texture,
      /** 1 in the sun, 0 behind a building or tree: what the city shader works out per pixel. */
      openSun(x: number, y: number, z: number) {
        const u = Math.max(0, Math.min(nx - 1.001, (x - minX) / TEXEL - 0.5));
        const v = Math.max(0, Math.min(nz - 1.001, (z - minZ) / TEXEL - 0.5));
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const row = (k: number) => height(i, k) + (height(i + 1, k) - height(i, k)) * (u - i);
        return 1 - smoothstep(row(j) + (row(j + 1) - row(j)) * (v - j) - y, 0.1, 0.75);
      },
      /** Corner and size, for turning world positions into texture coordinates. */
      bounds: new THREE.Vector4(minX, minZ, nx * TEXEL, nz * TEXEL),
    };
  }
}

const blur = (values: Float32Array, nx: number, nz: number, reach: number) => {
  const line = new Float32Array(Math.max(nx, nz));
  const pass = (count: number, start: number, step: number) => {
    let sum = 0;
    for (let i = 0; i < count; i += 1) line[i] = values[start + i * step];
    for (let i = -reach; i < count; i += 1) {
      if (i + reach < count) sum += line[i + reach];
      if (i - reach - 1 >= 0) sum -= line[i - reach - 1];
      if (i >= 0) values[start + i * step] = sum / (reach * 2 + 1);
    }
  };
  for (let j = 0; j < nz; j += 1) pass(nx, j * nx, 1);
  for (let i = 0; i < nx; i += 1) pass(nz, i, nx);
};
