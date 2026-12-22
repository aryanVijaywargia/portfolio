import * as THREE from "three";

import type { World } from "lib/boring/world/world";

import { PALETTE } from "../toon";
import { Batch, shade, type Tint } from "./batch";

export type PlantKind = "neem" | "palm" | "gulmohar" | "shrub" | "tuft" | "lamp";

const trunk = (b: Batch, height: number, r: number, tint: Tint) =>
  b.lathe(
    0,
    0,
    0,
    [
      [r * 1.5, 0],
      [r, height * 0.3],
      [r * 0.8, height],
    ],
    5,
    tint,
    { ink: 0.05 }
  );

const DRAW: Record<PlantKind, (b: Batch) => void> = {
  neem: (b) => {
    trunk(b, 3.2, 0.24, PALETTE.trunk);
    b.blob(0, 4.3, 0, 2.1, 1.6, 2.1, PALETTE.leafDark, { ink: 0.09, lump: 0.1 });
    b.blob(0.9, 5, -0.5, 1.4, 1.1, 1.4, PALETTE.leaf, { ink: 0.08 });
    b.blob(-0.9, 5.1, 0.4, 1.3, 1, 1.3, "#6f9950", { ink: 0.08 });
  },
  palm: (b) => {
    b.lathe(
      0,
      0,
      0,
      [
        [0.3, 0],
        [0.2, 0.8],
        [0.17, 5.4],
        [0.24, 5.7],
      ],
      5,
      "#8b6a4c",
      { ink: 0.05 }
    );
    for (let k = 0; k < 8; k += 1) {
      const tint = k % 2 ? "#5f8a43" : "#7aa04c";
      b.within(0, 5.6, 0, (k / 8) * Math.PI * 2 + 0.2, () => {
        // A frond: out and up, then drooping, with a raised midrib.
        const half: [number, number, number][] = [
          [0.14, 0, 0.1],
          [0.44, 0.38, 1.1],
          [0.3, 0.05, 2.2],
          [0.02, -0.85, 3],
        ];
        for (let i = 0; i < 3; i += 1) {
          const [w0, y0, z0] = half[i];
          const [w1, y1, z1] = half[i + 1];
          b.quad([-w1, y1 - 0.16, z1], [0, y1, z1], [0, y0, z0], [-w0, y0 - 0.16, z0], tint);
          b.quad(
            [0, y1, z1],
            [w1, y1 - 0.16, z1],
            [w0, y0 - 0.16, z0],
            [0, y0, z0],
            shade(tint, 0.8)
          );
          const o = 0.09;
          b.inkSheet(
            [-w1 - o, y1 - 0.24, z1 + (i === 2 ? o : 0)],
            [w1 + o, y1 - 0.24, z1 + (i === 2 ? o : 0)],
            [w0 + o, y0 - 0.24, z0],
            [-w0 - o, y0 - 0.24, z0]
          );
        }
      });
    }
    b.blob(0, 5.4, 0, 0.36, 0.3, 0.36, "#b8793c", { ink: 0.04, detail: 0 });
  },
  gulmohar: (b) => {
    trunk(b, 2.8, 0.26, "#7a5a45");
    b.blob(0, 3.9, 0, 2.6, 0.95, 2.6, "#5d8544", { ink: 0.09 });
    b.blob(0.9, 4.5, 0.6, 1.5, 0.62, 1.5, "#dc5b35", { ink: 0.07 });
    b.blob(-1.1, 4.5, 0.2, 1.3, 0.6, 1.3, "#e8743a", { ink: 0.07 });
    b.blob(0.1, 4.6, -1.2, 1.3, 0.6, 1.2, "#d24c33", { ink: 0.07 });
  },
  shrub: (b) => {
    b.blob(0, 0.35, 0, 0.85, 0.6, 0.75, "#6c8f49", { ink: 0.06, detail: 0 });
    b.blob(0.6, 0.25, 0.4, 0.5, 0.42, 0.5, "#86a457", { ink: 0.05, detail: 0 });
  },
  tuft: (b) => {
    for (let k = 0; k < 5; k += 1) {
      const a = k * 1.26;
      const x = Math.sin(a) * 0.2;
      const z = Math.cos(a) * 0.2;
      b.within(x, 0, z, a, () => {
        const tint = k % 2 ? "#8ba05a" : "#a5ad66";
        b.quad(
          [-0.09, 0, 0.02],
          [0.09, 0, 0.02],
          [0.03, 0.42 + k * 0.05, 0.3],
          [-0.03, 0.42 + k * 0.05, 0.3],
          tint
        );
        b.quad(
          [0.09, 0, 0],
          [-0.09, 0, 0],
          [-0.03, 0.42 + k * 0.05, 0.28],
          [0.03, 0.42 + k * 0.05, 0.28],
          tint
        );
      });
    }
  },
  lamp: (b) => {
    // Front (+Z) reaches over the road.
    b.block(0, 0, 0, 0.4, 0.4, 0.5, "#5d6468", { ink: 0.04 });
    b.block(0, 0.5, 0, 0.17, 0.17, 6, "#3e484f", { ink: 0.045 });
    b.block(0, 6.4, 0.75, 0.13, 1.6, 0.13, "#3e484f", { ink: 0.04 });
    b.block(0, 6.28, 1.6, 0.42, 0.85, 0.16, "#fff0b8", { ink: 0.05, top: "#58646a" });
  },
};

