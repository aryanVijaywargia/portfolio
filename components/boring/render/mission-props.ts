import type { PropView } from "lib/boring/contract";
import * as THREE from "three";

import { PALETTE, SolidBuilder, solidMaterial } from "./materials";
import { castPart, view } from "./view";

type Holder = { x: number; z: number; heading: number; vehicle: object | null };

export type MissionPropsHandle = {
  group: THREE.Group;
  /** Call each frame with everything a job wants shown. `player` is where the player is drawn. */
  update(props: readonly PropView[], player: Holder, time: number, reducedMotion: boolean): void;
  dispose(): void;
};

const RING_RADIUS = 1.7;
/** Metres past which a folder is too small to notice. */
const FOLDER_REACH = 120;
/** Carried things sit this far in front of whoever holds them. */
const HAND = { ahead: 0.36, side: 0.17, up: 1.08 };

const CLOTHS = ["#8e3a2d", "#2f5f59", "#a9782e", "#38537a", "#7a4059", "#4f6a3a"];
const COVERS = ["#7c2f28", "#2f4f6b", "#4d6b45", "#a97a34", "#5b3b58", "#c4b596"];

type Stall = { geometry: THREE.BufferGeometry; /** Vertices without the wares. */ bare: number };

/**
 * Counter, posts and a cloth roof with a scalloped edge: 2.3 m wide, 1.1 m deep. Every stall
 * starts with it.
 */
const booth = (b: SolidBuilder, cloth: string) => {
  b.setSurface(0.85);
  b.box([2.2, 0.82, 0.72], "#6d4c33", { at: [0, 0.41, 0.1] });
  for (let k = 0; k < 7; k += 1) {
    b.box([0.02, 0.8, 0.012], "#3b2819", { at: [(k - 3) * 0.31, 0.41, 0.465] });
  }
  b.box([2.34, 0.05, 0.86], "#97704a", { at: [0, 0.845, 0.1] });
  [-1.08, 1.08].forEach((x) =>
    [-0.46, 0.46].forEach((z) => b.cylinder(0.025, 0.03, 2.35, 7, "#5d442f", { at: [x, 1.175, z] }))
  );
  b.setSurface(0.95);
  const parts = 8;
  for (let k = 0; k < parts; k += 1) {
    const x = ((k + 0.5) / parts - 0.5) * 2.5;
    const tint = k % 2 ? "#c9bda2" : cloth;
    b.box([2.5 / parts, 0.03, 1.35], tint, { at: [x, 2.34, 0.05], rotate: [0.17, 0, 0] });
    b.cylinder(2.5 / parts / 2, 2.5 / parts / 2, 0.025, 12, tint, {
      at: [x, 2.19, 0.72],
      rotate: [Math.PI / 2, 0, 0],
    });
  }
};

const bulb = (b: SolidBuilder) => {
  b.setSurface(0.4);
  b.cylinder(0.006, 0.006, 0.35, 5, "#1c1917", { at: [0, 2.12, 0.2] });
  b.sphere(0.05, "#fff0cf", { at: [0, 1.92, 0.2] });
};

const chaiStall = (): Stall => {
  const b = new SolidBuilder();
  booth(b, "#8e3a2d");
  const bare = b.vertices;
  // Gas ring, two kettles, a tower of glasses and the biscuit jars.
  b.setSurface(0.3, 0.85);
  b.box([0.72, 0.1, 0.42], "#4a4b4c", { at: [-0.55, 0.92, 0.05] });
  [-0.74, -0.36].forEach((x, k) => {
    b.sphere(0.13, "#b3afa6", { at: [x, 1.08, 0.05], scale: [1, 0.85, 1] });
    b.cylinder(0.055, 0.075, 0.05, 12, "#98948b", { at: [x, 1.2, 0.05] });
    b.cylinder(0.012, 0.022, 0.17, 7, "#b3afa6", {
      at: [x + 0.15, 1.12, 0.05],
      rotate: [0, 0, -0.8],
    });
    b.box([0.02, 0.02, 0.16], "#241f1b", { at: [x, 1.27 + k * 0.01, 0.05] });
  });
  b.setSurface(0.12);
  for (let k = 0; k < 9; k += 1) {
    b.cylinder(0.033, 0.026, 0.09, 9, k % 3 ? "#c08a4e" : "#d9d2c2", {
      at: [0.02 + (k % 3) * 0.085, 0.915, -0.05 + Math.floor(k / 3) * 0.09],
    });
  }
  ["#b5813e", "#8d5a2e", "#c9a566"].forEach((tint, k) => {
    b.cylinder(0.09, 0.09, 0.24, 14, tint, { at: [0.5 + k * 0.22, 0.99, 0.08] });
    b.cylinder(0.092, 0.092, 0.035, 14, "#7a2f25", { at: [0.5 + k * 0.22, 1.13, 0.08] });
  });
  b.setSurface(0.8);
  b.box([1.9, 0.42, 0.03], "#7a2a21", { at: [0, 1.98, 0.6] });
  [-1.45, 1.45].forEach((x) => {
    b.cylinder(0.16, 0.13, 0.04, 12, "#2f5f59", { at: [x, 0.42, 0.55] });
    [0, 2.1, 4.2].forEach((a) =>
      b.cylinder(0.014, 0.016, 0.42, 6, "#2f5f59", {
        at: [x + Math.sin(a) * 0.1, 0.21, 0.55 + Math.cos(a) * 0.1],
      })
    );
  });
  bulb(b);
  return { geometry: b.build(), bare };
};

