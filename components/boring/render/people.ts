import * as THREE from "three";

import { PEDESTRIAN_POOL_SIZE } from "lib/boring/sim/pedestrians";
import type { Pedestrian, Player } from "lib/boring/sim/types";

import { ContactShade } from "./people/contact-shade";
import { Crowd } from "./people/crowd";
import { Figure, type Walker } from "./people/figure";
import { Skeleton } from "./people/skeleton";
import { ARYAN, lookOf, WALKING_OUTFITS, type Look } from "./people/wardrobe";
import { type Detail, detailAt, view } from "./view";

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
/** The last metres before that, over which people dissolve. */
const DISSOLVE = 20;
/** Room a person takes up, arms and bag included. */
const TALL = 1.85;
const WIDE = 0.6;
const UP = new THREE.Vector3(0, 1, 0);

type Actor = {
  figure: Figure;
  look: Look;
  value: number;
  y: number;
  fresh: boolean;
  detail: Detail;
};

const createActor = (seed: number): Actor => ({
  figure: new Figure(seed),
  look: ARYAN,
  value: -1,
  y: WALK_Y,
  fresh: true,
  detail: "full",
});

export const createPeople = ({ shadows, groundHeight }: PeopleOptions): PeopleHandle => {
  const group = new THREE.Group();
  group.name = "people";
  const crowd = new Crowd("aryan", WALKING_OUTFITS, PEDESTRIAN_POOL_SIZE + 1, shadows);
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
    const { x, z } = person;
    const { y } = actor;
    const seen = view.shows(x, y, z, TALL, WIDE);
    const casts = view.casts(x, y, z, TALL, WIDE);
    if (!seen && !casts) return;
    if (actor !== hero) actor.detail = detailAt(view.distance(x, z), actor.detail);
    turn.setFromAxisAngle(UP, person.heading);
    root.compose(position.set(x, y, z), turn, size.setScalar(look.height));
    const sun = view.openSun(x, y + 1, z);
    crowd.add(look, skeleton, root, { detail: actor.detail, seen, casts, fade, sun });
    if (seen && fade > 0.5) shade.add(x, y, z, person.heading, 0.75, 0.75);
  };

  return {
    group,
    update(pedestrians, player, dt, reducedMotion, playerFade = 1) {
      crowd.begin();
      shade.begin();
      pedestrians.forEach((person, i) => {
        const actor = actors[i];
        const away = Math.hypot(person.x - player.x, person.z - player.z);
        if (!person.active || away > DRAW_DISTANCE) {
          actor.fresh = true;
          return;
        }
        if (actor.value !== person.look) {
          actor.value = person.look;
          actor.look = lookOf(person.look);
          actor.fresh = true;
        }
        const usual = person.state === "cross" ? ROAD_Y : WALK_Y;
        const ground = groundHeight?.(person.x, person.z) ?? usual;
        const fade = Math.min(1, (DRAW_DISTANCE - away) / DISSOLVE);
        draw(actor, person, ground, dt, reducedMotion, fade);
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
