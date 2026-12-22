import * as THREE from "three";

import { PALETTE, solidMaterial, sunTimes } from "../materials";
import type { QualityPreset } from "../quality";
import { SKY_GLSL } from "../sky";
import { ALONG } from "./batch";

/** What a flat surface is made of; stored in `uv.x`. `uv.y` is the distance along the road. */
export const SURFACE = {
  plain: 0,
  asphalt: 1,
  paving: 2,
  kerb: 3,
  grass: 4,
  earth: 5,
  paint: 6,
} as const;

export type CityUniforms = {
  time: { value: number };
  /** Centre of the live shadow map. Beyond its reach the baked shadows take over. */
  focus: { value: THREE.Vector2 };
  noise: { value: THREE.Texture };
  bumps: { value: THREE.Texture };
  shade: { value: THREE.Texture | null };
  shadeBounds: { value: THREE.Vector4 };
};

export const createUniforms = (textures: {
  noise: THREE.Texture;
  bumps: THREE.Texture;
}): CityUniforms => ({
  time: { value: 0 },
  focus: { value: new THREE.Vector2() },
  noise: { value: textures.noise },
  bumps: { value: textures.bumps },
  shade: { value: null },
  shadeBounds: { value: new THREE.Vector4(0, 0, 1, 1) },
});

/** Metres from the player over which the baked shadows take over from the shadow map. */
export const bakedReach = ({ shadowSpan }: QualityPreset) => [
  shadowSpan * 0.42 * 0.72,
  shadowSpan * 0.42,
];

type Shader = THREE.WebGLProgramParametersWithUniforms;
type Parts = {
  /** Vertex code after the world position `vCity` and normal `vFacing` are known. */
  vertex?: string;
  declare?: string;
  /** Extra fragment functions. */
  common?: string;
  /** Runs once `diffuseColor` holds the vertex colour. May set `cityRough`, `cityBump`, `cityAo`. */
  color: string;
  /** Runs on the lit colour, before the haze. */
  finish?: string;
};

/**
 * What every city surface shares: world position, the noise textures, baked shadows where the
 * shadow map does not reach, and haze that takes the colour of the sky behind it.
 */
const dress = (shader: Shader, uniforms: CityUniforms, preset: QualityPreset, parts: Parts) => {
  Object.assign(shader.uniforms, uniforms);
  const varyings = `varying vec3 vCity;\nvarying vec3 vFacing;\n${parts.declare ?? ""}`;
  const [bakedFrom, bakedTo] = bakedReach(preset).map((metres) => metres.toFixed(1));
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${varyings}\nuniform float time;`)
    .replace(
      "#include <project_vertex>",
      /* glsl */ `
      vec4 cityWorld = vec4(transformed, 1.0);
      vFacing = objectNormal;
      #ifdef USE_INSTANCING
        cityWorld = instanceMatrix * cityWorld;
        vFacing = mat3(instanceMatrix) * vFacing;
      #endif
      vCity = (modelMatrix * cityWorld).xyz;
      ${parts.vertex ?? ""}
      #include <project_vertex>`
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      /* glsl */ `#include <common>
      ${varyings}
      uniform float time;
      uniform vec2 focus;
      uniform sampler2D noise;
      uniform sampler2D bumps;
      uniform sampler2D shade;
      uniform vec4 shadeBounds;
      ${SKY_GLSL}
      vec4 shadeAt(vec2 p) { return texture2D(shade, (p - shadeBounds.xy) / shadeBounds.zw); }
      /** 1 in the sun, 0 behind a building or tree. */
      float openSun(vec3 p, vec3 n) {
        float top = shadeAt(p.xz + n.xz * 0.55 + normalize(SUN.xz) * 0.35).r * 25.5;
        float open = 1.0 - smoothstep(0.1, 0.75, top - p.y);
        ${
          preset.shadowMapSize
            ? `float away = distance(p.xz, focus);
        return mix(1.0, open, smoothstep(${bakedFrom}, ${bakedTo}, away));`
            : "return open;"
        }
      }
      float cityHash(vec2 p) {
        vec3 q = fract(vec3(p.xyx) * 0.1031);
        q += dot(q, q.yzx + 33.33);
        return fract((q.x + q.y) * q.z);
      }
      float cityRough = 0.9;
      float cityAo = 1.0;
      vec3 cityBump = vec3(0.0);
      ${parts.common ?? ""}`
    )
    .replace("#include <color_fragment>", `#include <color_fragment>\n{ ${parts.color} }`)
    .replace(
      "#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * cityRough, 0.04, 1.0);"
    )
    .replace(
      "#include <normal_fragment_maps>",
      "normal = normalize(normal + (viewMatrix * vec4(cityBump, 0.0)).xyz);"
    )
    .replace("#include <lights_fragment_begin>", sunTimes("openSun(vCity, normalize(vFacing))"))
    .replace(
      "#include <aomap_fragment>",
      /* glsl */ `
      reflectedLight.indirectDiffuse *= cityAo;
      reflectedLight.indirectSpecular *= cityAo;`
    )
    .replace(
      "#include <opaque_fragment>",
      /* glsl */ `
      ${parts.finish ?? ""}
      outgoingLight = inHaze(outgoingLight, vCity - cameraPosition);
      #include <opaque_fragment>`
    )
    .replace("#include <fog_fragment>", "");
};