const bookStall = (index: number): Stall => {
  const b = new SolidBuilder();
  booth(b, CLOTHS[index % CLOTHS.length]);
  const bare = b.vertices;
  b.setSurface(0.75);
  let seed = index * 7 + 3;
  const next = () => {
    seed = (seed * 73 + 41) % 997;
    return seed / 997;
  };
  // Stacks lying flat on the counter, and a row standing at the back.
  for (let stack = 0; stack < 6; stack += 1) {
    const count = 3 + Math.floor(next() * 5);
    for (let k = 0; k < count; k += 1) {
      const thick = 0.025 + next() * 0.02;
      b.box([0.17 + next() * 0.05, thick, 0.24], COVERS[Math.floor(next() * COVERS.length)], {
        at: [(stack - 2.5) * 0.36 + next() * 0.02, 0.885 + k * 0.042, 0.28],
        rotate: [0, (next() - 0.5) * 0.35, 0],
      });
    }
  }
  b.box([2.05, 0.04, 0.24], "#7b5a3c", { at: [0, 1.32, -0.3] });
  for (let row = 0; row < 2; row += 1) {
    for (let k = 0; k < 34; k += 1) {
      const high = 0.22 + next() * 0.1;
      b.box([0.05, high, 0.17], COVERS[Math.floor(next() * COVERS.length)], {
        at: [(k - 16.5) * 0.06, (row ? 1.34 : 0.87) + high / 2, -0.28],
      });
    }
  }
  bulb(b);
  return { geometry: b.build(), bare };
};

const cup = () =>
  new SolidBuilder()
    .setSurface(0.35)
    .cylinder(0.042, 0.032, 0.09, 14, "#a9643c", { at: [0, 0, 0] })
    .cylinder(0.037, 0.037, 0.004, 14, "#7a4a28", { at: [0, 0.044, 0] })
    .build();

const book = () =>
  new SolidBuilder()
    .setSurface(0.6)
    .box([0.2, 0.045, 0.27], "#2f5f59", { at: [0, 0, 0] })
    .box([0.185, 0.036, 0.275], "#dcd2ba", { at: [0.012, 0, 0] })
    .box([0.12, 0.002, 0.05], "#d8b45c", { at: [0, 0.0235, 0.05] })
    .build();

const folder = () =>
  new SolidBuilder()
    .setSurface(0.55)
    .box([0.42, 0.3, 0.02], "#c98f2f", { at: [0, 0, -0.02] })
    .box([0.16, 0.05, 0.02], "#c98f2f", { at: [-0.12, 0.17, -0.02] })
    .box([0.38, 0.27, 0.012], "#e9e0cb", { at: [0.01, 0.02, 0] })
    .box([0.42, 0.26, 0.016], "#dca543", { at: [0, -0.02, 0.02], rotate: [0.09, 0, 0] })
    .build();

const boardFrame = () =>
  new SolidBuilder()
    .setSurface(0.45, 0.6)
    .box([0.09, 2.5, 0.09], "#3b4145", { at: [-0.72, 1.25, 0] })
    .box([0.09, 2.5, 0.09], "#3b4145", { at: [0.72, 1.25, 0] })
    .setSurface(0.6)
    .box([1.72, 1.04, 0.08], "#2a2522", { at: [0, 1.86, 0] })
    .box([1.86, 0.07, 0.2], "#6d4c33", { at: [0, 2.42, 0.03] })
    .setSurface(0.9)
    .box([0.36, 0.14, 0.36], "#8b8478", { at: [-0.72, 0.05, 0] })
    .box([0.36, 0.14, 0.36], "#8b8478", { at: [0.72, 0.05, 0] })
    .build();

/** Wall of light that fades upwards, open at both ends. */
const glowWall = () => new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0);

