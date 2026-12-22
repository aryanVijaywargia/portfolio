import * as THREE from "three";

const SIZE = 512;

/** Repeating smooth noise: `cells` lattice points across the tile. */
const lattice = (cells: number, seed: number) => {
  const values = new Float32Array(cells * cells);
  let state = seed;
  for (let i = 0; i < values.length; i += 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    values[i] = (state >>> 8) / 0xffffff;
  }
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const i = Math.floor(x);
    const j = Math.floor(y);
    let s = x - i;
    let t = y - j;
    s = s * s * (3 - 2 * s);
    t = t * t * (3 - 2 * t);
    const a = values[(j % cells) * cells + (i % cells)];
    const b = values[(j % cells) * cells + ((i + 1) % cells)];
    const c = values[((j + 1) % cells) * cells + (i % cells)];
    const d = values[((j + 1) % cells) * cells + ((i + 1) % cells)];
    return a + (b - a) * s + (c - a + (a - b - c + d) * s) * t;
  };
};

const layered = (cells: number, octaves: number, seed: number) => {
  const layers = Array.from({ length: octaves }, (_, k) => lattice(cells << k, seed + k * 101));
  const total = 2 - 2 ** (1 - octaves);
  return (u: number, v: number) =>
    layers.reduce((sum, layer, k) => sum + layer(u, v) * 0.5 ** k, 0) / total;
};

/** Distance to the border between the two nearest of `cells` squared jittered points. */
const borders = (cells: number, seed: number) => {
  const jitter = lattice(cells * 2, seed);
  const point = (i: number, j: number, axis: number) => {
    const a = (i + cells) % cells;
    const b = (j + cells) % cells;
    return 0.1 + 0.8 * jitter((a * 2 + axis) / (cells * 2), (b * 2 + axis) / (cells * 2));
  };
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const ci = Math.floor(x);
    const cj = Math.floor(y);
    let first = 9;
    let second = 9;
    for (let j = cj - 1; j <= cj + 1; j += 1) {
      for (let i = ci - 1; i <= ci + 1; i += 1) {
        const gap = Math.hypot(i + point(i, j, 0) - x, j + point(i, j, 1) - y);
        if (gap < first) {
          second = first;
          first = gap;
        } else if (gap < second) second = gap;
      }
    }
    return second - first;
  };
};

const finish = (data: Uint8Array, anisotropy: number) => {
  const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};

/**
 * Two repeating textures that every surface in the city is dressed with. Being textures, they fade
 * to their average with distance instead of shimmering.
 *
 * `noise`: broad blotches, finer mottling, crack lines (dark on the line), grit.
 * `bumps`: slopes of the mottling in `rg` and of the grit in `ba`, 0.5 meaning level.
 */
export const createNoise = (anisotropy: number) => {
  const broad = layered(4, 5, 11);
  const mottle = layered(16, 4, 23);
  const cracks = borders(9, 37);
  const grit = layered(128, 2, 51);
  const count = SIZE * SIZE;
  const noise = new Uint8Array(count * 4);
  const heights = [new Float32Array(count), new Float32Array(count)];
  for (let j = 0; j < SIZE; j += 1) {
    for (let i = 0; i < SIZE; i += 1) {
      const u = i / SIZE;
      const v = j / SIZE;
      const at = j * SIZE + i;
      const b = broad(u, v);
      const m = mottle(u, v);
      const g = grit(u, v);
      heights[0][at] = m;
      heights[1][at] = g;
      const line = cracks((u + (m - 0.5) * 0.06 + 1) % 1, (v + (b - 0.5) * 0.12 + 1) % 1);
      noise[at * 4] = Math.max(0, Math.min(255, (b - 0.5) * 420 + 128));
      noise[at * 4 + 1] = Math.max(0, Math.min(255, (m - 0.5) * 380 + 128));
      noise[at * 4 + 2] = Math.min(255, line * 1400);
      noise[at * 4 + 3] = Math.max(0, Math.min(255, (g - 0.5) * 300 + 128));
    }
  }
  const bumps = new Uint8Array(count * 4);
  for (let j = 0; j < SIZE; j += 1) {
    for (let i = 0; i < SIZE; i += 1) {
      const at = j * SIZE + i;
      const right = j * SIZE + ((i + 1) % SIZE);
      const down = ((j + 1) % SIZE) * SIZE + i;
      heights.forEach((height, k) => {
        const scale = k ? 260 : 1100;
        const slope = (to: number) =>
          Math.max(0, Math.min(255, 128 + (height[at] - height[to]) * scale));
        bumps[at * 4 + k * 2] = slope(right);
        bumps[at * 4 + k * 2 + 1] = slope(down);
      });
    }
  }
  return { noise: finish(noise, anisotropy), bumps: finish(bumps, anisotropy) };
};
