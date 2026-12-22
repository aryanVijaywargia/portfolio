import * as THREE from "three";

import { solidMaterial, sunTimes } from "../materials";
import { castOnly, type Detail } from "../view";
import { type Cut, TINTS } from "./body-builder";
import { BONES, type Skeleton } from "./skeleton";
import { outfitGeometry, outlineColors, outlineOf, type Look, type OutfitId, type Outline } from "./wardrobe";

const BONE_FLOATS = BONES.length * 12;
/** Bones, then one texel per colour, then build, visibility and share of the sun. */
const TEXELS = BONES.length * 3 + TINTS.length + 1;
const BUILD_TEXEL = TEXELS - 1;

const VERTEX = /* glsl */ `
  attribute float slot;
  attribute vec4 bones;
  attribute vec4 blend;
  attribute vec3 dress;
  uniform highp sampler2D people;
  mat4 personBone(float bone) {
    int x = int(bone + 0.5) * 3;
    int y = int(slot + 0.5);
    return transpose(mat4(
      texelFetch(people, ivec2(x, y), 0),
      texelFetch(people, ivec2(x + 1, y), 0),
      texelFetch(people, ivec2(x + 2, y), 0),
      vec4(0.0, 0.0, 0.0, 1.0)
    ));
  }
  mat4 personPose() {
    return personBone(bones.x) * blend.x + personBone(bones.y) * blend.y
      + personBone(bones.z) * blend.z + personBone(bones.w) * blend.w;
  }
  vec4 personTexel(int x) {
    return texelFetch(people, ivec2(x, int(slot + 0.5)), 0);
  }
`;

const PLACE = /* glsl */ `
  vec3 transformed = position + normal * dress.y * personTexel(${BUILD_TEXEL}).x;
  transformed = (pose * vec4(transformed, 1.0)).xyz;
`;

/** Value noise on the resting body gives cloth its creases and hair its strands. */
const RELIEF_FRAGMENT = /* glsl */ `
  varying vec3 vRest;
  varying vec2 vRelief;
  float reliefHash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float reliefNoise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    vec2 e = vec2(0.0, 1.0);
    return mix(
      mix(mix(reliefHash(i), reliefHash(i + e.yxx), f.x),
        mix(reliefHash(i + e.xyx), reliefHash(i + e.yyx), f.x), f.y),
      mix(mix(reliefHash(i + e.xxy), reliefHash(i + e.yxy), f.x),
        mix(reliefHash(i + e.xyy), reliefHash(i + e.yyy), f.x), f.y), f.z);
  }
`;

const RELIEF_NORMAL = /* glsl */ `
  #include <normal_fragment_maps>
  if (vRelief.x > 0.5) {
    bool strands = vRelief.x > 1.5;
    float height = strands
      ? 0.0014 * reliefNoise(vRest * vec3(260.0, 45.0, 170.0))
      : 0.008 * reliefNoise(vRest * vec3(11.0, 24.0, 11.0) + vRelief.y * 7.0)
        + 0.002 * reliefNoise(vRest * vec3(30.0, 62.0, 30.0));
    vec3 across = dFdx(-vViewPosition);
    vec3 down = dFdy(-vViewPosition);
    vec3 r1 = cross(down, normal);
    vec3 r2 = cross(normal, across);
    float det = dot(across, r1);
    // Fades out before the creases become smaller than a pixel.
    float detail = 1.0 - smoothstep(4.0, 14.0, length(vViewPosition));
    vec3 slope = sign(det) * (dFdx(height) * r1 + dFdy(height) * r2) * detail;
    vec3 creased = abs(det) * normal - slope;
    // Seen edge-on there is nothing to divide by, and the glow would spread the broken pixel.
    float size = dot(creased, creased);
    if (size > 1e-20) normal = creased * inversesqrt(size);
  }
`;

const FADE_FRAGMENT = /* glsl */ `
  #include <clipping_planes_fragment>
  if (vShown.x < 0.999) {
    float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    if (grain >= vShown.x) discard;
  }
`;

const CUTS: Record<Detail | "shadow", Cut | undefined> = {
  full: undefined,
  low: { share: 0.7, widen: true },
  far: { share: 0.42, widen: true },
  // Kept inside the body it stands for, which would otherwise darken itself.
  shadow: { share: 0.5, widen: false },
};

type Uniforms = { people: THREE.IUniform<THREE.DataTexture> };

const bodyMaterial = (uniforms: Uniforms) => {
  const material = solidMaterial();
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\n${VERTEX}\nvarying vec2 vShown;\nvarying vec3 vRest;\nvarying vec2 vRelief;`
      )
      .replace(
        "#include <color_vertex>",
        `#include <color_vertex>
        if (dress.x < ${TINTS.length - 1}.5) {
          vColor *= personTexel(${BONES.length * 3} + int(dress.x + 0.5)).rgb;
        }
        vShown = personTexel(${BUILD_TEXEL}).yz;
        vRest = position;
        vRelief = vec2(dress.z, slot);
        mat4 pose = personPose();`
      )
      .replace(
        "#include <beginnormal_vertex>",
        "vec3 objectNormal = normalize(mat3(pose) * normal);"
      )
      .replace("#include <begin_vertex>", PLACE);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vShown;\n${RELIEF_FRAGMENT}`)
      .replace("#include <clipping_planes_fragment>", FADE_FRAGMENT)
      .replace("#include <normal_fragment_maps>", RELIEF_NORMAL)
      .replace("#include <lights_fragment_begin>", sunTimes("vShown.y"));
  };
  material.customProgramCacheKey = () => "boring-person";
  return material;
};

