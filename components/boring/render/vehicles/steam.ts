import * as THREE from "three";

const PUFFS = 7;
const LIFE = 2.6;

/** A thin wisp over a vehicle that has broken down. */
export class Steam {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly age: THREE.InstancedBufferAttribute;

  constructor(private readonly capacity: number) {
    const plane = new THREE.PlaneGeometry(1, 1);
    this.age = new THREE.InstancedBufferAttribute(new Float32Array(capacity * PUFFS), 1);
    plane.setAttribute("age", this.age);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute float age;
        varying vec2 vSpot;
        varying float vAge;
        void main() {
          vSpot = uv * 2.0 - 1.0;
          vAge = age;
          vec4 centre = modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.0);
          centre.xy += position.xy * (0.24 + 0.7 * age);
          gl_Position = projectionMatrix * centre;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSpot;
        varying float vAge;
        void main() {
          float puff = 1.0 - smoothstep(0.0, 1.0, length(vSpot));
          float fade = smoothstep(0.0, 0.12, vAge) * (1.0 - vAge) * 0.95;
          gl_FragColor = vec4(vec3(0.93, 0.9, 0.86), puff * puff * fade);
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.InstancedMesh(plane, material, capacity * PUFFS);
    this.mesh.frustumCulled = false;
    this.begin();
  }

  begin() {
    this.mesh.count = 0;
  }

  /** A column of puffs rising from a point in the world. */
  add(source: THREE.Vector3, time: number) {
    if (this.mesh.count >= this.capacity * PUFFS) return;
    for (let i = 0; i < PUFFS; i += 1) {
      const age = (time / LIFE + i / PUFFS) % 1;
      const curl = Math.sin(i * 2.4 + time * 0.7) * 0.16 * age;
      this.matrix.makeTranslation(source.x + curl, source.y + age * 1.3, source.z + age * 0.2);
      this.age.setX(this.mesh.count, age);
      this.mesh.setMatrixAt(this.mesh.count, this.matrix);
      this.mesh.count += 1;
    }
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.visible;
    this.age.needsUpdate = this.mesh.visible;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
