import * as THREE from "three";

import type { QualityPreset } from "./quality";
import { SUN } from "./sun";
import { view } from "./view";

const HAZE = 0.0016;
const FAR = 2600;
const vec = ({ x, y, z }: THREE.Vector3) =>
  `vec3(${x.toFixed(4)}, ${y.toFixed(4)}, ${z.toFixed(4)})`;

/**
 * The evening sky as a function of direction, in linear light. The dome, the haze and the lake
 * all read it, which is what ties the picture together.
 */
export const SKY_GLSL = /* glsl */ `
  const vec3 SUN = ${vec(SUN)};
  vec3 skyTone(vec3 d) {
    float up = clamp(d.y, 0.0, 1.0);
    float facing = max(dot(d, SUN), 0.0);
    float side = 0.5 + 0.5 * dot(normalize(d.xz + 1e-5), normalize(SUN.xz));
    vec3 low = mix(vec3(0.56, 0.38, 0.38), vec3(1.02, 0.46, 0.15), pow(side, 1.8));
    vec3 middle = mix(vec3(0.30, 0.38, 0.56), vec3(0.66, 0.43, 0.34), side * side);
    vec3 high = vec3(0.10, 0.23, 0.48);
    vec3 tone = mix(low, middle, smoothstep(0.0, 0.26, up));
    tone = mix(tone, high, smoothstep(0.14, 0.85, up));
    tone += vec3(1.0, 0.50, 0.18) * (0.22 * pow(facing, 6.0) + 0.9 * pow(facing, 60.0));
    return tone;
  }
  vec3 inHaze(vec3 color, vec3 ray) {
    float reach = length(ray);
    vec3 d = ray / reach;
    float thick = 1.0 - exp(-reach * reach * ${(HAZE * HAZE).toExponential(3)});
    return mix(color, skyTone(normalize(vec3(d.x, 0.035 + max(d.y, 0.0), d.z))) * 0.92, thick);
  }
`;

