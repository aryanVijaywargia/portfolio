import { type Board, BOARDS } from "content/boring/boards";
import { JOB_TITLES } from "content/boring/jobs";
import type { FactId, MissionCtx, MissionId, MissionSystem, MissionView, PickupId, PropView, SaveData, Site, SiteId } from "lib/boring/contract";
import type { SimEvent, SimInput } from "lib/boring/sim/types";

import { findIt, STALLS } from "./find-it";
import { firstCup } from "./first-cup";
import { longRun } from "./long-run";
import { beside, gap, isDriving, isOnFoot, type Job, RING_RADIUS, type Script, Stage } from "./stage";

const JOBS: Record<MissionId, { create: (stage: Stage) => Job; site: SiteId; giver?: SiteId }> = {
  "first-cup": { create: firstCup, site: "start" },
  "find-it": { create: findIt, site: "gali", giver: "customer" },
  "long-run": { create: longRun, site: "garage", giver: "garage" },
};
const ORDER = Object.keys(JOBS) as MissionId[];
const PICKUPS: readonly PickupId[] = ["nit", "herdr", "omdena", "roadex", "isro"];
const PICKUP_REACH = 2;
const BOARD_REACH = 2.5;
const BOARD_SPACING = 2.6;
/** On foot, standing beside whoever gives out the job is as good as standing in its ring. */
const GIVER_REACH = 3;
const ROLLING = 3;
/** The next job only changes when another is this much closer, so the GPS line stays put. */
const NEXT_MARGIN = 25;
const BOARDS_NEAR = 25;

const boardProp = (fact: FactId) => `board-${fact}`;

/**
 * Where to go when a board at the overlook is pressed, or null for any other event. The shell
 * opens the link, because only it runs in a browser. Pressing a board always sends a `fact`
 * event. `role` is also learnt at the start of Job 1, before the boards are lit.
 */
export const boardLink = (event: SimEvent, view: MissionView): string | null => {
  if (event.type !== "fact" || !view.done.includes("first-cup")) return null;
  return BOARDS.find(({ fact }) => fact === event.id)?.href ?? null;
};

class Missions implements MissionSystem {
  readonly view: MissionView;
  private readonly stage: Stage;
  private job: Job | null = null;
  private leg = 0;
  private script: Script | null = null;
  /** Job 1 starts by itself on a new game, but not after the player has left it. */
  private startsItself = true;
  private next: MissionId | null = null;

  constructor(private readonly ctx: MissionCtx) {
    this.stage = new Stage(ctx);
    this.view = this.stage.view;
    this.dress();
    this.refresh();
  }

  step(dt: number, input: SimInput) {
    const { stage, view } = this;
    stage.begin(dt, input);
    if (!this.job && this.startsItself && stage.isSettled()) this.start("first-cup");
    if (this.job) {
      view.seconds += dt;
      if (input.recover) this.recover();
      else this.play();
    } else {
      this.roam(input);
    }
    if (stage.isSettled()) this.collect();
    this.readBoards();
    stage.end();
  }

  restore({ done, facts }: SaveData) {
    this.leave();
    const { view, stage } = this;
    stage.speech.clear();
    view.done = ORDER.filter((id) => done.includes(id));
    view.facts = [...facts];
    this.startsItself = !view.done.includes("first-cup");
    view.seconds = 0;
    this.dress();
    this.refresh();
  }

  snapshot(): SaveData {
    return { v: 1, done: [...this.view.done], facts: [...this.view.facts] };
  }

  quit() {
    if (!this.job) return;
    this.leave();
    this.view.seconds = 0;
    this.startsItself = false;
    this.stage.speech.clear();
    this.refresh();
  }

  // Playing a job

  private start(id: MissionId) {
    const { stage, view } = this;
    stage.strike(isScenery);
    stage.speech.clear();
    this.startsItself = false;
    view.active = id;
    view.seconds = 0;
    this.job = JOBS[id].create(stage);
    this.leg = 0;
    this.script = this.job.legs[0].play();
    this.script.next();
    this.ctx.sim.emit({ type: "mission", id, phase: "started" });
    this.refresh();
  }

  private play() {
    if (!this.script!.next().done) return;
    const { id, legs } = this.job!;
    this.leg += 1;
    if (this.leg < legs.length) {
      this.script = legs[this.leg].play();
      this.ctx.sim.emit({ type: "mission", id, phase: "checkpoint" });
      // The new leg speaks in the step that finished the last one, so nothing flickers.
      this.stage.dropPrompt();
      this.script.next();
      return;
    }
    this.view.done.push(id);
    this.leave();
    this.refresh();
    this.ctx.sim.emit({ type: "mission", id, phase: "done" });
  }

  private recover() {
    const leg = this.job!.legs[this.leg];
    this.ctx.hold(false);
    this.view.meter = null;
    this.stage.dropPrompt();
    leg.recover();
    this.script = leg.play();
    this.script.next();
  }

  private leave() {
    this.job = null;
    this.script = null;
    this.view.active = null;
    this.stage.strike(isScenery);
    STALLS.forEach((id) => Object.assign(this.stage.prop(id)!, { state: 0, label: undefined }));
  }

  // Between jobs