/** Walls, signs, props: painted from the atlas, then weathered. */
const createSolid = (uniforms: CityUniforms, preset: QualityPreset, atlas: THREE.Texture) => {
  const material = solidMaterial({ map: atlas });
  const base = material.onBeforeCompile;
  material.onBeforeCompile = (shader, gl) => {
    base.call(material, shader, gl);
    shader.vertexShader = shader.vertexShader
      .replace("attribute vec2 surface;", "attribute vec4 surface;\nvarying vec2 vWear;")
      .replace("vSurface = surface;", "vSurface = surface.xy;\nvWear = surface.zw;");
    dress(shader, uniforms, preset, {
      common: "varying vec2 vWear;",
      color: /* glsl */ `
        vec3 n = normalize(vFacing);
        float upright = 1.0 - abs(n.y);
        vec2 face = upright > 0.5
          ? vec2(dot(vCity.xz, normalize(vec2(-n.z, n.x) + 1e-4)), vCity.y)
          : vCity.xz;
        vec4 blotch = texture2D(noise, face * 0.043);
        vec4 fine = texture2D(noise, face * 0.31);
        float wear = vWear.y;
        // Sun-bleached patches, run marks below ledges, and mud splashed up from the street.
        diffuseColor.rgb *= 1.0 + wear * ((blotch.r - 0.5) * 0.42 + (fine.g - 0.5) * 0.24);
        float runs = texture2D(noise, vec2(face.x * 0.33, face.y * 0.021)).g;
        float damp = smoothstep(0.5, 1.0, runs) * smoothstep(0.5, 0.95, blotch.g * 0.6 + blotch.r * 0.5);
        diffuseColor.rgb *= 1.0 - wear * upright * damp * 0.42;
        float splash = (1.0 - smoothstep(0.15, 1.15 + blotch.g * 0.8, vCity.y)) * upright;
        diffuseColor.rgb = mix(
          diffuseColor.rgb,
          diffuseColor.rgb * 0.42 + vec3(0.075, 0.05, 0.03),
          wear * splash * 0.72
        );
        cityRough = 1.0 - (1.0 - wear) * 0.12 * fine.g;
        cityAo = mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 2.2, vCity.y), upright);
        vec4 slope = texture2D(bumps, face * 0.62) - 0.5;
        vec2 dent = (slope.xy * 0.5 + slope.zw * 0.5) * wear * 0.42;
        cityBump = upright > 0.5 ? vec3(-n.z * dent.x, dent.y, n.x * dent.x) : vec3(dent.x, 0.0, dent.y);
      `,
      finish: "outgoingLight += diffuseColor.rgb * vec3(1.0, 0.82, 0.58) * vWear.x * 2.6;",
    });
  };
  material.customProgramCacheKey = () => `city-solid-${preset.shadowSpan}`;
  return material;
};