const shadowMaterial = (uniforms: Uniforms) => {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${VERTEX}`)
      .replace("#include <begin_vertex>", `mat4 pose = personPose();\n${PLACE}`);
  };
  material.customProgramCacheKey = () => "boring-person-shadow";
  return material;
};

type Batch = {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  slot: THREE.InstancedBufferAttribute;
  count: number;
};

/** How someone is drawn this frame. */
export type Showing = {
  detail: Detail;
  /** Whether they, and their shadow, are on screen. */
  seen: boolean;
  casts: boolean;
  /** 1 is solid, 0 invisible. */
  fade: number;
  /** Share of the sun that reaches them. */
  sun: number;
};

/**
 * Draws many skinned people with one call per outfit, or one per outline for those far away.
 * Shadows come from a simple stand-in. Every person owns a row of a float texture that holds
 * their bones and colours, refilled each frame.
 */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly data: Float32Array;
  private readonly texture: THREE.DataTexture;
  private readonly batches = new Map<string, Batch>();
  private readonly body: THREE.MeshStandardMaterial;
  private readonly depth: THREE.MeshDepthMaterial;
  private count = 0;

  /** `hero` is always drawn in full. */
  constructor(
    hero: OutfitId,
    others: OutfitId[],
    private readonly capacity: number,
    private readonly shadows: boolean
  ) {
    this.data = new Float32Array(TEXELS * 4 * capacity);
    this.texture = new THREE.DataTexture(
      this.data,
      TEXELS,
      capacity,
      THREE.RGBAFormat,
      THREE.FloatType
    );
    const uniforms = { people: { value: this.texture } };
    this.body = bodyMaterial(uniforms);
    this.depth = shadowMaterial(uniforms);
    const outlines = new Set(others.map(outlineOf));
    [hero, ...others].forEach((id) => this.addBatch("full", id));
    others.forEach((id) => this.addBatch("low", id));
    outlines.forEach((id) => this.addBatch("far", id));
    if (shadows) [hero, ...outlines].forEach((id) => this.addBatch("shadow", id));
    this.begin();
  }

  begin() {
    this.count = 0;
    this.batches.forEach((batch) => (batch.count = 0));
  }

  add(look: Look, skeleton: Skeleton, root: THREE.Matrix4, showing: Showing) {
    const { detail, seen, casts, fade, sun } = showing;
    if (this.count >= this.capacity) return;
    const far = detail === "far";
    const outline = outlineOf(look.outfit);
    if (seen) this.enter(`${detail}-${far ? outline : look.outfit}`);
    // Whoever has a shadow of their own casts that; the rest cast their outline.
    if (casts) {
      const own = `shadow-${look.outfit}`;
      this.enter(this.batches.has(own) ? own : `shadow-${outline}`);
    }
    const row = this.count * TEXELS * 4;
    skeleton.write(this.data, row, root);
    const colors = far ? outlineColors(look) : look.colors;
    colors.forEach((tint, i) => tint.toArray(this.data, row + BONE_FLOATS + i * 4));
    this.data.set([look.build, fade, sun], row + BUILD_TEXEL * 4);
    this.count += 1;
  }

  end() {
    this.batches.forEach(({ mesh, slot, count }, key) => {
      mesh.visible = count > 0;
      slot.needsUpdate = mesh.visible;
      if (!key.startsWith("shadow")) mesh.geometry.instanceCount = count;
    });
    this.texture.needsUpdate = this.count > 0;
  }

  dispose() {
    this.batches.forEach(({ mesh }) => mesh.geometry.dispose());
    this.body.dispose();
    this.depth.dispose();
    this.texture.dispose();
    this.group.clear();
  }

  private enter(key: string) {
    const batch = this.batches.get(key)!;
    batch.slot.setX(batch.count, this.count);
    batch.count += 1;
  }

  private addBatch(use: Detail | "shadow", id: OutfitId | Outline) {
    const geometry = new THREE.InstancedBufferGeometry().copy(
      outfitGeometry(id, CUTS[use]) as THREE.InstancedBufferGeometry
    );
    const slot = new THREE.InstancedBufferAttribute(new Float32Array(this.capacity), 1);
    slot.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("slot", slot);
    const mesh = new THREE.Mesh(geometry, this.body as THREE.Material);
    mesh.receiveShadow = this.shadows;
    // One draw covers people all round the player, so it would never be culled.
    mesh.frustumCulled = false;
    const batch: Batch = { mesh, slot, count: 0 };
    if (use === "shadow") {
      mesh.customDepthMaterial = this.depth;
      castOnly(
        mesh,
        () => batch.count,
        (count) => (geometry.instanceCount = count)
      );
    }
    this.group.add(mesh);
    this.batches.set(`${use}-${id}`, batch);
  }
}
