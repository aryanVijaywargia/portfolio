import * as THREE from "three";

import { inkMaterial, PALETTE, toonMaterial } from "../toon";
import { ALONG } from "./batch";

/** What a flat surface is made of; stored in `uv.x`. `uv.y` is the distance along the road. */
export const SURFACE = {
  plain: 0,
  asphalt: 1,
  paving: 2,
  paintedKerb: 3,
  grass: 4,
  earth: 5,
} as const;

export type CityUniforms = {
  /** Point that must stay visible. */
  cutFocus: { value: THREE.Vector3 };
  /** Radius in metres of the opening around it; 0 closes the cutaway. */
  cutRadius: { value: number };
  time: { value: number };
};

export const createUniforms = (): CityUniforms => ({
  cutFocus: { value: new THREE.Vector3() },
  cutRadius: { value: 0 },
  time: { value: 0 },
});

type Shader = THREE.WebGLProgramParametersWithUniforms;

const WORLD_POSITION = /* glsl */ `
  vec4 cityWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    cityWorld = instanceMatrix * cityWorld;
  #endif
  vCity = (modelMatrix * cityWorld).xyz;
`;

const passWorldPosition = (shader: Shader, declare = "", assign = "") => {
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\nvarying vec3 vCity;\n${declare}`)
    .replace(
      "#include <project_vertex>",
      `#include <project_vertex>\n${WORLD_POSITION}\n${assign}`
    );
  shader.fragmentShader = shader.fragmentShader.replace(
    "#include <common>",
    `#include <common>\nvarying vec3 vCity;\n${declare}`
  );
};

/**
 * Screen-door opening around the line from the camera to the focus. Anything lower than `floor`
 * metres stays, so a cut building still reads as a stub of wall. Ink opens a little wider, or its
 * far side would show through the gap.
 */