/** Ground: tarmac, paving, earth and grass, all worked out from the position on the map. */
const createFlat = (uniforms: CityUniforms, preset: QualityPreset) => {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  material.onBeforeCompile = (shader) =>
    dress(shader, uniforms, preset, {
      declare: "varying vec2 vKind;",
      vertex: `vKind = uv * vec2(1.0, 1.0 / ${ALONG}.0);`,
      common: /* glsl */ `
        /** Joint lines of width w around whole numbers, softened to the size of a pixel. */
        float joints(vec2 cell, float w) {
          vec2 soft = fwidth(cell) + 1e-4;
          vec2 gap = 0.5 - abs(fract(cell) - 0.5);
          vec2 line = 1.0 - smoothstep(vec2(w), vec2(w) + soft, gap);
          line *= clamp(1.4 - soft * 2.4, 0.0, 1.0);
          return max(line.x, line.y);
        }`,
      color: /* glsl */ `
        vec2 g = vCity.xz;
        int kind = int(vKind.x + 0.5);
        vec4 place = shadeAt(g);
        float kerb = place.b * 15.94 - 8.0;
        vec4 broad = texture2D(noise, g * 0.0137);
        vec4 mid = texture2D(noise, g * 0.071 + 0.3);
        vec4 fine = texture2D(noise, g * 0.47);
        vec4 slope = texture2D(bumps, g * 0.53) - 0.5;
        vec4 grit = texture2D(bumps, g * 1.7) - 0.5;
        vec3 tone = diffuseColor.rgb;
        vec3 dust = vec3(0.36, 0.255, 0.165);
        cityAo = place.g;
        if (kind == ${SURFACE.asphalt} || kind == ${SURFACE.paint}) {
          vec3 paint = tone;
          if (kind == ${SURFACE.paint}) tone = vec3(0.075, 0.072, 0.072);
          tone *= vec3(1.0, 0.985, 0.92) * (0.72 + 0.5 * broad.r + 0.34 * (mid.g - 0.5) + 0.6 * (fine.a - 0.5));
          // Patches of newer tar, with crisp edges.
          float patches = smoothstep(0.70, 0.725, texture2D(noise, g * vec2(0.019, 0.027) + 0.77).r);
          tone *= 1.0 - 0.42 * patches;
          // Two polished wheel tracks on each side of the road.
          float track = exp(-pow((-kerb - 1.7) * 1.7, 2.0)) + exp(-pow((-kerb - 3.4) * 1.7, 2.0));
          tone *= 1.0 - 0.17 * track * (0.5 + mid.r);
          float crack = 1.0 - smoothstep(0.02, 0.16, texture2D(noise, g * 0.034 + 0.13).b);
          crack *= smoothstep(0.42, 0.6, broad.g) * (1.0 - patches);
          tone *= 1.0 - 0.62 * crack;
          float oil = smoothstep(0.74, 0.86, texture2D(noise, g * 0.11 + 0.41).g);
          tone *= 1.0 - 0.4 * oil * track;
          // Dust gathers against the kerb and drifts out in tongues.
          float drift = smoothstep(-1.5 + mid.r * 0.9 - broad.g * 1.4, 0.0, kerb);
          tone = mix(tone, dust * (0.7 + 0.5 * fine.g), clamp(drift * 0.75 + 0.10 * mid.r, 0.0, 0.85));
          cityRough = 0.95 - 0.09 * patches - 0.1 * track - 0.08 * oil * track;
          cityBump = vec3(grit.z, 0.0, grit.w) * 0.55 + vec3(slope.x, 0.0, slope.y) * 0.22;
          if (kind == ${SURFACE.paint}) {
            float worn = smoothstep(0.28, 0.62, mid.g * 0.55 + fine.g * 0.45 + 0.12 - 0.25 * track);
            tone = mix(tone, paint * (0.75 + 0.3 * mid.r), worn * 0.88);
          }
        } else if (kind == ${SURFACE.paving}) {
          // Interlocking blocks with sand in the joints; some have sunk or been replaced.
          vec2 slab = g / vec2(0.32, 0.16);
          slab.x += 0.5 * mod(floor(slab.y), 2.0);
          float line = joints(slab, 0.035);
          float each = cityHash(floor(slab));
          float seen = clamp(1.3 - max(fwidth(slab.x), fwidth(slab.y)) * 2.0, 0.0, 1.0);
          tone *= 0.72 + 0.5 * broad.r + 0.3 * (mid.g - 0.5) + (each - 0.5) * 0.22 * seen;
          tone = mix(tone, vec3(0.25, 0.13, 0.095) * (0.8 + 0.4 * mid.g), 0.55 * step(0.55, each) * seen);
          tone *= 1.0 - 0.38 * line;
          float dirt = smoothstep(0.45, 0.8, mid.r * 0.6 + broad.g * 0.5);
          tone = mix(tone, dust * (0.65 + 0.5 * fine.g), dirt * 0.55);
          cityBump = vec3(slope.x + grit.z, 0.0, slope.y + grit.w) * 0.3;
          cityRough = 0.9;
        } else if (kind == ${SURFACE.kerb}) {
          float cut = joints(vec2(vKind.y / 0.9, 0.5), 0.015);
          tone *= (0.62 + 0.5 * mid.r + 0.4 * (fine.g - 0.5)) * (1.0 - 0.55 * cut);
          tone = mix(tone, dust * 0.7, 0.45 * smoothstep(0.4, 0.75, mid.g));
          cityBump = vec3(slope.x, 0.0, slope.y) * 0.5;
        } else if (kind >= ${SURFACE.grass}) {
          float lush = kind == ${SURFACE.grass} ? 0.45 : 0.0;
          float green = smoothstep(0.52, 0.72, broad.r * 0.5 + mid.r * 0.5 + lush - 0.08);
          vec3 soil = tone * (0.66 + 0.4 * mid.g + 0.55 * (fine.a - 0.5) + 0.3 * (fine.g - 0.5));
          soil = mix(soil, soil * vec3(0.62, 0.57, 0.52), smoothstep(0.55, 0.8, mid.b * 0.3 + broad.g * 0.7));
          vec3 blades = mix(vec3(0.085, 0.10, 0.028), vec3(0.23, 0.20, 0.065), mid.g);
          blades *= 0.55 + 0.9 * fine.g;
          tone = mix(soil, blades, green * 0.9);
          // Pebbles.
          vec2 stone = g * 2.3;
          float seed = cityHash(floor(stone));
          float pebble = step(0.86, seed) * (1.0 - smoothstep(0.10, 0.16, length(fract(stone) - 0.5)));
          tone = mix(tone, vec3(0.32, 0.27, 0.22), pebble * (1.0 - green) * 0.6);
          cityBump = vec3(slope.x + grit.z, 0.0, slope.y + grit.w) * (0.7 + green * 0.5);
          cityRough = 0.97;
        } else {
          tone *= 0.75 + 0.4 * mid.r + 0.3 * (fine.g - 0.5);
          cityBump = vec3(slope.x, 0.0, slope.y) * 0.3;
        }
        diffuseColor.rgb = max(tone, 0.0);`,
      // Dust and grit catch a low sun at a glancing angle far more than a flat plane would.
    });
  material.customProgramCacheKey = () => `city-flat-${preset.shadowSpan}`;
  return material;
};

