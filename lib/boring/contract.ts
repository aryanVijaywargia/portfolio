import type { Point2 } from "lib/boring/map/types";
import type { PedestrianApi, SimContext, SimInput, TrafficApi, Vehicle } from "lib/boring/sim/types";

/** Types shared by the world, the picture, the jobs and the shell. See docs/boring/plan.md. */
export type Vec3 = [number, number, number];
export type Pose = { x: number; z: number; heading: number };

export type FactId =
  | "role"
  | "ttft"
  | "semantic"
  | "cache"
  | "survive"
  | "continua"
  | "nit"
  | "herdr"
  | "omdena"
  | "roadex"
  | "isro"
  | "email"
  | "github"
  | "linkedin";

export type PickupId = "nit" | "herdr" | "omdena" | "roadex" | "isro";

export type SiteId =
  | "start"
  | "chai-stall"
  | "overlook"
  | "garage"
  | "gali"
  | "customer"
  | "relief-auto"
  | `handoff-${1 | 2 | 3 | 4}`
  | `stop-${1 | 2 | 3}`
  | `stall-${1 | 2 | 3 | 4 | 5 | 6}`
  | `pickup-${PickupId}`;

/**
 * A fictional kerbside stop. `roadP` is where its ring sits. `heading` faces the road, except at
 * `start` and `relief-auto`, where it runs along the road for someone setting off.
 */
export type Site = { id: SiteId; p: Point2; roadP: Point2; heading: number };

export type MissionId = "first-cup" | "find-it" | "long-run";

export type Fact = {
  id: FactId;
  /** At most 12 plain words. */
  plain: string;
  /** Exact words from `source`. */
  quote: string;
  origin?: string;
  kind: "work" | "project" | "education" | "contact";
  source: string;
};

/** Something a job puts in the world for the renderer to draw. */
export type PropView = {
  id: string;
  kind: "ring" | "stall" | "person" | "cup" | "book" | "folder" | "board" | "sweep";
  x: number;
  z: number;
  heading: number;
  /** 0 is idle or unlit, 1 is lit or active. For a sweep it is the radius in metres. */
  state: number;
  /** Painted on boards and floated over stalls. */
  label?: string;
};

export type MissionView = {
  active: MissionId | null;
  objective: string;
  /** Where the GPS line leads. */
  marker: Point2 | null;
  /** Time in the active job, or the final time once it is done. */
  seconds: number;
  /** Seconds, unless it `counts` things. */
  meter: { label: string; value: number; of: number; counts?: boolean } | null;
  /** Logbook of the long run. */
  stamps: (0 | 1)[] | null;
  line: { who: string; text: string } | null;
  /**
   * While `key` is E the press goes to the job alone, so nobody gets in or out of a vehicle.
   * Leave it null for that: the game shows its own prompt beside a vehicle.
   */
  prompt: { key: "E" | "Q" | "F" | "T"; text: string } | null;
  props: readonly PropView[];
  open: MissionId[];
  done: MissionId[];
  facts: FactId[];
};

export type MissionCtx = {
  sim: SimContext;
  site(id: SiteId): Site;
  park: TrafficApi["park"];
  people: Pick<PedestrianApi, "spawnScripted" | "walkTo" | "despawn">;
  /** Moves the player, seated when a vehicle is given. */
  place(pose: Pose, vehicle: Vehicle | null): void;
  /** Keeps the player where they are until released. Looking around still works. */
  hold(on: boolean): void;
};

export type SaveData = { v: 1; done: MissionId[]; facts: FactId[] };

export interface MissionSystem {
  readonly view: MissionView;
  /** Runs once per simulation step, after the player and before traffic. */
  step(dt: number, input: SimInput): void;
  restore(save: SaveData): void;
  snapshot(): SaveData;
  /** Leaves the active job. Finished jobs and facts stay. */
  quit(): void;
}

export type CameraPose = {
  position: Vec3;
  lookAt: Vec3;
  fov: number;
  /** 1 draws the player, 0 hides them when the camera is pressed against them. */
  playerFade: number;
};

/** A scripted move, for the title and job intros. */
export type CameraShot = { from: Vec3; to: Vec3; lookAt: Vec3; seconds: number };