const cutaway = (material: THREE.Material, uniforms: CityUniforms, floor: number, widen = 1) => {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      cutFocus: uniforms.cutFocus,
      cutRadius: uniforms.cutRadius,
    });
    passWorldPosition(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform vec3 cutFocus;
        uniform float cutRadius;
        float bayer2(vec2 p) { p = floor(p); return fract(p.x / 2.0 + p.y * p.y * 0.75); }
        float bayer4(vec2 p) { return bayer2(p * 0.5) * 0.25 + bayer2(p); }`
      )
      .replace(
        "#include <clipping_planes_fragment>",
        /* glsl */ `#include <clipping_planes_fragment>
        if (cutRadius > 0.01 && vCity.y > ${floor.toFixed(2)}) {
          vec3 sight = cutFocus - cameraPosition;
          float reach = length(sight);
          sight /= reach;
          vec3 offset = vCity - cameraPosition;
          float depth = dot(offset, sight);
          if (depth < reach - 0.5) {
            float edge = cutRadius * ${widen.toFixed(2)} * (0.3 + 0.7 * depth / reach);
            float keep = smoothstep(edge * 0.72, edge, length(offset - sight * depth));
            if (keep < bayer4(gl_FragCoord.xy) + 0.03) discard;
          }
        }`
      );
  };
  material.customProgramCacheKey = () => `city-cut-${floor}`;
  return material;
};

export const createMaterials = (uniforms: CityUniforms, atlas: THREE.Texture) => {
  const solid = cutaway(toonMaterial({ map: atlas }), uniforms, 1.5);
  const ink = cutaway(inkMaterial(), uniforms, 0.4, 1.35);

  const flat = toonMaterial();
  flat.onBeforeCompile = (shader) => {
    passWorldPosition(
      shader,
      "varying vec2 vSurface;",
      `vSurface = uv * vec2(1.0, 1.0 / ${ALONG}.0);`
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        float cityHash(vec2 p) {
          p = fract(p * vec2(0.1031, 0.1030));
          p += dot(p, p.yx + 33.33);
          return fract((p.x + p.y) * p.x);
        }
        float cityNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(cityHash(i), cityHash(i + vec2(1.0, 0.0)), f.x),
            mix(cityHash(i + vec2(0.0, 1.0)), cityHash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }
        // Short pen strokes in pairs, like drawn blades of grass.
        float cityBlades(vec2 g, float share) {
          vec2 tuft = g / vec2(1.1, 1.5);
          float seed = cityHash(floor(tuft));
          vec2 q = fract(tuft) - vec2(0.3 + 0.4 * seed, 0.5);
          return step(share, seed) * step(abs(abs(q.x) - 0.12 - q.y * 0.25), 0.045)
            * step(abs(q.y), 0.17);
        }`
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec2 g = vCity.xz;
          int surface = int(vSurface.x + 0.5);
          if (surface == 1) {
            // Resurfaced patches and a little grit.
            diffuseColor.rgb *= 0.95 + 0.09 * step(0.72, cityHash(floor(g / vec2(5.0, 3.0))));
            diffuseColor.rgb *= 1.0 + 0.14 * step(0.93, cityHash(floor(g * 3.0)));
          } else if (surface == 2) {
            vec2 slab = g / 1.5;
            slab.x += 0.5 * mod(floor(slab.y), 2.0);
            vec2 joint = abs(fract(slab) - 0.5);
            float line = smoothstep(0.455, 0.475, max(joint.x, joint.y));
            float fade = 1.0 - smoothstep(0.05, 0.16, fwidth(slab.y));
            diffuseColor.rgb *= 1.0 - 0.2 * line * fade;
            diffuseColor.rgb *= 0.95 + 0.08 * cityHash(floor(slab));
          } else if (surface == 3) {
            float block = step(0.5, fract(vSurface.y / 2.4));
            diffuseColor.rgb = mix(vec3(0.012, 0.013, 0.016), vec3(0.88, 0.82, 0.68), block);
          } else if (surface == 4) {
            diffuseColor.rgb *= 0.92 + 0.14 * step(0.52, cityNoise(g / 5.0));
            diffuseColor.rgb *= 1.0 - 0.32 * cityBlades(g, 0.62);
          } else if (surface == 5) {
            // Hard-edged patches: dry grass over a lighter crust, then pebbles.
            float patches = cityNoise(g / 6.5) + 0.35 * cityNoise(g / 1.9);
            float grassy = step(0.8, patches);
            float worn = step(patches, 0.46);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.40, 0.14), 0.34 * grassy);
            diffuseColor.rgb *= 1.0 + 0.12 * worn;
            diffuseColor.rgb *= 1.0 - 0.3 * grassy * cityBlades(g, 0.55);
            float seed = cityHash(floor(g / 1.7));
            vec2 q = fract(g / 1.7) - vec2(0.25 + 0.5 * seed, 0.35 + 0.3 * fract(seed * 17.0));
            diffuseColor.rgb *= 1.0 - 0.2 * step(0.8, seed) * step(length(q * vec2(1.0, 1.7)), 0.1);
          }
        }`
      );
  };
  flat.customProgramCacheKey = () => "city-flat";
  return { solid, ink, flat };
};

/**
 * Water in three hard depth bands with drawn ripples. `shore` holds the distance to the nearest
 * bank, 0 to 1 over `reach` metres. `uv.x` is 0 for open water and 1 for small, still water.
 */
export const createWaterMaterial = (
  uniforms: CityUniforms,
  shore: THREE.Texture,
  bounds: { minX: number; minZ: number; width: number; depth: number },
  reach: number
) => {
  const material = toonMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time: uniforms.time,
      shore: { value: shore },
      shoreBounds: {
        value: new THREE.Vector4(bounds.minX, bounds.minZ, bounds.width, bounds.depth),
      },
      foam: { value: new THREE.Color(PALETTE.paper) },
    });
    passWorldPosition(
      shader,
      "varying vec2 vSurface;",
      `vSurface = uv * vec2(1.0, 1.0 / ${ALONG}.0);`
    );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `#include <common>
        uniform float time;
        uniform sampler2D shore;
        uniform vec4 shoreBounds;
        uniform vec3 foam;
        float cityHash(vec2 p) {
          p = fract(p * vec2(0.1031, 0.1030));
          p += dot(p, p.yx + 33.33);
          return fract((p.x + p.y) * p.x);
        }
        // Broken pen strokes drifting along rows.
        float strokes(vec2 p, float row, float span, float speed, float share) {
          float lane = floor(p.y / row);
          float slide = p.x + cityHash(vec2(lane, 7.0)) * 90.0 + time * speed;
          float piece = floor(slide / span);
          float seed = cityHash(vec2(piece, lane));
          float t = fract(slide / span) * 2.0 - 1.0;
          float bend = (fract(p.y / row) - 0.5) * row + 0.22 * cos(t * 3.0);
          float length = 0.35 + 0.5 * fract(seed * 13.0);
          float width = 0.12 * (1.0 - smoothstep(length * 0.4, length, abs(t)));
          return step(share, seed) * step(abs(bend), width) * step(0.02, width);
        }`
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `#include <color_fragment>
        {
          vec2 g = vCity.xz;
          float still = vSurface.x;
          float bank = texture2D(shore, (g - shoreBounds.xy) / shoreBounds.zw).r * ${reach.toFixed(
            1
          )};
          float wobble = 0.35 * sin(g.x * 0.5 + time * 0.6) + 0.35 * sin(g.y * 0.43 - time * 0.5);
          vec3 deep = diffuseColor.rgb;
          vec3 mid = mix(deep, vec3(0.32, 0.55, 0.47), 0.4);
          vec3 shallow = mix(deep, vec3(0.62, 0.74, 0.55), 0.62);
          float d = bank + wobble;
          vec3 water = d < 2.4 ? shallow : d < 7.0 ? mid : deep;
          float pulse = 0.4 + 0.25 * sin(time * 0.9 + g.x * 0.13 + g.y * 0.17);
          float line = step(abs(bank - 0.75 - pulse), 0.13);
          line = max(line, step(abs(d - 4.3), 0.07) * step(0.35, cityHash(floor(g / 3.0))));
          float open = strokes(vec2(g.x * 0.94 + g.y * 0.34, g.y * 0.94 - g.x * 0.34), 2.6, 9.0, 0.5, 0.62);
          float pond = strokes(vec2(g.x * 0.7 - g.y * 0.7, g.y * 0.7 + g.x * 0.7), 1.9, 5.0, 0.2, 0.74);
          line = max(line, mix(open, pond, step(0.5, still)) * 0.62);
          diffuseColor.rgb = mix(water, foam, line * 0.8);
        }`
      );
  };
  material.customProgramCacheKey = () => "city-water";
  return material;
};
