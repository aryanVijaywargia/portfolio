import * as THREE from "three";

import { solidMaterial, sunTimes } from "../materials";
import { PART, type Part } from "./assembly";

const is = (part: Part) => `abs(part.w - ${PART[part]}.0) < 0.5`;

/**
 * `motion` is steer, wheel spin and crank turn. `sway` is the pitch and roll of a body on its
 * springs, which wheels do not share.
 */
const PLACE = /* glsl */ `
  attribute vec4 part;
  attribute vec3 motion;
  attribute vec2 sway;
  vec3 turnX(vec3 v, float a) {
    float c = cos(a), s = sin(a);
    return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
  }
  vec3 turnY(vec3 v, float a) {
    float c = cos(a), s = sin(a);
    return vec3(c * v.x + s * v.z, v.y, c * v.z - s * v.x);
  }
  vec3 turnZ(vec3 v, float a) {
    float c = cos(a), s = sin(a);
    return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
  }
  vec3 turnPart(vec3 v) {
    if (${is("wheel")} || ${is("frontWheel")}) v = turnX(v, motion.y);
    if (${is("crank")}) v = turnX(v, motion.z);
    if (${is("frontWheel")} || ${is("fork")}) v = turnY(v, motion.x);
    return v;
  }
  vec3 swayBody(vec3 v) {
    if (${is("wheel")} || ${is("frontWheel")}) return v;
    return turnX(turnZ(v, sway.y), sway.x);
  }
  vec3 placePart(vec3 p) {
    vec3 spring = vec3(0.0, 0.32, 0.0);
    return swayBody(turnPart(p - part.xyz) + part.xyz - spring) + spring;
  }
`;

/** `lamps` is power, brake, left and right, each 0 to 1. */
const LAMPS = /* glsl */ `
  #include <color_vertex>
  vGlow = vec3(0.0);
  vSun = sun;
  if (${is("paint")}) vColor *= paintColor;
  if (${is("head")}) {
    vColor *= vec3(0.72, 0.72, 0.68);
    vGlow = vec3(1.0, 0.82, 0.55) * 1.8 * lamps.x;
  }
  if (${is("tail")}) {
    vColor *= vec3(0.26, 0.006, 0.006);
    vGlow = vec3(1.0, 0.018, 0.01) * (0.2 * lamps.x + 1.0 * lamps.y);
  }
  if (${is("left")} || ${is("right")}) {
    vColor *= vec3(0.55, 0.17, 0.02);
    vGlow = vec3(1.0, 0.2, 0.0) * 1.0 * (${is("left")} ? lamps.z : lamps.w);
  }
`;

export const vehicleMaterial = () => {
  const material = solidMaterial();
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        ${PLACE}
        attribute vec4 lamps;
        attribute vec3 paintColor;
        attribute float sun;
        varying float vSun;
        varying vec3 vGlow;`
      )
      .replace("#include <color_vertex>", LAMPS)
      .replace("#include <beginnormal_vertex>", "vec3 objectNormal = swayBody(turnPart(normal));")
      .replace("#include <begin_vertex>", "vec3 transformed = placePart(position);");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGlow;\nvarying float vSun;")
      .replace("#include <lights_fragment_begin>", sunTimes("vSun"))
      .replace(
        "#include <emissivemap_fragment>",
        "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vGlow;"
      );
  };
  material.customProgramCacheKey = () => "boring-vehicle";
  return material;
};

/** The stand-in for shadows stays under the surface, which would otherwise darken itself. */
const INSET = "vec3 transformed = placePart(position - normal * 0.02);";

export const vehicleShadowMaterial = () => {
  const material = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${PLACE}`)
      .replace("#include <begin_vertex>", INSET);
  };
  material.customProgramCacheKey = () => "boring-vehicle-shadow";
  return material;
};