const glowMaterial = (strength: number) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      tint: { value: new THREE.Color(PALETTE.mustard) },
      strength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying float vUp;
      void main() {
        vUp = uv.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 tint;
      uniform float strength;
      varying float vUp;
      void main() {
        float fade = pow(1.0 - vUp, 2.2) + 1.6 * smoothstep(0.05, 0.0, vUp);
        gl_FragColor = vec4(tint * strength * fade, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });

const FONT = '"Helvetica Neue", Arial, sans-serif';

const paintBoard = (g: CanvasRenderingContext2D, label: string, lit: boolean) => {
  const { width: w, height: h } = g.canvas;
  const ground = g.createLinearGradient(0, 0, 0, h);
  ground.addColorStop(0, lit ? "#20525c" : "#2b3134");
  ground.addColorStop(1, lit ? "#12323a" : "#1d2123");
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = lit ? "#e0a83a" : "#4d5356";
  g.lineWidth = 8;
  g.strokeRect(14, 14, w - 28, h - 28);
  g.fillStyle = lit ? "#f6ecd6" : "#6f7679";
  g.textAlign = "center";
  g.textBaseline = "middle";
  const [title, note] = label.split(" · ");
  g.font = `700 ${note ? 92 : 104}px ${FONT}`;
  g.fillText(title, w / 2, h * (note ? 0.4 : 0.5), w - 70);
  if (!note) return;
  g.font = `600 44px ${FONT}`;
  g.fillStyle = lit ? "#e0a83a" : "#5e6568";
  g.fillText(note, w / 2, h * 0.72, w - 70);
};

const paintTag = (g: CanvasRenderingContext2D, label: string, lit: boolean) => {
  const { width: w, height: h } = g.canvas;
  g.clearRect(0, 0, w, h);
  g.font = `600 46px ${FONT}`;
  const wide = Math.min(w - 8, g.measureText(label).width + 56);
  const x = (w - wide) / 2;
  g.beginPath();
  g.roundRect(x, 14, wide, h - 28, 18);
  g.fillStyle = lit ? "rgba(224,168,58,0.96)" : "rgba(23,24,29,0.82)";
  g.fill();
  g.fillStyle = lit ? "#1b1610" : "#f1e9d8";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, w / 2, h / 2 + 2, wide - 40);
};

type Painter = (g: CanvasRenderingContext2D, label: string, lit: boolean) => void;

/** A picture of some words that repaints only when they change. */
class Lettering {
  readonly texture: THREE.CanvasTexture;
  private shown = "";
  private readonly g: CanvasRenderingContext2D;

  constructor(width: number, height: number, private readonly paint: Painter) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    this.g = canvas.getContext("2d")!;
    this.texture = new THREE.CanvasTexture(canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 4;
  }

  set(label: string, lit: boolean) {
    const key = `${lit}:${label}`;
    if (key === this.shown) return;
    this.shown = key;
    this.paint(this.g, label, lit);
    this.texture.needsUpdate = true;
  }
}

/** One prop on show. `update` runs each frame until the job takes the prop away. */
type Actor = {
  root: THREE.Object3D;
  update(prop: PropView, time: number, player: Holder): void;
  dispose(): void;
};

