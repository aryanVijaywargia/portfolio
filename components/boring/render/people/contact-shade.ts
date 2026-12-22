import * as THREE from "three";

/** Soft dark patches where things meet the ground. The only shadow on low quality. */
export class ContactShade {
  readonly mesh: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();
  private readonly turn = new THREE.Quaternion();
  private readonly at = new THREE.Vector3();
  private readonly size = new THREE.Vector3();

  constructor(
    private readonly capacity: number,
    /** Darkness in the middle, 0 to 1. */
    strength: number,
    /** 0 fades from the centre, towards 1 keeps a solid middle. */
    core: number
  ) {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        varying vec2 vSpot;
        varying float vNear;
        void main() {
          vSpot = uv * 2.0 - 1.0;
          vec4 seen = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          // Gone before the haze would make a dark patch stand out.
          vNear = 1.0 - smoothstep(25.0, 80.0, -seen.z);
          gl_Position = projectionMatrix * seen;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vSpot;
        varying float vNear;
        void main() {
          float edge = length(max(abs(vSpot) - ${core.toFixed(2)}, 0.0)) / ${(1 - core).toFixed(2)};
          float dark = 1.0 - smoothstep(0.0, 1.0, edge);
          gl_FragColor = vec4(0.03, 0.025, 0.035, dark * vNear * ${strength.toFixed(2)});
        }`,
    });
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(plane, material, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.begin();
  }

  begin() {
    this.mesh.count = 0;
  }

  add(x: number, y: number, z: number, heading: number, width: number, length: number) {
    if (this.mesh.count >= this.capacity) return;
    this.turn.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, heading);
    this.matrix.compose(this.at.set(x, y + 0.015, z), this.turn, this.size.set(width, 1, length));
    this.mesh.setMatrixAt(this.mesh.count, this.matrix);
    this.mesh.count += 1;
  }

  end() {
    this.mesh.visible = this.mesh.count > 0;
    this.mesh.instanceMatrix.needsUpdate = this.mesh.visible;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.dispose();
  }
}
