import * as THREE from "three";

import { PALETTE, ToonBuilder, toonMaterial, type Transform } from "../toon";

/** Which instance colour a part takes. The last three are the same for everyone. */
export const TINT = { main: 0, second: 1, skin: 2, hair: 3, ink: 4, gold: 5, paper: 6 } as const;
export type Tint = keyof typeof TINT;

const HULL = 7;

/**
 * Merges tinted parts and their ink hull into one geometry. The hull's winding is flipped, so
 * fill and outline draw together in a single instanced call.
 */
export class FigureBuilder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly tint: number[] = [];
  private readonly shade: number[] = [];

  add(source: THREE.BufferGeometry, tint: Tint, at: Transform = {}, shade = 1, outline = 0.022) {
    const { fill, ink } = new ToonBuilder().add(source, "#ffffff", at, outline).build();
    const points = fill.getAttribute("position").array;
    this.position.push(...points);
    this.normal.push(...fill.getAttribute("normal").array);
    for (let i = 0; i < points.length; i += 3) {
      this.tint.push(TINT[tint]);
      this.shade.push(shade);
    }
    const hull = ink.getAttribute("position").array;
    for (let i = 0; i < hull.length; i += 9) {
      [0, 6, 3].forEach((corner) => {
        this.position.push(hull[i + corner], hull[i + corner + 1], hull[i + corner + 2]);
        this.normal.push(0, 1, 0);
        this.tint.push(HULL);
        this.shade.push(1);
      });
    }
    fill.dispose();
    ink.dispose();
    return this;
  }

  /** A tapered, slightly flattened tube standing on `y`: torsos, skirts, sleeves. */
  tube(
    [top, bottom]: [number, number],
    [y, height]: [number, number],
    tint: Tint,
    { depth = 0.72, sides = 8, shade = 1, lean = 0, x = 0, z = 0, outline = 0.022 } = {}
  ) {
    return this.add(
      new THREE.CylinderGeometry(top, bottom, height, sides),
      tint,
      { at: [x, y + height / 2, z], scale: [1, 1, depth], rotate: [lean, 0, 0] },
      shade,
      outline
    );
  }

  ball(
    radius: number,
    at: [number, number, number],
    tint: Tint,
    { scale = [1, 1, 1] as [number, number, number], shade = 1, outline = 0.022 } = {}
  ) {
    // Eyes, ears and hands are a few pixels wide, so 20 faces are plenty.
    const geometry =
      radius < 0.08
        ? new THREE.IcosahedronGeometry(radius, 0)
        : new THREE.SphereGeometry(radius, 10, 6);
    return this.add(geometry, tint, { at, scale }, shade, outline);
  }

  box(
    size: [number, number, number],
    at: [number, number, number],
    tint: Tint,
    { rotate = [0, 0, 0] as [number, number, number], shade = 1, outline = 0.018 } = {}
  ) {
    return this.add(new THREE.BoxGeometry(...size), tint, { at, rotate }, shade, outline);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    const set = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    set("position", this.position, 3);
    set("normal", this.normal, 3);
    set("tint", this.tint, 1);
    set("shade", this.shade, 1);
    return geometry;
  }
}

const glsl = (hex: string) => {
  const { r, g, b } = new THREE.Color(hex);
  return `vec3(${r.toFixed(4)}, ${g.toFixed(4)}, ${b.toFixed(4)})`;
};

/** Toon shading that picks each part's colour from four per-instance tints. */
export const figureMaterial = () => {
  const material = toonMaterial({ vertexColors: false });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute float tint;
        attribute float shade;
        attribute vec3 tintMain;
        attribute vec3 tintSecond;
        attribute vec3 tintSkin;
        attribute vec3 tintHair;
        varying vec3 vTint;
        varying float vInk;`
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vInk = tint > 6.5 ? 1.0 : 0.0;
        vTint = tint < 0.5 ? tintMain
          : tint < 1.5 ? tintSecond
          : tint < 2.5 ? tintSkin
          : tint < 3.5 ? tintHair
          : tint < 4.5 ? ${glsl(PALETTE.ink)}
          : tint < 5.5 ? ${glsl(PALETTE.mustard)}
          : ${glsl(PALETTE.paper)};
        vTint *= shade;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vTint;\nvarying float vInk;")
      .replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= vTint;")
      .replace(
        "#include <opaque_fragment>",
        `outgoingLight = mix(outgoingLight, ${glsl(PALETTE.ink)}, step(0.5, vInk));
        #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => "boring-figure";
  return material;
};

const TINT_NAMES = ["tintMain", "tintSecond", "tintSkin", "tintHair"] as const;
export type TintSet = readonly [THREE.Color, THREE.Color, THREE.Color, THREE.Color];

/** An instanced mesh with its own four tints per instance, refilled from scratch each frame. */
export class FigureBatch {
  readonly mesh: THREE.InstancedMesh;
  private readonly tints: THREE.InstancedBufferAttribute[];

  constructor(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    capacity: number,
    shadows: boolean
  ) {
    this.tints = TINT_NAMES.map((name) => {
      const attribute = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
      return attribute;
    });
    this.mesh = new THREE.InstancedMesh(geometry, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = shadows;
    this.mesh.frustumCulled = false;
    this.begin();
  }

  begin() {
    this.mesh.count = 0;
  }

  push(matrix: THREE.Matrix4, tints: TintSet) {
    const index = this.mesh.count;
    if (index >= this.mesh.instanceMatrix.count) return;
    this.mesh.count += 1;
    this.mesh.setMatrixAt(index, matrix);
    for (let i = 0; i < 4; i += 1) {
      const { r, g, b } = tints[i];
      this.tints[i].setXYZ(index, r, g, b);
    }
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    if (!this.mesh.visible) return;
    [this.mesh.instanceMatrix, ...this.tints].forEach((attribute) => {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, this.mesh.count * attribute.itemSize);
      attribute.needsUpdate = true;
    });
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
