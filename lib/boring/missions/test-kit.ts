import { readFileSync } from "node:fs";

import type { MissionSystem } from "lib/boring/contract";
import type { WorldData } from "lib/boring/map/world-types";
import { GameSim } from "lib/boring/sim/game-sim";
import type { SimEvent, SimInput } from "lib/boring/sim/types";
import { angleDelta, Polyline } from "lib/boring/world/geometry";
import { World } from "lib/boring/world/world";

import { createMissions } from "./index";

/** Shared set-up for the job tests. Never imported by the game. */
export const STEP = 1 / 60;

export const IDLE: SimInput = {
  moveX: 0,
  moveY: 0,
  run: false,
  handbrake: false,
  interact: false,
  namaste: false,
  recover: false,
  cameraYaw: 0,
};

const world = new World(
  JSON.parse(readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8")) as WorldData
);

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

/**
 * A visitor who knows nothing but the screen: they follow the GPS line and the objective, and
 * press whatever key is offered. If they can finish a job, the job explains itself.
 */
export class Visitor {
  readonly sim: GameSim;
  readonly missions: MissionSystem;
  readonly events: SimEvent[] = [];
  /** Every line and objective, in the order it came up. */
  readonly heard: { text: string; from: number; to: number }[] = [];
  readonly objectives: string[] = [];
  time = 0;
  private stuck = 0;
  private reversing = 0;
  private aside = 0;
  private side = 1;
  private goal: [number, number] | null = null;
  private route: Polyline | null = null;
  private along = 0;

  constructor(traffic = true, seed = "visitor") {
    this.sim = new GameSim(world, {
      seed,
      density: traffic ? { vehicles: 14, pedestrians: 40 } : { vehicles: 0, pedestrians: 0 },
      missions: createMissions,
    });
    this.missions = this.sim.missions!;
    this.sim.subscribe((event) => this.events.push(event));
  }

  get view() {
    return this.missions.view;
  }

  get player() {
    return this.sim.ctx.player;
  }

  step(input: Partial<SimInput> = {}) {
    this.sim.step(STEP, { ...IDLE, ...input });
    this.time += STEP;
    const { line, objective } = this.view;
    const last = this.heard[this.heard.length - 1];
    if (line && last?.text === line.text && last.to > this.time - 1.5 * STEP) last.to = this.time;
    else if (line) this.heard.push({ text: line.text, from: this.time, to: this.time });
    if (this.objectives[this.objectives.length - 1] !== objective) this.objectives.push(objective);
  }

  wait(seconds: number, input: Partial<SimInput> = {}) {
    for (let i = 0; i < Math.round(seconds / STEP); i += 1) this.step(input);
  }

  /** Plays by the screen until `done`, or fails with what was on it. */
  until(done: () => boolean, seconds = 240, play = () => this.guess()) {
    const end = this.time + seconds;
    while (!done()) {
      if (this.time > end) {
        const { objective, marker, prompt } = this.view;
        const { x, z, mode, speed } = this.player;
        throw new Error(
          `stuck after ${seconds} s: ${JSON.stringify({
            objective,
            marker,
            prompt,
            x,
            z,
            mode,
            speed,
          })}`
        );
      }
      this.step(play());
    }
  }

  finish(id: string, seconds = 240) {
    this.until(() => this.view.done.includes(id as never), seconds);
  }

  /** Puts the player somewhere on foot, as if they had walked there. */
  moveTo(x: number, z: number) {
    this.sim.player.place({ x, z, heading: 0 }, null);
  }

  guess(): Partial<SimInput> {
    const { view, player } = this;
    const key = view.prompt?.key;
    const { marker } = view;
    const there = !marker || Math.hypot(marker[0] - player.x, marker[1] - player.z) < 4;
    if (key === "E" && there) return { interact: true };
    if (key === "Q") return { scan: true };
    if (key === "F") return { meaning: true };
    if (key === "T") return { skip: true };
    const offer = this.sim.prompt();
    const says = (word: string) => view.objective.includes(word);
    if (/get in/i.test(view.objective) && offer?.text.startsWith("Get in"))
      return { interact: true };
    if (says("Get out") && offer?.text === "Get out") return { interact: true };
    if (says("Press R")) return { recover: true };
    if (!marker) return {};
    if (player.mode === "driving") return this.drive(!says("runner"));
    return this.run();
  }

  run(): Partial<SimInput> {
    const { player } = this;
    const { marker } = this.view;
    if (!marker || player.mode !== "on-foot") return {};
    this.stuck = player.speed < 1 ? this.stuck + STEP : 0;
    if (this.stuck > 0.5) {
      this.stuck = 0;
      this.aside = 1;
      this.side = -this.side;
    }
    this.aside -= STEP;
    const close = Math.hypot(marker[0] - player.x, marker[1] - player.z) < 25;
    const [x, z] = close ? marker : this.ahead(marker, 4, 0);
    // Someone or something is in the way: walk round it.
    const round = this.aside > 0 ? this.side * 1.9 : 0;
    return { moveY: 1, run: true, cameraYaw: Math.atan2(x - player.x, z - player.z) + round };
  }

  drive(stopping: boolean): Partial<SimInput> {
    const { player } = this;
    const marker = this.view.marker!;
    this.stuck = Math.abs(player.speed) < 0.3 ? this.stuck + STEP : 0;
    if (this.stuck > 4) {
      this.stuck = 0;
      this.reversing = 1.5;
    }
    const left = Math.hypot(marker[0] - player.x, marker[1] - player.z);
    const reach = 4 + player.speed * 0.4;
    const [x, z] = this.ahead(marker, reach, left > 14 ? 1.5 : 0.5);
    const turn = angleDelta(player.heading, Math.atan2(x - player.x, z - player.z));
    if (this.reversing > 0) {
      this.reversing -= STEP;
      return { moveY: -1, moveX: Math.sign(turn) };
    }
    const [farX, farZ] = this.ahead(marker, reach + 9, 0);
    const bend = angleDelta(player.heading, Math.atan2(farX - player.x, farZ - player.z));
    const sharp = Math.max(Math.abs(turn), Math.abs(bend));
    let pace = Math.max(sharp > 1 ? 2.5 : 4, 13 - 14 * sharp);
    if (stopping) pace = left < 3 ? 0 : Math.min(pace, 0.7 + (left - 3) * 0.7);
    return { moveY: clamp((pace - player.speed) * 0.8), moveX: clamp(-turn * 2.2) };
  }

  /** A point on the GPS line, `reach` metres on and `left` metres to its left. */
  private ahead(marker: [number, number], reach: number, left: number): [number, number] {
    const { player, route } = this;
    if (route && this.goal === marker) {
      // Hairpins pass close to themselves, so only look a little way on from the last position.
      let nearest = Infinity;
      const from = this.along;
      for (let s = from; s < Math.min(from + 6, route.length); s += 0.25) {
        const at = route.at(s);
        const away = Math.hypot(at.x - player.x, at.z - player.z);
        if (away < nearest) {
          nearest = away;
          this.along = s;
        }
      }
      if (nearest > 9) this.goal = null;
    }
    if (this.goal !== marker) {
      this.goal = marker;
      this.route = new Polyline(world.findRoute([player.x, player.z], marker));
      this.along = 0;
    }
    const { x, z, heading } = this.route!.at(Math.min(this.route!.length, this.along + reach));
    return [x + Math.cos(heading) * left, z - Math.sin(heading) * left];
  }
}
