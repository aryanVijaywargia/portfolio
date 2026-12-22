import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/** Cool shadows, warm lights and a faint vignette, in linear light before tone mapping. */
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;
      float light = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(light), color, 1.02);
      color *= mix(vec3(1.0, 0.99, 1.03), vec3(1.04, 1.0, 0.95), smoothstep(0.02, 0.5, light));
      vec2 off = vUv - 0.5;
      color *= 1.0 - 0.28 * smoothstep(0.18, 0.62, dot(off, off) * 1.5);
      gl_FragColor = vec4(color, 1.0);
    }`,
};

export type Post = {
  render(): void;
  setSize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
};

export const createPost = (
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): Post => {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(gl, target);
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.35, 0.65, 1.0);
  const passes = [new RenderPass(scene, camera), bloom, new ShaderPass(GRADE), new OutputPass()];
  passes.forEach((pass) => composer.addPass(pass));
  return {
    render: () => composer.render(),
    setSize(width, height, pixelRatio) {
      composer.setPixelRatio(pixelRatio);
      composer.setSize(width, height);
      // The glow is soft anyway: half the size, a quarter of the work.
      bloom.setSize((width * pixelRatio) / 2, (height * pixelRatio) / 2);
    },
    dispose() {
      passes.forEach((pass) => pass.dispose());
      composer.dispose();
      target.dispose();
    },
  };
};