const createDome = (noise: THREE.Texture) =>
  new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { noise: { value: noise } },
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        void main() {
          vRay = position;
          gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
          gl_Position.z = gl_Position.w * 0.99999;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform sampler2D noise;
        varying vec3 vRay;
        void main() {
          vec3 d = normalize(vRay);
          vec3 tone = skyTone(d);
          float facing = max(dot(d, SUN), 0.0);
          if (d.y > 0.0) {
            // Two decks of thin cloud, drawn out along the wind.
            vec2 plane = d.xz / (d.y + 0.16);
            vec2 wind = vec2(plane.x * 0.78 + plane.y * 0.62, plane.y * 0.78 - plane.x * 0.62);
            float shape = texture2D(noise, wind * vec2(0.035, 0.11)).r * 0.65
              + texture2D(noise, wind * vec2(0.12, 0.31) + 0.37).r * 0.35;
            float puffs = texture2D(noise, plane * 0.055 + 0.61).r * 0.7
              + texture2D(noise, plane * 0.21).g * 0.3;
            float veil = smoothstep(0.46, 0.86, shape) * 0.75;
            veil = max(veil, smoothstep(0.60, 0.78, puffs) * 0.85);
            veil *= smoothstep(0.015, 0.16, d.y);
            vec3 lit = mix(vec3(0.98, 0.62, 0.52), vec3(1.7, 0.98, 0.52), pow(facing, 3.0));
            tone = mix(tone, lit * (0.72 + 0.5 * shape), veil);
          }
          tone += vec3(1.0, 0.74, 0.42) * 26.0 * smoothstep(0.99962, 0.99985, facing);
          gl_FragColor = vec4(tone, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  );

/** Hills across the water and behind the town, in two hazy ranks. */
const createHills = () => {
  const group = new THREE.Group();
  [
    { radius: 1500, base: 34, swing: 74, seed: 1.7, haze: 0.72 },
    { radius: 1150, base: 16, swing: 34, seed: 4.1, haze: 0.5 },
  ].forEach(({ radius, base, swing, seed, haze }) => {
    const parts = 240;
    const points: number[] = [];
    const index: number[] = [];
    for (let k = 0; k <= parts; k += 1) {
      const a = (k / parts) * Math.PI * 2;
      const roll =
        0.5 +
        0.26 * Math.sin(a * 3 + seed) +
        0.16 * Math.sin(a * 7 + seed * 2.3) +
        0.06 * Math.sin(a * 19 + seed * 5) +
        0.03 * Math.sin(a * 43 + seed);
      const x = Math.sin(a) * radius;
      const z = Math.cos(a) * radius;
      points.push(x, -30, z, x, base + swing * Math.max(0, roll), z);
      if (k < parts) index.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 2, k * 2 + 1, k * 2 + 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setIndex(index);
    const material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec3 vRay;
        varying float vHigh;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vRay = world.xyz - cameraPosition;
          vHigh = position.y;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        varying vec3 vRay;
        varying float vHigh;
        void main() {
          vec3 d = normalize(vRay);
          vec3 air = skyTone(normalize(vec3(d.x, 0.03 + max(d.y, 0.0), d.z)));
          vec3 ridge = vec3(0.10, 0.13, 0.17);
          float mist = ${haze.toFixed(2)} + 0.28 * (1.0 - smoothstep(-5.0, 40.0, vHigh));
          gl_FragColor = vec4(mix(ridge, air * 0.86, min(mist, 1.0)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    group.add(new THREE.Mesh(geometry, material));
  });
  return group;
};

export type Atmosphere = {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  /** Call each frame. Shadows follow `focus`; the horizon follows the camera. */
  update(camera: THREE.Camera, focus: { x: number; z: number }): void;
  dispose(): void;
};

/** Sun, sky, haze and the light they give. Sets the scene's fog and environment. */
export const createAtmosphere = (
  scene: THREE.Scene,
  gl: THREE.WebGLRenderer,
  noise: THREE.Texture,
  preset: QualityPreset
): Atmosphere => {
  const group = new THREE.Group();
  group.name = "atmosphere";
  const dome = createDome(noise);
  dome.frustumCulled = false;
  dome.renderOrder = 10;
  const hills = createHills();
  scene.fog = new THREE.FogExp2("#d9a884", HAZE);

  const shadows = preset.shadowMapSize > 0;
  const sun = new THREE.DirectionalLight("#ffc184", 5.2);
  if (shadows) {
    const half = preset.shadowSpan / 2;
    sun.castShadow = true;
    sun.shadow.mapSize.set(preset.shadowMapSize, preset.shadowMapSize);
    Object.assign(sun.shadow.camera, {
      left: -half,
      right: half,
      top: half,
      bottom: -half,
      near: 1,
      far: 190,
    });
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.normalBias = 0.03;
    sun.shadow.bias = -0.0004;
    sun.shadow.radius = 2.4;
  }
  const fill = new THREE.HemisphereLight("#c4c8d6", "#b98a63", preset.environment ? 0.8 : 2.4);
  group.add(dome, hills, sun, sun.target, fill);

  let environment: THREE.WebGLRenderTarget | null = null;
  if (preset.environment) {
    const generator = new THREE.PMREMGenerator(gl);
    const room = new THREE.Scene();
    const sky = createDome(noise);
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(60, 24).rotateX(-Math.PI / 2).translate(0, -2, 0),
      new THREE.MeshBasicMaterial({ color: "#8a6547" })
    );
    room.add(sky, floor);
    environment = generator.fromScene(room, 0.02, 0.1, 100);
    [sky, floor].forEach((mesh) => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    });
    generator.dispose();
    scene.environment = environment.texture;
    scene.environmentIntensity = 1.0;
  }

  // Shadow edges crawl unless the light moves by whole shadow texels.
  const texel = shadows ? preset.shadowSpan / preset.shadowMapSize : 1;
  const across = new THREE.Vector3(SUN.z, 0, -SUN.x).normalize();
  const along = new THREE.Vector3().crossVectors(SUN, across);
  const target = new THREE.Vector3();

  return {
    group,
    sun,
    update(camera, focus) {
      dome.position.copy(camera.position);
      hills.position.set(camera.position.x * 0.8, 0, camera.position.z * 0.8);
      target.set(focus.x, 1, focus.z);
      if (shadows) {
        // The view is mostly ahead of the player, so most of the shadow map should be too.
        const { elements } = camera.matrixWorld;
        const length = Math.hypot(elements[8], elements[10]) || 1;
        const lead = preset.shadowSpan * 0.3;
        target.x -= (elements[8] / length) * lead;
        target.z -= (elements[10] / length) * lead;
        const u = Math.round(target.dot(across) / texel) * texel - target.dot(across);
        const v = Math.round(target.dot(along) / texel) * texel - target.dot(along);
        target.addScaledVector(across, u).addScaledVector(along, v);
      }
      sun.target.position.copy(target);
      sun.position.copy(target).addScaledVector(SUN, 95);
      if (shadows) {
        sun.updateMatrixWorld();
        sun.target.updateMatrixWorld();
        sun.shadow.updateMatrices(sun);
      }
      view.set(camera, shadows ? sun.shadow.getFrustum() : null);
    },
    dispose() {
      scene.fog = null;
      scene.environment = null;
      environment?.dispose();
      sun.dispose();
      [dome, ...(hills.children as THREE.Mesh[])].forEach((mesh) => {
        (mesh as THREE.Mesh).geometry.dispose();
        ((mesh as THREE.Mesh).material as THREE.Material).dispose();
      });
      group.removeFromParent();
    },
  };
};

export const VIEW_DISTANCE = FAR;
