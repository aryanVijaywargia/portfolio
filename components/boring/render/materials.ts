import * as THREE from "three";

/** Golden-hour palette: muted, so light and sky carry the colour. See docs/boring/plan.md. */
export const PALETTE = {
  paper: "#f1e9d8",
  mustard: "#e0a83a",
  coral: "#c8604f",
  lake: "#4b7f88",
  lakeDeep: "#1f4a56",
  green: "#6f7f4e",
  leaf: "#55703c",
  leafDark: "#3a5230",
  trunk: "#5a4334",
  ground: "#8f8168",
  sidewalk: "#a39a8b",
  kerbLight: "#bdb6a8",
  asphalt: "#3d3e42",
  asphaltOld: "#4a4847",
  sky: "#8fb0cf",
  haze: "#e8bd90",
} as const;

export type Surface = { roughness: number; metalness: number };
export const MATTE: Surface = { roughness: 0.85, metalness: 0 };

/**
 * One physically based material for every vertex-coloured solid, so batches merge freely. Each
 * vertex carries its own roughness and metalness in the `surface` attribute, which geometry
 * drawn with this material must have. `SolidBuilder` adds it.
 */
export const solidMaterial = (options: THREE.MeshStandardMaterialParameters = {}) => {
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    ...options,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute vec2 surface;\nvarying vec2 vSurface;"
      )
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvSurface = surface;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vSurface;")
      .replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor *= vSurface.x;"
      )
      .replace(
        "#include <metalnessmap_fragment>",
        "#include <metalnessmap_fragment>\nmetalnessFactor *= vSurface.y;"
      );
  };
  material.customProgramCacheKey = () => "boring-solid";
  return material;
};

/** Three.js's lighting with the sun dimmed by `share`, a GLSL expression from 0 to 1. */
export const sunTimes = (share: string) =>
  THREE.ShaderChunk.lights_fragment_begin.replace(
    "getDirectionalLightInfo( directionalLight, directLight );",
    `getDirectionalLightInfo( directionalLight, directLight );
    directLight.color *= ${share};`
  );

export type Transform = {
  at?: [number, number, number];
  /** Euler angles in radians, XYZ order. */
  rotate?: [number, number, number];
  scale?: [number, number, number];
};

const matrix = new THREE.Matrix4();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();

/** Collects coloured primitives into one geometry for `solidMaterial`. */
export class SolidBuilder {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private surfaces: number[] = [];
  private origin = new THREE.Matrix4();
  private current = MATTE;

  get vertices() {
    return this.position.length / 3;
  }

  /** Places everything added afterwards relative to this transform. */
  setOrigin(x = 0, y = 0, z = 0, heading = 0) {
    this.origin.makeRotationY(heading).setPosition(x, y, z);
    return this;
  }

  /** Finish of everything added afterwards. */
  setSurface(roughness: number, metalness = 0) {
    this.current = { roughness, metalness };
    return this;
  }

  add(source: THREE.BufferGeometry, color: string, transform: Transform = {}) {
    const geometry = source.index ? source.toNonIndexed() : source.clone();
    euler.set(...(transform.rotate ?? [0, 0, 0]));
    matrix.compose(
      new THREE.Vector3(...(transform.at ?? [0, 0, 0])),
      quaternion.setFromEuler(euler),
      new THREE.Vector3(...(transform.scale ?? [1, 1, 1]))
    );
    geometry.applyMatrix4(matrix.premultiply(this.origin));
    const points = geometry.getAttribute("position").array;
    const normals = geometry.getAttribute("normal").array;
    const tint = new THREE.Color(color);
    for (let i = 0; i < points.length; i += 3) {
      this.position.push(points[i], points[i + 1], points[i + 2]);
      this.normal.push(normals[i], normals[i + 1], normals[i + 2]);
      this.color.push(tint.r, tint.g, tint.b);
      this.surfaces.push(this.current.roughness, this.current.metalness);
    }
    geometry.dispose();
    source.dispose();
    return this;
  }

  box(size: [number, number, number], color: string, transform?: Transform) {
    return this.add(new THREE.BoxGeometry(...size), color, transform);
  }

  cylinder(
    top: number,
    bottom: number,
    height: number,
    sides: number,
    color: string,
    transform?: Transform
  ) {
    return this.add(new THREE.CylinderGeometry(top, bottom, height, sides), color, transform);
  }

  sphere(radius: number, color: string, transform?: Transform) {
    return this.add(new THREE.SphereGeometry(radius, 16, 12), color, transform);
  }

  build() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setAttribute("surface", new THREE.Float32BufferAttribute(this.surfaces, 2));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