/** Everything a job puts in the world: rings, stalls, boards, folders and carried things. */
export const createMissionProps = (options: {
  shadows: boolean;
  groundHeight: (x: number, z: number) => number;
}): MissionPropsHandle => {
  const { shadows, groundHeight } = options;
  const group = new THREE.Group();
  group.name = "mission-props";
  const plain = solidMaterial();
  const lit = solidMaterial({ emissive: "#e0a83a", emissiveIntensity: 0.22 });
  const wall = glowWall();
  const glow = glowMaterial(0.6);
  const dim = glowMaterial(0.3);
  const halo = glowMaterial(0.55);
  /** Metres past which a stall is drawn without its wares. */
  const waresReach = shadows ? 55 : 30;
  const small = { cup: cup(), book: book(), folder: folder(), board: boardFrame() };
  const actors = new Map<string, Actor>();

  const solid = (geometry: THREE.BufferGeometry) => {
    const mesh = new THREE.Mesh(geometry, plain);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    return mesh;
  };
  const place = (root: THREE.Object3D, { x, z, heading }: PropView) => {
    root.position.set(x, groundHeight(x, z), z);
    root.rotation.y = heading;
  };
  /** Words that hang over a prop and always face the camera. */
  const tag = (root: THREE.Object3D, height: number) => {
    const words = new Lettering(768, 96, paintTag);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: words.texture, depthWrite: false, toneMapped: false })
    );
    sprite.scale.set(3.2, 0.4, 1);
    sprite.position.y = height;
    root.add(sprite);
    return {
      set(label: string | undefined, bright: boolean) {
        sprite.visible = Boolean(label);
        if (label) words.set(label, bright);
      },
      dispose() {
        words.texture.dispose();
        sprite.material.dispose();
      },
    };
  };

  const create: Record<PropView["kind"], (prop: PropView) => Actor | null> = {
    ring: () => {
      const root = new THREE.Group();
      const light = new THREE.Mesh(wall, glow);
      root.add(light);
      const words = tag(root, 2.5);
      return {
        root,
        update(prop, time) {
          place(root, prop);
          light.material = prop.state ? glow : dim;
          const breath = 1 + Math.sin(time * 2.4) * 0.035;
          light.scale.set(RING_RADIUS * breath, prop.state ? 1.3 : 0.6, RING_RADIUS * breath);
          words.set(prop.label, true);
        },
        dispose: words.dispose,
      };
    },
    sweep: () => {
      const root = new THREE.Mesh(wall, glow);
      return {
        root,
        update(prop) {
          place(root, prop);
          const radius = Math.max(0.01, prop.state);
          root.scale.set(radius, 1.1, radius);
        },
        dispose: () => undefined,
      };
    },
    stall: ({ id }) => {
      const number = Number(id.replace(/\D/g, ""));
      const { geometry, bare } = number ? bookStall(number) : chaiStall();
      const root = new THREE.Group();
      const mesh = solid(geometry);
      if (shadows) castPart(mesh, 0, bare);
      root.add(mesh);
      const words = tag(root, 2.85);
      return {
        root,
        update(prop) {
          place(root, prop);
          mesh.material = prop.state ? lit : plain;
          geometry.setDrawRange(0, view.distance(prop.x, prop.z) < waresReach ? Infinity : bare);
          words.set(prop.label, prop.state > 0);
        },
        dispose() {
          geometry.dispose();
          words.dispose();
        },
      };
    },
    board: () => {
      const root = new THREE.Group();
      const words = new Lettering(640, 384, paintBoard);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(1.6, 0.96).translate(0, 1.86, 0.046),
        new THREE.MeshStandardMaterial({
          map: words.texture,
          emissiveMap: words.texture,
          emissive: "#ffffff",
          roughness: 0.5,
        })
      );
      root.add(solid(small.board), face);
      return {
        root,
        update(prop) {
          place(root, prop);
          words.set(prop.label ?? "", prop.state > 0);
          face.material.emissiveIntensity = prop.state ? 0.75 : 0.08;
        },
        dispose() {
          words.texture.dispose();
          face.geometry.dispose();
          face.material.dispose();
        },
      };
    },
    folder: () => {
      const root = new THREE.Group();
      const mesh = new THREE.Mesh(small.folder, lit);
      const light = new THREE.Mesh(wall, halo);
      light.scale.set(0.42, 1.3, 0.42);
      root.add(mesh, light);
      return {
        root,
        update(prop, time) {
          place(root, prop);
          root.visible = view.distance(prop.x, prop.z) < FOLDER_REACH;
          mesh.position.y = 1.05 + Math.sin(time * 2) * 0.06;
          mesh.rotation.y = time * 1.3;
        },
        dispose: () => undefined,
      };
    },
    cup: () => carried(small.cup),
    book: () => carried(small.book),
    // Jobs ask the simulation for people, so the crowd draws them.
    person: () => null,
  };

  const carried = (geometry: THREE.BufferGeometry): Actor => {
    const root = solid(geometry);
    return {
      root,
      update(prop, _time, player) {
        // In the player's hands it moves with the drawn player, not with the last whole step.
        const held = Math.hypot(prop.x - player.x, prop.z - player.z) < 0.7;
        root.visible = !held || player.vehicle === null;
        const { x, z, heading } = held ? player : prop;
        const sin = Math.sin(heading);
        const cos = Math.cos(heading);
        root.position.set(
          x + sin * HAND.ahead - cos * HAND.side,
          groundHeight(x, z) + HAND.up,
          z + cos * HAND.ahead + sin * HAND.side
        );
        root.rotation.y = heading;
      },
      dispose: () => undefined,
    };
  };

  const drop = (id: string, actor: Actor) => {
    group.remove(actor.root);
    actor.dispose();
    actors.delete(id);
  };

  return {
    group,
    update(props, player, time, reducedMotion) {
      actors.forEach((actor, id) => {
        if (!props.some((prop) => prop.id === id)) drop(id, actor);
      });
      props.forEach((prop) => {
        let actor = actors.get(prop.id);
        if (!actor) {
          actor = create[prop.kind](prop) ?? undefined;
          if (!actor) return;
          actors.set(prop.id, actor);
          group.add(actor.root);
        }
        actor.update(prop, reducedMotion ? 0 : time, player);
      });
    },
    dispose() {
      actors.forEach((actor, id) => drop(id, actor));
      [wall, ...Object.values(small)].forEach((geometry) => geometry.dispose());
      [plain, lit, glow, dim, halo].forEach((material) => material.dispose());
      group.removeFromParent();
    },
  };
};