  private roam(input: SimInput) {
    const { stage, view } = this;
    this.chooseNext();
    this.showTheWay();
    if (!stage.isSettled()) return;
    const id = view.open.find((open) => this.isAtStart(open));
    if (id) {
      if (stage.offer("E", `Start: ${JOB_TITLES[id]}`)) this.start(id);
      return;
    }
    const { next } = this;
    if (!next) return;
    this.readBoards();
    if (input.skip) {
      this.ctx.place(beside(this.ctx.site(JOBS[next].site), 0), null);
      return;
    }
    stage.offer("T", `Skip the drive to ${JOB_TITLES[next]}`);
  }

  private isAtStart(id: MissionId) {
    const { player } = this.stage;
    const { p, roadP } = this.ctx.site(JOBS[id].site);
    if (isDriving(player))
      return Math.abs(player.speed) < ROLLING && gap(player, roadP) < RING_RADIUS;
    return gap(player, roadP) < RING_RADIUS || gap(player, p) < GIVER_REACH;
  }

  private chooseNext() {
    const { open } = this.view;
    const away = (id: MissionId) => gap(this.stage.player, this.ctx.site(JOBS[id].site).roadP);
    if (!this.next || !open.includes(this.next)) this.next = null;
    open.forEach((id) => {
      if (!this.next || away(id) < away(this.next) - NEXT_MARGIN) this.next = id;
    });
  }

  private showTheWay() {
    const { stage, next, view } = this;
    const { player } = stage;
    const overlook = this.ctx.site("overlook");
    if (next) {
      const { roadP } = this.ctx.site(JOBS[next].site);
      if (this.isAtStart(next)) stage.lead(`Press E to start ${JOB_TITLES[next]}`, null);
      else stage.leadByRoad(`the next job: ${JOB_TITLES[next]}`, roadP);
      if (view.done.length && gap(player, overlook.p) < BOARDS_NEAR) {
        stage.lead("Read the lit boards, or go to the next job", roadP);
      }
      return;
    }
    if (!view.open.length && !view.done.length) return;
    const left = PICKUPS.filter((id) => !view.facts.includes(id));
    if (!left.length) {
      stage.lead("Round complete. Aryan's links are at the overlook", overlook.roadP);
      return;
    }
    const away = (id: PickupId) => gap(player, this.ctx.site(`pickup-${id}`).p);
    const nearest = left.reduce((best, id) => (away(id) < away(best) ? id : best));
    const count = left.length === 1 ? "1 glowing folder" : `${left.length} glowing folders`;
    stage.lead(`Round complete. Find ${count}`, this.ctx.site(`pickup-${nearest}`).p);
  }

  private collect() {
    PICKUPS.forEach((id) => {
      if (this.view.facts.includes(id)) return;
      if (gap(this.stage.player, this.ctx.site(`pickup-${id}`).p) > PICKUP_REACH) return;
      this.stage.drop(`pickup-${id}`);
      this.stage.learn(id);
    });
  }

  private readBoards() {
    const { stage, view } = this;
    if (stage.asking || !isOnFoot(stage.player) || !view.done.includes("first-cup")) return;
    let reach = BOARD_REACH;
    let nearest: Board | null = null;
    BOARDS.forEach((board) => {
      const { x, z } = stage.prop(boardProp(board.fact))!;
      const away = Math.hypot(x - stage.player.x, z - stage.player.z);
      if (away > reach) return;
      reach = away;
      nearest = board;
    });
    const board = nearest as Board | null;
    if (board && stage.offer("E", board.prompt)) {
      this.ctx.sim.emit({ type: "fact", id: board.fact });
    }
  }

  // The world around the jobs

  /** Stalls, boards and folders stay out whether or not a job is on. */
  private dress() {
    const { stage, view } = this;
    const { site } = this.ctx;
    (["chai-stall", ...STALLS] as SiteId[]).forEach((id) => {
      stage.put({ id, kind: "stall", ...beside(site(id), 0), state: 0 });
    });
    PICKUPS.forEach((id) => {
      const key = `pickup-${id}` as const;
      if (view.facts.includes(id)) stage.drop(key);
      else stage.put({ id: key, kind: "folder", ...beside(site(key), 0), state: 1 });
    });
  }

  /** Brings open jobs, boards and start rings in line with what is done. */
  private refresh() {
    const { stage, view } = this;
    const { site } = this.ctx;
    const unlocked = view.done.includes("first-cup");
    view.open = ORDER.filter(
      (id) => !view.done.includes(id) && id !== view.active && (id === "first-cup" || unlocked)
    );
    BOARDS.forEach(({ fact, label }, index) => {
      const pose = beside(site("overlook"), (index - (BOARDS.length - 1) / 2) * BOARD_SPACING);
      const state = unlocked ? 1 : 0;
      stage.put({ id: boardProp(fact), kind: "board", ...pose, state, label });
      // Learnt without an event: a `fact` event for a contact means "open it".
      if (unlocked && !view.facts.includes(fact)) view.facts.push(fact);
    });
    if (view.active || this.startsItself) return;
    view.open.forEach((id) => {
      const { giver } = JOBS[id];
      stage.ring(site(JOBS[id].site), 1, JOB_TITLES[id]);
      if (giver) stage.person(giver, beside(site(giver), giver === "garage" ? 1.4 : 0));
    });
  }
}

/** Props that outlive a job. */
const isScenery = ({ kind }: PropView) => kind === "stall" || kind === "folder" || kind === "board";

export const createMissions = (ctx: MissionCtx): MissionSystem => new Missions(ctx);