/** Leaves, flowers and grass: cut out of a texture, stirred by the wind, lit through from behind. */
const createFoliage = (uniforms: CityUniforms, preset: QualityPreset, leaves: THREE.Texture) => {
  const material = new THREE.MeshStandardMaterial({
    map: leaves,
    vertexColors: true,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    alphaToCoverage: preset.shadowMapSize > 0,
    roughness: 1,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      "#include <common>",
      "#include <common>\nattribute vec4 surface;"
    );
    // Each leaf card takes its light from the shape of the whole crown, whichever side is seen.
    shader.fragmentShader = shader.fragmentShader.replace(
      "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;",
      "float faceDirection = 1.0;"
    );
    dress(shader, uniforms, preset, {
      declare: "varying vec2 vLeaf;",
      vertex: /* glsl */ `
        // x: how leafy, against wood; y: how deep inside the crown.
        vLeaf = surface.zw;
        float gust = sin(time * 1.3 + vCity.x * 0.35 + vCity.z * 0.27)
          + 0.5 * sin(time * 3.1 + vCity.x * 1.3 + position.y * 2.0);
        transformed.xz += vec2(0.022, 0.016) * gust * surface.z * min(position.y * 0.35, 1.4);`,
      color: /* glsl */ `
        cityAo = mix(1.0, 0.42, vLeaf.y);
        float patchy = texture2D(noise, vCity.xz * 0.09 + vCity.y * 0.05).g;
        diffuseColor.rgb *= 0.78 + 0.44 * patchy;`,
      finish: /* glsl */ `
        vec3 eye = normalize(vCity - cameraPosition);
        float through = pow(max(dot(eye, SUN), 0.0), 3.0) * 0.7 + 0.1;
        outgoingLight += vLeaf.x * (1.0 - 0.75 * vLeaf.y) * through * openSun(vCity, vec3(0.0))
          * diffuseColor.rgb * vec3(2.2, 1.7, 0.6);`,
    });
  };
  material.customProgramCacheKey = () => `city-foliage-${preset.shadowSpan}`;
  return material;
};