type Item = { x: number; y: number; z: number; yaw: number; scale: number; tint: number };
type Kind = {
  fill: THREE.InstancedMesh;
  ink: THREE.InstancedMesh | null;
  matrices: Float32Array;
  colors: Float32Array;
  /** First item of each cell, plus a closing entry. */
  starts: Uint32Array;
};

const CELL = 24;
const HIGH = 7;

/**
 * Trees, shrubs and street lamps. Each kind is one instanced mesh that holds only the cells in
 * view, refilled when that set changes.
 */
export class Plants {
  readonly group = new THREE.Group();
  readonly counts: Record<string, number> = {};
  private readonly items = new Map<PlantKind, Item[]>();
  private readonly kinds: Kind[] = [];
  private readonly nx: number;
  private readonly nz: number;
  private readonly minX: number;
  private readonly minZ: number;
  private visible: Int32Array;
  private previous: Int32Array;
  private previousCount = -1;
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 0);

  constructor(world: World) {
    const { minX, minZ, maxX, maxZ } = world.data.bounds;
    this.minX = minX;
    this.minZ = minZ;
    this.nx = Math.ceil((maxX - minX) / CELL) + 1;
    this.nz = Math.ceil((maxZ - minZ) / CELL) + 1;
    this.visible = new Int32Array(this.nx * this.nz);
    this.previous = new Int32Array(this.nx * this.nz);
  }

  add(kind: PlantKind, x: number, z: number, scale = 1, yaw = 0, tint = 1, y = 0) {
    const list = this.items.get(kind);
    const item = { x, y, z, yaw, scale, tint };
    if (list) list.push(item);
    else this.items.set(kind, [item]);
  }

  build(solid: THREE.Material, ink: THREE.Material | null, shadows: boolean) {
    this.items.forEach((items, name) => {
      const batch = new Batch();
      DRAW[name](batch);
      const geometry = batch.build();
      const cellOf = (item: Item) =>
        Math.floor((item.z - this.minZ) / CELL) * this.nx + Math.floor((item.x - this.minX) / CELL);
      items.sort((a, b) => cellOf(a) - cellOf(b));
      const matrices = new Float32Array(items.length * 16);
      const colors = new Float32Array(items.length * 3);
      const starts = new Uint32Array(this.nx * this.nz + 1);
      items.forEach((item, i) => {
        starts[cellOf(item) + 1] += 1;
        const c = Math.cos(item.yaw) * item.scale;
        const s = Math.sin(item.yaw) * item.scale;
        matrices.set(
          [c, 0, -s, 0, 0, item.scale, 0, 0, s, 0, c, 0, item.x, item.y, item.z, 1],
          i * 16
        );
        colors.set([item.tint, item.tint, item.tint * 0.96], i * 3);
      });
      for (let i = 1; i < starts.length; i += 1) starts[i] += starts[i - 1];
      const fill = new THREE.InstancedMesh(geometry.fill, solid, items.length);
      fill.instanceColor = new THREE.InstancedBufferAttribute(
        new Float32Array(items.length * 3),
        3
      );
      fill.castShadow = shadows;
      fill.receiveShadow = shadows;
      const meshes: THREE.InstancedMesh[] = [fill];
      let outline: THREE.InstancedMesh | null = null;
      if (ink && geometry.ink) {
        outline = new THREE.InstancedMesh(geometry.ink, ink, 0);
        outline.instanceMatrix = fill.instanceMatrix;
        meshes.push(outline);
      } else geometry.ink?.dispose();
      meshes.forEach((mesh) => {
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh);
      });
      this.counts[name] = items.length;
      this.kinds.push({ fill, ink: outline, matrices, colors, starts });
    });
    this.items.clear();
  }

  update(frustum: THREE.Frustum, x: number, z: number, distance: number, margin: number) {
    let count = 0;
    let same = true;
    const reach = distance + CELL;
    const { sphere } = this;
    sphere.radius = CELL * 0.71 + 3 + margin;
    const i0 = Math.max(0, Math.floor((x - reach - this.minX) / CELL));
    const i1 = Math.min(this.nx - 1, Math.floor((x + reach - this.minX) / CELL));
    const j0 = Math.max(0, Math.floor((z - reach - this.minZ) / CELL));
    const j1 = Math.min(this.nz - 1, Math.floor((z + reach - this.minZ) / CELL));
    for (let j = j0; j <= j1; j += 1) {
      for (let i = i0; i <= i1; i += 1) {
        const cx = this.minX + (i + 0.5) * CELL;
        const cz = this.minZ + (j + 0.5) * CELL;
        if ((cx - x) ** 2 + (cz - z) ** 2 > reach * reach) continue;
        sphere.center.set(cx, HIGH / 2, cz);
        if (!frustum.intersectsSphere(sphere)) continue;
        const cell = j * this.nx + i;
        if (this.previous[count] !== cell) same = false;
        this.visible[count] = cell;
        count += 1;
      }
    }
    if (same && count === this.previousCount) return;
    this.previousCount = count;
    [this.visible, this.previous] = [this.previous, this.visible];
    for (let k = 0; k < this.kinds.length; k += 1) this.refill(this.kinds[k], count);
  }

  dispose() {
    this.kinds.forEach(({ fill, ink }) => {
      fill.geometry.dispose();
      ink?.geometry.dispose();
      fill.dispose();
      ink?.dispose();
    });
  }

  private refill({ fill, ink, matrices, colors, starts }: Kind, cells: number) {
    const target = fill.instanceMatrix.array;
    const tints = fill.instanceColor!.array;
    let n = 0;
    for (let c = 0; c < cells; c += 1) {
      const cell = this.previous[c];
      for (let i = starts[cell]; i < starts[cell + 1]; i += 1) {
        for (let q = 0; q < 16; q += 1) target[n * 16 + q] = matrices[i * 16 + q];
        for (let q = 0; q < 3; q += 1) tints[n * 3 + q] = colors[i * 3 + q];
        n += 1;
      }
    }
    fill.count = n;
    fill.visible = n > 0;
    if (ink) {
      ink.count = n;
      ink.visible = n > 0;
    }
    if (!n) return;
    fill.instanceMatrix.clearUpdateRanges();
    fill.instanceMatrix.addUpdateRange(0, n * 16);
    fill.instanceMatrix.needsUpdate = true;
    fill.instanceColor!.clearUpdateRanges();
    fill.instanceColor!.addUpdateRange(0, n * 3);
    fill.instanceColor!.needsUpdate = true;
  }
}
