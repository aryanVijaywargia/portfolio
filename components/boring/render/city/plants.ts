import * as THREE from "three";

import { createSeededRandom } from "lib/boring/simulation/fixed-step";

import { Batch, type Cell, type Finish, type Point3, rgb, shade, type Tint } from "./batch";
import type { Field } from "./field";
import { LEAF } from "./leaves";
import type { Shade } from "./shade";

export type PlantKind =
  | "neem"
  | "peepal"
  | "gulmohar"
  | "palm"
  | "shrub"
  | "bougainvillea"
  | "tuft"
  | "reed";

const WOOD: Finish = [0.95, 0, 0, 0];
/** Third: how much light comes through. Fourth: how deep inside the crown. */
const leafy = (deep: number): Finish => [0.78, 0, 1, deep];

/** Tapering branch between two points. */
const limb = (
  b: Batch,
  from: Point3,
  to: Point3,
  r0: number,
  r1: number,
  tint: Tint,
  sides = 6
) => {
  const along = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
  const right = new THREE.Vector3(along.z, 0, -along.x + 0.001).normalize();
  const up = new THREE.Vector3().crossVectors(along, right);
  const color = rgb(tint);
  const first = b.vertices;
  for (let end = 0; end < 2; end += 1) {
    const p = end ? to : from;
    const r = end ? r1 : r0;
    for (let k = 0; k <= sides; k += 1) {
      const a = (k / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const n = [right.x * c + up.x * s, right.y * c + up.y * s, right.z * c + up.z * s];
      b.vertex(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, n[0], n[1], n[2], color);
    }
  }
  for (let k = 0; k < sides; k += 1) {
    const a = first + k;
    const c = a + sides + 1;
    b.tri(a, a + 1, c + 1);
    b.tri(a, c + 1, c);
  }
};

const AXIS = new THREE.Vector3();
const SIDE = new THREE.Vector3();
const RISE = new THREE.Vector3();
const LIGHT = new THREE.Vector3();

type Clump = {
  at: Point3;
  /** Half-extents. */
  size: Point3;
  cards: number;
  /** Side of a card in metres. */
  card: number;
  cell: Cell;
  tint: Tint;
};

/**
 * One rounded mass of foliage: cards of leaves scattered through an egg shape, all lit as if they
 * were its surface, and darker towards its underside and middle.
 */
const clump = (b: Batch, random: () => number, { at, size, cards, card, cell, tint }: Clump) => {
  for (let k = 0; k < cards; k += 1) {
    const y = 1 - ((k + 0.5) / cards) * 1.75;
    const a = k * 2.39996 + random() * 0.7;
    const flat = Math.sqrt(Math.max(0, 1 - y * y));
    AXIS.set(Math.cos(a) * flat, y, Math.sin(a) * flat);
    const reach = 0.5 + 0.5 * Math.sqrt(random());
    LIGHT.copy(AXIS)
      .multiplyScalar(0.85)
      .setY(AXIS.y * 0.75 + 0.3)
      .normalize();
    const cx = at[0] + AXIS.x * size[0] * reach;
    const cy = at[1] + AXIS.y * size[1] * reach;
    const cz = at[2] + AXIS.z * size[2] * reach;
    // Tilt the card off the surface, so its edge never lines up with its neighbours.
    AXIS.x += (random() - 0.5) * 1.5;
    AXIS.y += (random() - 0.5) * 1.2;
    AXIS.z += (random() - 0.5) * 1.5;
    AXIS.normalize();
    SIDE.set(random() - 0.5, random() - 0.5, random() - 0.5)
      .cross(AXIS)
      .normalize();
    RISE.crossVectors(AXIS, SIDE);
    const half = (card / 2) * (0.8 + random() * 0.45);
    b.finish = leafy(Math.min(1, (1 - reach) * 0.9 + Math.max(0, -y) * 0.45));
    const color = shade(tint, 0.82 + random() * 0.36);
    const first = b.vertices;
    [
      [-1, -1, cell[0], cell[1]],
      [1, -1, cell[2], cell[1]],
      [1, 1, cell[2], cell[3]],
      [-1, 1, cell[0], cell[3]],
    ].forEach(([u, v, s, t]) =>
      b.vertex(
        cx + (SIDE.x * u + RISE.x * v) * half,
        cy + (SIDE.y * u + RISE.y * v) * half,
        cz + (SIDE.z * u + RISE.z * v) * half,
        LIGHT.x,
        LIGHT.y,
        LIGHT.z,
        color,
        s,
        t
      )
    );
    b.tri(first, first + 1, first + 2);
    b.tri(first, first + 2, first + 3);
  }
};

type Crown = {
  trunk: number;
  girth: number;
  bark: Tint;
  cell: Cell;
  tint: Tint;
  card: number;
  /** Centre and half-extents of each clump, and its cards. */
  clumps: [x: number, y: number, z: number, wide: number, high: number, cards: number][];
};

const tree = (b: Batch, seed: string, crown: Crown, far: boolean) => {
  const random = createSeededRandom(seed);
  const { trunk, girth, bark, cell, tint, card, clumps } = crown;
  b.finish = WOOD;
  const lean: Point3 = [0.12, trunk * 0.55, -0.08];
  const fork: Point3 = [0.05, trunk, 0.1];
  if (far) limb(b, [0, -0.1, 0], fork, girth * 1.2, girth * 0.7, bark, 5);
  else {
    limb(b, [0, -0.1, 0], [0.03, 0.35, 0], girth * 1.55, girth * 1.05, bark, 8);
    limb(b, [0.03, 0.3, 0], lean, girth * 1.08, girth * 0.88, bark, 8);
    limb(b, lean, fork, girth * 0.88, girth * 0.72, bark, 8);
  }
  clumps.forEach(([x, y, z, wide, high, cards]) => {
    if (!far) {
      const tip: Point3 = [x * 0.75, y - high * 0.25, z * 0.75];
      b.finish = WOOD;
      limb(b, fork, tip, girth * 0.5, girth * 0.14, bark, 5);
    }
    clump(b, random, {
      at: [x, y, z],
      size: [wide, high, wide],
      // From afar a few big cards look like many small ones.
      cards: Math.round(far ? cards * 0.26 : cards),
      card: far ? card * 1.75 : card,
      cell,
      tint,
    });
  });
};

/** Curved blade of foliage standing on the ground, seen from both sides. */
const sheaf = (b: Batch, cell: Cell, tint: Tint, wide: number, high: number, count: number) => {
  const color = rgb(tint);
  const [u0, v0, u1, v1] = cell;
  for (let k = 0; k < count; k += 1) {
    const a = (k / count) * Math.PI + 0.3;
    const x = (Math.cos(a) * wide) / 2;
    const z = (Math.sin(a) * wide) / 2;
    const first = b.vertices;
    b.finish = leafy(0.75);
    b.vertex(-x, 0, -z, 0, 1, 0, color, u0, v0);
    b.vertex(x, 0, z, 0, 1, 0, color, u1, v0);
    b.finish = leafy(0);
    b.vertex(x, high, z, 0, 1, 0, color, u1, v1);
    b.vertex(-x, high, -z, 0, 1, 0, color, u0, v1);
    b.tri(first, first + 1, first + 2);
    b.tri(first, first + 2, first + 3);
  }
};

const DRAW: Record<PlantKind, (b: Batch, far: boolean) => void> = {
  neem: (b, far) =>
    tree(
      b,
      "neem",
      {
        trunk: 2.9,
        girth: 0.21,
        bark: "#5d4a3b",
        cell: LEAF.spray,
        tint: "#d8d6b4",
        card: 1.75,
        clumps: [
          [0, 5.9, 0, 1.7, 1.1, 20],
          [1.5, 5.0, 0.5, 1.45, 0.95, 17],
          [-1.4, 5.1, 0.7, 1.45, 0.95, 17],
          [0.4, 4.7, -1.6, 1.4, 0.9, 16],
          [-0.9, 4.6, -1.1, 1.2, 0.8, 12],
          [0.3, 4.5, 1.7, 1.3, 0.8, 15],
        ],
      },
      far
    ),
  peepal: (b, far) =>
    tree(
      b,
      "peepal",
      {
        trunk: 3.1,
        girth: 0.42,
        bark: "#756553",
        cell: LEAF.broad,
        tint: "#ccceaa",
        card: 1.9,
        clumps: [
          [0, 8.2, 0, 2.3, 1.5, 24],
          [2.3, 6.6, 0.6, 2.0, 1.3, 20],
          [-2.2, 6.8, 0.8, 2.1, 1.3, 20],
          [0.5, 6.4, -2.4, 2.0, 1.3, 20],
          [-1.4, 6.0, -1.8, 1.7, 1.1, 14],
          [0.2, 6.1, 2.5, 1.9, 1.2, 18],
          [2.4, 5.4, -1.5, 1.4, 0.9, 12],
        ],
      },
      far
    ),
  gulmohar: (b, far) =>
    tree(
      b,
      "gulmohar",
      {
        trunk: 2.5,
        girth: 0.2,
        bark: "#7b6a58",
        cell: LEAF.blossom,
        tint: "#e8dcc0",
        card: 1.7,
        clumps: [
          [0, 4.6, 0, 1.9, 0.6, 18],
          [2.0, 4.2, 0.4, 1.5, 0.5, 14],
          [-1.9, 4.3, 0.8, 1.6, 0.5, 14],
          [0.5, 4.1, -2.0, 1.5, 0.5, 14],
          [-0.3, 4.1, 2.1, 1.5, 0.5, 13],
        ],
      },
      far
    ),
  palm: (b, far) => {
    b.finish = WOOD;
    const top: Point3 = [0.35, 7.2, 0.1];
    limb(b, [0, -0.1, 0], [0.05, 0.7, 0], 0.27, 0.17, "#7d6d5a", 8);
    limb(b, [0.05, 0.7, 0], [0.12, 3.8, 0.04], 0.17, 0.14, "#85745f", 8);
    limb(b, [0.12, 3.8, 0.04], top, 0.14, 0.12, "#85745f", 8);
    const random = createSeededRandom("palm");
    const [u0, v0, u1, v1] = LEAF.frond;
    for (let k = 0; k < 17; k += far ? 2 : 1) {
      const a = k * 2.39996;
      const lift = 1.15 - (k / 17) * 1.75;
      const color = shade("#cfd8a4", 0.75 + random() * 0.4);
      const sin = Math.sin(a);
      const cos = Math.cos(a);
      const first = b.vertices;
      const parts = far ? 2 : 4;
      let r = 0;
      let y = top[1];
      for (let i = 0; i <= parts; i += 1) {
        const t = i / parts;
        const wide = 0.62;
        b.finish = leafy(0.5 * (1 - t));
        const v = v0 + (v1 - v0) * t;
        // Each half droops from the midrib.
        [-1, 0, 1].forEach((side) =>
          b.vertex(
            top[0] + sin * r + cos * wide * side,
            y - Math.abs(side) * 0.26,
            top[2] + cos * r - sin * wide * side,
            sin * 0.3 + cos * side * 0.4,
            0.85,
            cos * 0.3 - sin * side * 0.4,
            color,
            side < 0 ? u0 : side ? u1 : (u0 + u1) / 2,
            v
          )
        );
        if (i < parts) {
          const at = first + i * 3;
          b.tri(at, at + 1, at + 4);
          b.tri(at, at + 4, at + 3);
          b.tri(at + 1, at + 2, at + 5);
          b.tri(at + 1, at + 5, at + 4);
        }
        const pitch = lift - t * 1.35;
        r += Math.cos(pitch) * (2.88 / parts);
        y += Math.sin(pitch) * (2.88 / parts);
      }
    }
  },
  shrub: (b) => {
    const random = createSeededRandom("shrub");
    const base = { card: 0.95, cell: LEAF.broad, tint: "#bfc09a" };
    clump(b, random, { ...base, at: [0, 0.45, 0], size: [0.65, 0.5, 0.6], cards: 13 });
    clump(b, random, { ...base, at: [0.65, 0.3, 0.3], size: [0.45, 0.35, 0.45], cards: 7 });
  },
  bougainvillea: (b) => {
    const random = createSeededRandom("bougainvillea");
    const base = { card: 1.05, cell: LEAF.bracts, tint: "#d8c8c8" };
    clump(b, random, { ...base, at: [0, 1.2, 0], size: [0.95, 0.75, 0.6], cards: 16 });
    clump(b, random, { ...base, at: [0.7, 0.7, 0.3], size: [0.7, 0.6, 0.5], cards: 10 });
  },
  tuft: (b) => sheaf(b, LEAF.blades, "#9a9070", 0.95, 0.42, 3),
  reed: (b) => sheaf(b, LEAF.blades, "#9aa36a", 1.5, 1.5, 4),
};

/** Crown radius and height, for the baked shadows. */
const CROWNS: Partial<Record<PlantKind, [number, number]>> = {
  neem: [2.5, 6.2],
  peepal: [3.6, 8.6],
  gulmohar: [2.9, 4.7],
  palm: [1.5, 7],
};

type Item = { x: number; y: number; z: number; yaw: number; scale: number; tint: number };
type Kind = {
  /** Close by, with shadows; and further off, with fewer leaves. */
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh | null;
  matrices: Float32Array;
  colors: Float32Array;
  /** First item of each cell, plus a closing entry. */
  starts: Uint32Array;
  reach: number;
};

const CELL = 24;
const HIGH = 8;
/** Trees within this many metres of the player are drawn in full. */
const NEAR = 40;
/** Metres beyond which small plants are left out. */
const SMALL_REACH: Partial<Record<PlantKind, number>> = { tuft: 60, shrub: 130, reed: 110 };

/**
 * Trees, shrubs and grass. Each kind is one instanced mesh that holds only the cells in view,
 * refilled when that set changes.
 */
export class Plants {
  readonly group = new THREE.Group();
  private readonly items = new Map<PlantKind, Item[]>();
  private readonly kinds: Kind[] = [];
  private readonly nx: number;
  private readonly nz: number;
  private readonly minX: number;
  private readonly minZ: number;
  private visible: Int32Array;
  private previous: Int32Array;
  private previousCount = -1;
  private standing = -1;
  private readonly sphere = new THREE.Sphere(new THREE.Vector3(), 0);

  constructor(field: Field) {
    this.minX = field.minX;
    this.minZ = field.minZ;
    this.nx = Math.ceil(field.nx / CELL) + 1;
    this.nz = Math.ceil(field.nz / CELL) + 1;
    this.visible = new Int32Array(this.nx * this.nz);
    this.previous = new Int32Array(this.nx * this.nz);
  }

  add(kind: PlantKind, x: number, z: number, scale = 1, yaw = 0, tint = 1, y = 0) {
    const list = this.items.get(kind);
    const item = { x, y, z, yaw, scale, tint };
    if (list) list.push(item);
    else this.items.set(kind, [item]);
  }

  /** Tells the baked light where the crowns are. Call before `build`. */
  cast(shade: Shade) {
    this.items.forEach((items, kind) => {
      const crown = CROWNS[kind];
      items.forEach(({ x, z, scale }) => {
        if (crown) {
          shade.tree(x, z, crown[0] * scale, crown[1] * scale);
          shade.contact(x, z, 1.1, 0.8);
        } else if (kind !== "reed" && kind !== "tuft") shade.contact(x, z, 1.1 * scale, 0.7);
      });
    });
  }

  build(material: THREE.Material, shadows: boolean) {
    this.items.forEach((items, name) => {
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
        colors.set([item.tint, item.tint, item.tint * 0.94], i * 3);
      });
      for (let i = 1; i < starts.length; i += 1) starts[i] += starts[i - 1];
      const create = (far: boolean) => {
        const batch = new Batch(LEAF.bark);
        DRAW[name](batch, far);
        const mesh = new THREE.InstancedMesh(batch.build().geometry, material, items.length);
        mesh.instanceColor = new THREE.InstancedBufferAttribute(
          new Float32Array(items.length * 3),
          3
        );
        mesh.castShadow = shadows && !far && name !== "tuft";
        mesh.receiveShadow = shadows;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(mesh);
        return mesh;
      };
      const reach = SMALL_REACH[name] ?? Infinity;
      const far = CROWNS[name] ? create(true) : null;
      this.kinds.push({ near: create(false), far, matrices, colors, starts, reach });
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
    const standing = Math.floor((z - this.minZ) / 8) * 4096 + Math.floor((x - this.minX) / 8);
    if (same && count === this.previousCount && standing === this.standing) return;
    this.standing = standing;
    this.previousCount = count;
    [this.visible, this.previous] = [this.previous, this.visible];
    for (let k = 0; k < this.kinds.length; k += 1) this.refill(this.kinds[k], count, x, z);
  }

  dispose() {
    this.kinds.forEach(({ near, far }) =>
      [near, far].forEach((mesh) => {
        mesh?.geometry.dispose();
        mesh?.dispose();
      })
    );
  }

  private refill(kind: Kind, cells: number, x: number, z: number) {
    const { near, far, starts, reach } = kind;
    near.count = 0;
    if (far) far.count = 0;
    for (let c = 0; c < cells; c += 1) {
      const cell = this.previous[c];
      if (starts[cell] === starts[cell + 1]) continue;
      const cx = this.minX + ((cell % this.nx) + 0.5) * CELL;
      const cz = this.minZ + (Math.floor(cell / this.nx) + 0.5) * CELL;
      const gap = Math.hypot(cx - x, cz - z);
      if (gap > reach + CELL) continue;
      copy(kind, cell, far && gap > NEAR ? far : near);
    }
    [near, far].forEach((mesh) => {
      if (!mesh) return;
      mesh.visible = mesh.count > 0;
      [mesh.instanceMatrix, mesh.instanceColor!].forEach((attribute) => {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, mesh.count * attribute.itemSize);
        attribute.needsUpdate = true;
      });
    });
  }
}

/** Appends the plants of one cell to a mesh. */
const copy = ({ matrices, colors, starts }: Kind, cell: number, mesh: THREE.InstancedMesh) => {
  const target = mesh.instanceMatrix.array;
  const tints = mesh.instanceColor!.array;
  for (let i = starts[cell]; i < starts[cell + 1]; i += 1) {
    const n = mesh.count;
    for (let q = 0; q < 16; q += 1) target[n * 16 + q] = matrices[i * 16 + q];
    for (let q = 0; q < 3; q += 1) tints[n * 3 + q] = colors[i * 3 + q];
    mesh.count = n + 1;
  }
};