/** Lake water: sky mirrored on moving wavelets, green and murky underneath, glitter below the sun. */
export const createWaterMaterial = (uniforms: CityUniforms, preset: QualityPreset) => {
  const material = new THREE.MeshStandardMaterial({ color: PALETTE.lakeDeep, roughness: 1 });
  material.onBeforeCompile = (shader) =>
    dress(shader, uniforms, preset, {
      color: "",
      finish: /* glsl */ `
        vec3 sight = vCity - cameraPosition;
        float reach = length(sight);
        vec3 eye = sight / reach;
        vec2 g = vCity.xz;
        float inside = shadeBounds.x < g.x && g.x < shadeBounds.x + shadeBounds.z
          && shadeBounds.y < g.y && g.y < shadeBounds.y + shadeBounds.w ? 1.0 : 0.0;
        float bank = mix(8.0, 8.0 - shadeAt(g).a * 15.94, inside);
        vec2 tilt = vec2(0.0);
        ${
          preset.waves
            ? `tilt += (texture2D(bumps, g * 0.021 + time * vec2(0.0065, 0.004)).xy - 0.5) * 0.55;
        tilt += (texture2D(bumps, g.yx * 0.083 - time * vec2(0.013, 0.008)).xy - 0.5) * 0.6;`
            : ""
        }
        ${
          preset.waves > 1
            ? "tilt += (texture2D(bumps, g * 0.21 + time * vec2(-0.02, 0.031)).xy - 0.5) * 0.45;"
            : ""
        }
        // Waves flatten into a sheen far away, stretched towards the viewer.
        float calm = 1.0 / (1.0 + reach * 0.012);
        vec3 n = normalize(vec3(tilt.x * (0.25 + calm), 1.0, tilt.y * (0.25 + calm)));
        float facing = max(dot(-eye, n), 0.0);
        float fresnel = 0.03 + 0.97 * pow(1.0 - facing, 4.6);
        vec3 bounce = reflect(eye, n);
        bounce.y = abs(bounce.y) + 0.015;
        vec3 mirrored = skyTone(normalize(bounce));
        // The far bank and its trees stand on their heads in the water.
        float bankside = 1.0 - smoothstep(0.03, 0.11, bounce.y + tilt.y * 0.12);
        mirrored = mix(mirrored, mirrored * vec3(0.30, 0.31, 0.33), bankside * 0.62);
        float murk = 1.0 - smoothstep(0.0, 3.2, bank);
        vec3 body = mix(vec3(0.020, 0.062, 0.068), vec3(0.115, 0.115, 0.058), murk * 0.8);
        body *= 0.75 + 0.5 * texture2D(noise, g * 0.006).r;
        float sunny = mix(1.0, 1.0 - smoothstep(0.1, 0.75, shadeAt(g).r * 25.5), inside);
        body *= 0.62 + 0.38 * sunny;
        vec3 wave = mix(body, mirrored, clamp(fresnel, 0.0, 0.94));
        ${
          preset.waves
            ? `vec3 middle = normalize(SUN - eye);
        float wide = pow(max(dot(n, middle), 0.0), 90.0);
        vec2 spark = texture2D(bumps, g * 0.33 + time * vec2(0.05, -0.04)).xy - 0.5;
        vec3 chop = normalize(vec3(tilt.x + spark.x * 1.1, 1.0, tilt.y + spark.y * 1.1));
        float sharp = pow(max(dot(chop, middle), 0.0), 700.0);
        wave += vec3(1.0, 0.62, 0.28) * sunny * (wide * 0.55 + sharp * 9.0);`
            : "wave += vec3(0.5, 0.3, 0.12) * pow(max(dot(reflect(eye, n), SUN), 0.0), 24.0);"
        }
        float lap = smoothstep(0.42, 0.0, bank - 0.12 * sin(time * 0.9 + g.x * 0.6 + g.y * 0.4));
        wave += vec3(0.16, 0.13, 0.10) * lap * texture2D(noise, g * 0.5 + time * 0.01).g;
        outgoingLight = wave;`,
    });
  material.customProgramCacheKey = () => `city-water-${preset.waves}`;
  return material;
};

export const createMaterials = (
  uniforms: CityUniforms,
  preset: QualityPreset,
  textures: { atlas: THREE.Texture; leaves: THREE.Texture }
) => ({
  solid: createSolid(uniforms, preset, textures.atlas),
  flat: createFlat(uniforms, preset),
  foliage: createFoliage(uniforms, preset, textures.leaves),
  water: createWaterMaterial(uniforms, preset),
});
