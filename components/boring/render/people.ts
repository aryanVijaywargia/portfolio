import * as THREE from "three";

import { PEDESTRIAN_POOL_SIZE } from "lib/boring/sim/pedestrians";
import type { Pedestrian, Player } from "lib/boring/sim/types";

import { ContactShade } from "./people/contact-shade";
import { Crowd } from "./people/crowd";
import { Figure, type Walker } from "./people/figure";
import { Skeleton } from "./people/skeleton";
import { ARYAN, lookOf, WALKING_OUTFITS, type Look } from "./people/wardrobe";

export type PeopleHandle = {
  group: THREE.Group;
  update(
    pedestrians: readonly Pedestrian[],
    player: Player,
    dt: number,
    reducedMotion: boolean,
    /** 1 draws the player, 0 hides them when the camera is pressed against them. */
    playerFade?: number
  ): void;
  dispose(): void;
};

export type PeopleOptions = {
  shadows: boolean;
  /** Ground height under a point. Without it people stand on the sidewalk unless crossing. */
  groundHeight?: (x: number, z: number) => number;
};

const ROAD_Y = 0.05;
const WALK_Y = 0.18;
const DRAW_DISTANCE = 120;
const UP = new THREE.Vector3(0, 1, 0);

type Actor = { figure: Figure; look: Look; value: number; y: number; fresh: boolean };

const createActor = (seed: number): Actor => ({
  figure: new Figure(seed),
  look: ARYAN,
  value: -1,
  y: WALK_Y,
  fresh: true,
});

export const createPeople = ({ shadows, groundHeight }: PeopleOptions): PeopleHandle => {
  const group = new THREE.Group();
  group.name = "people";
  const crowd = new Crowd(["aryan", ...WALKING_OUTFITS], PEDESTRIAN_POOL_SIZE + 1, shadows);
  const shade = new ContactShade(PEDESTRIAN_POOL_SIZE + 1, shadows ? 0.42 : 0.6, 0.05);
  group.add(crowd.group, shade.mesh);

  const actors = Array.from({ length: PEDESTRIAN_POOL_SIZE }, (_, i) => createActor(i + 1));
  const hero = createActor(0);
  const skeleton = new Skeleton();
  const root = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();

  const draw = (
    actor: Actor,
    person: Walker & { x: number; z: number },
    ground: number,
    dt: number,
    calm: boolean,
    fade = 1
  ) => {
    const { look, figure } = actor;
    if (actor.fresh) {
      figure.reset();
      actor.y = ground;
      actor.fresh = false;
    }
    // Kerbs are climbed over a few frames.
    actor.y += (ground - actor.y) * (1 - Math.exp(-dt * 16));
    figure.walk(skeleton, person, dt, calm, look.height, look.step);
    turn.setFromAxisAngle(UP, person.heading);
    root.compose(position.set(person.x, actor.y, person.z), turn, size.setScalar(look.height));
    crowd.add(look, skeleton, root, fade);
    if (fade > 0.5) shade.add(person.x, actor.y, person.z, person.heading, 0.75, 0.75);
  };

  return {
    group,
    update(pedestrians, player, dt, reducedMotion, playerFade = 1) {
      crowd.begin();
      shade.begin();
      pedestrians.forEach((person, i) => {
        const actor = actors[i];
        const far = Math.hypot(person.x - player.x, person.z - player.z) > DRAW_DISTANCE;
        if (!person.active || far) {
          actor.fresh = true;
          return;
        }
        if (actor.value !== person.look) {
          actor.value = person.look;
          actor.look = lookOf(person.look);
          actor.fresh = true;
        }
        const usual = person.state === "cross" ? ROAD_Y : WALK_Y;
        draw(actor, person, groundHeight?.(person.x, person.z) ?? usual, dt, reducedMotion);
      });

      const boarding = player.mode === "entering-vehicle" || player.mode === "exiting-vehicle";
      if ((!player.vehicle || boarding) && playerFade > 0) {
        const ground = groundHeight?.(player.x, player.z) ?? WALK_Y;
        draw(hero, player, ground, dt, reducedMotion, playerFade);
      } else if (player.vehicle) hero.fresh = true;

      crowd.end();
      shade.end();
    },
    dispose() {
      crowd.dispose();
      shade.dispose();
      group.clear();
    },
  };
};
