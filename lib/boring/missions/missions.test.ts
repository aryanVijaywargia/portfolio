import assert from "node:assert/strict";
import test from "node:test";

import type { MissionId, SaveData, SiteId } from "lib/boring/contract";
import type { SimInput } from "lib/boring/sim/types";

import { boardLink } from "./index";
import { readingSeconds } from "./speech";
import { IDLE, STEP, Visitor } from "./test-kit";

const WITH_BOARDS: SaveData = { v: 1, done: ["first-cup"], facts: ["role", "ttft"] };
const JOBS: MissionId[] = ["first-cup", "find-it", "long-run"];

const near = (v: Visitor, id: SiteId, metres: number) => {
  const { p, roadP } = v.sim.ctx.world.site(id);
  const { x, z } = v.player;
  const gap = Math.min(Math.hypot(p[0] - x, p[1] - z), Math.hypot(roadP[0] - x, roadP[1] - z));
  assert.ok(gap < metres, `${gap.toFixed(1)} m from ${id}`);
};

const checkpoints = (v: Visitor) =>
  v.events.filter((e) => e.type === "mission" && e.phase === "checkpoint").length;

/** Seconds until something happens while the player does the same thing all along. */
const secondsUntil = (v: Visitor, done: () => boolean, input: Partial<SimInput> = {}) => {
  let steps = 0;
  for (; !done(); steps += 1) {
    assert.ok(steps < 600, "it never happened");
    v.step(input);
  }
  return steps * STEP;
};

const assertTook = (seconds: number, expected: number) =>
  assert.ok(Math.abs(seconds - expected) <= STEP * 1.01, `took ${seconds}, not ${expected}`);

/** On the first step of a job, by the shortest way there. */
const begin = (id: MissionId, traffic = false) => {
  const v = new Visitor(traffic);
  if (id !== "first-cup") {
    v.missions.restore(WITH_BOARDS);
    const { roadP } = v.sim.ctx.world.site(id === "find-it" ? "gali" : "garage");
    v.step();
    v.moveTo(roadP[0], roadP[1]);
    v.until(
      () => v.view.prompt?.key === "E",
      1,
      () => ({})
    );
    v.step({ interact: true });
  } else {
    v.step();
  }
  assert.equal(v.view.active, id);
  return v;
};

const loseEveryVehicle = (v: Visitor) => {
  v.sim.ctx.vehicles.forEach((vehicle) => (vehicle.active = false));
};

test("a visitor who only follows the screen finishes the whole round, in traffic", () => {
  ["one", "two", "three"].forEach((seed) => {
    const v = new Visitor(true, seed);
    v.finish("first-cup", 90);
    assert.ok(v.view.seconds > 20 && v.view.seconds < 90, `took ${v.view.seconds}`);
    assert.ok(v.sim.ctx.vehicles.filter(({ active }) => active).length > 5);
    v.until(() => v.view.done.length === 3, 400);
    v.until(() => v.view.objective.includes("Aryan's links"), 200);
    assert.equal(v.view.facts.length, 14);
    assert.deepEqual(v.view.open, []);
    v.heard.forEach(({ text, from, to }) => {
      const shown = to - from + STEP;
      // Starting another job may cut a line short: the visitor has asked to move on.
      const cut = /Aryan built an engine|Five cups/.test(text);
      assert.ok(cut || shown > readingSeconds(text) - 2 * STEP, `"${text}" for ${shown} s`);
    });
  });
});

test("a driver who is wedged is told about R", () => {
  const v = begin("first-cup");
  v.until(() => checkpoints(v) >= 3);
  const { x, z, heading } = v.player.vehicle!;
  const hemIn = () => {
    Object.assign(v.player.vehicle!, { x, z, heading, speed: 0 });
    v.step({ moveY: 1 });
    v.player.speed = 0;
  };
  for (let i = 0; i < 6 * 60; i += 1) hemIn();
  assert.match(v.view.objective, /Press R/);
  v.step({ recover: true });
  assert.doesNotMatch(v.view.objective, /Press R/);
  v.finish("first-cup");
});

test("the first cup takes 5.0 s the old way and 0.5 s Aryan's way", () => {
  const v = begin("first-cup");
  v.until(() => v.view.meter?.label === "First cup");
  assertTook(
    secondsUntil(v, () => v.view.prompt !== null, { interact: true }),
    5
  );
  assert.equal(v.view.meter!.value, 5);
  assert.ok(!v.view.props.some(({ id }) => id === "in-hand"));
  v.step({ interact: true });
  assertTook(
    secondsUntil(v, () => v.view.facts.includes("ttft")),
    0.5
  );
  assert.ok(v.view.props.some(({ id, kind }) => id === "in-hand" && kind === "cup"));
  assert.equal(v.player.mode, "driving");
});

test("nobody can drive off while they wait at the stall or for the approval", () => {
  const v = begin("first-cup");
  v.until(() => v.view.meter?.label === "First cup");
  const { x, z } = v.player;
  v.until(
    () => v.view.prompt !== null,
    6,
    () => ({ moveY: 1, handbrake: false })
  );
  assert.ok(Math.hypot(v.player.x - x, v.player.z - z) < 0.5);
  v.finish("first-cup");

  const run = begin("long-run");
  run.until(() => run.view.meter?.label === "Waiting for approval");
  assertTook(
    secondsUntil(run, () => Boolean(run.player.vehicle!.stalled), { moveY: 1 }),
    3
  );
  near(run, "stop-2", 7);
  run.finish("long-run");
});

test("the logbook replays in exactly 0.5 s and never loses a stamp", () => {
  const v = begin("long-run");
  assert.deepEqual(v.view.stamps, [0, 0, 0, 0]);
  v.until(() => v.view.objective.includes("dead"));
  assert.deepEqual(v.view.stamps, [1, 1, 0, 0]);
  const first = v.player.vehicle;
  v.until(() => v.view.meter?.label === "Replaying the logbook");
  assert.notEqual(v.player.vehicle, first);
  assert.deepEqual(v.view.stamps, [0, 0, 0, 0]);
  const seen: number[] = [];
  const replayed = () => {
    if (v.view.facts.includes("survive")) return true;
    seen.push(v.view.stamps!.filter(Boolean).length);
    return false;
  };
  assertTook(secondsUntil(v, replayed), 0.5);
  assert.deepEqual(Array.from(new Set(seen)), [0, 1]);
  assert.deepEqual(v.view.stamps, [1, 1, 0, 0]);
  v.finish("long-run");
  assert.ok(!first!.stalled, "the broken auto is mended after the job");
});

test("exact words find nothing, meaning finds the book, and the repeat takes 0.1 s", () => {
  const v = begin("find-it");
  const labels = () => v.view.props.filter(({ kind }) => kind === "stall").map((p) => p.label);
  const count = (key: "scan" | "meaning", done: () => boolean) => {
    v.step({ [key]: true });
    return secondsUntil(v, done);
  };
  v.step({ meaning: true });
  assert.equal(v.view.prompt?.key, "Q", "F does nothing before the exact search");
  const exact = count("scan", () => v.view.prompt?.key === "F");
  assertTook(exact, 2);
  assert.equal(labels().filter((text) => text === "0 matches").length, 6);
  const meaning = count("meaning", () => v.view.facts.includes("semantic"));
  assertTook(meaning, 2);
  assert.deepEqual(labels().filter(Boolean), ["Two-Wheeler Care 78%", "Cycle Repair Handbook 92%"]);

  const { p } = v.sim.ctx.world.site("stall-3");
  v.moveTo(p[0], p[1]);
  v.wait(0.1);
  v.step({ interact: true });
  v.until(
    () => v.view.line?.text === "Not this one.",
    8,
    () => ({})
  );
  v.until(() => v.view.objective.startsWith("Same question"));
  const cached = count("meaning", () => v.view.done.includes("find-it"));
  assertTook(cached, 0.1);
});

JOBS.forEach((id) => {
  test(`${id}: R at every checkpoint keeps what was done and the job can still be finished`, () => {
    const v = begin(id);
    let seen = -1;
    let recoveries = 0;
    v.until(
      () => {
        if (!v.view.active) return true;
        if (checkpoints(v) === seen) return false;
        seen = checkpoints(v);
        const stamps = v.view.stamps?.join("");
        // Also from somewhere silly, a little into the leg.
        v.wait(0.4, { moveY: 1, moveX: 1 });
        if (checkpoints(v) !== seen || !v.view.active) return false;
        const seated = v.player.vehicle !== null;
        v.step({ recover: true });
        recoveries += 1;
        assert.equal(v.view.active, id);
        assert.equal(checkpoints(v), seen, "R never moves the job on by itself");
        if (stamps) assert.equal(v.view.stamps?.join(""), stamps);
        if (seated && v.player.vehicle) assert.equal(v.player.mode, "driving");
        return false;
      },
      400
    );
    assert.ok(v.view.done.includes(id));
    assert.ok(recoveries >= 3, `only ${recoveries}`);
  });
});

test("R after losing the auto brings another one", () => {
  const v = begin("first-cup");
  v.until(() => checkpoints(v) >= 3);
  v.until(
    () => v.player.mode === "on-foot",
    20,
    () => ({
      interact: v.player.mode === "driving" && v.sim.ctx.time % 1 < STEP,
    })
  );
  loseEveryVehicle(v);
  v.step();
  assert.match(v.view.objective, /press R for your auto/);
  v.step({ recover: true });
  assert.equal(v.player.mode, "driving");
  near(v, "handoff-1", 10);
  v.finish("first-cup");
});

test("Job 1 can be walked from start to finish", () => {
  const v = begin("first-cup");
  loseEveryVehicle(v);
  v.until(
    () => v.view.done.includes("first-cup"),
    300,
    () => (v.view.prompt?.key === "E" ? { interact: true } : v.run())
  );
  near(v, "overlook", 8);
});

test("Job 3 can be finished on foot up to the spare auto, and in any other vehicle", () => {
  const v = begin("long-run");
  v.until(() => checkpoints(v) >= 1);
  const { world } = v.sim.ctx;
  const { roadP } = world.site("stop-1");
  v.moveTo(roadP[0], roadP[1]);
  v.wait(1.2);
  const next = world.site("stop-2").roadP;
  v.moveTo(next[0], next[1]);
  v.wait(4);
  assert.match(v.view.objective, /spare auto/);
  // The spare is gone and something else is standing there.
  loseEveryVehicle(v);
  const { p, heading } = world.site("relief-auto");
  const scooter = v.sim.traffic.park("scooter", p[0], p[1], heading);
  assert.ok(scooter);
  v.until(() => v.view.facts.includes("survive"));
  assert.equal(v.player.vehicle, scooter);
  v.finish("long-run");
});

test("the spare auto comes back if it is lost", () => {
  const v = begin("long-run");
  v.until(() => v.view.objective.includes("spare auto"));
  loseEveryVehicle(v);
  v.finish("long-run");
});

test("a job can start with no vehicle near, or from the driving seat", () => {
  const far = new Visitor(false);
  loseEveryVehicle(far);
  far.finish("first-cup");

  ["find-it", "long-run"].forEach((id) => {
    const v = new Visitor(false);
    v.missions.restore(WITH_BOARDS);
    const site = v.sim.ctx.world.site(id === "find-it" ? "gali" : "garage");
    const auto = v.sim.ctx.vehicles.find(({ active }) => active)!;
    v.sim.player.place({ x: site.roadP[0], z: site.roadP[1], heading: 0 }, auto);
    v.until(
      () => v.view.prompt?.key === "E",
      5,
      () => ({})
    );
    v.step({ interact: true });
    assert.equal(v.view.active, id);
    assert.equal(v.player.mode, "driving");
    v.finish(id);
  });
});

test("leaving a job frees the player and offers it again; Job 1 does not restart itself", () => {
  const v = begin("first-cup");
  v.until(() => v.view.meter?.label === "First cup");
  v.missions.quit();
  v.wait(1);
  assert.equal(v.view.active, null);
  assert.deepEqual(v.view.open, ["first-cup"]);
  assert.equal(v.view.meter, null);
  const { x, z } = v.player;
  v.wait(1.5, { moveY: 1 });
  assert.ok(Math.hypot(v.player.x - x, v.player.z - z) > 1, "still held");
  v.finish("first-cup");

  const run = begin("long-run");
  run.until(() => run.view.objective.includes("spare auto"));
  run.missions.quit();
  run.step();
  assert.ok(run.sim.ctx.vehicles.every(({ stalled }) => !stalled));
  assert.equal(run.view.stamps, null);
  run.finish("long-run");
});

test("nothing starts, and nothing is collected, behind the title screen", () => {
  const v = new Visitor(false);
  v.sim.player.setLocked(true);
  v.wait(3);
  assert.equal(v.view.active, null);
  v.sim.player.setLocked(false);
  v.step();
  assert.equal(v.view.active, "first-cup");
});

test("Dispatch and the role fact wait for the opening shot to land", () => {
  const v = begin("first-cup");
  v.wait(1.9);
  assert.equal(v.heard.length, 0);
  v.wait(0.2);
  assert.equal(v.heard[0]?.text, "You're covering Aryan's round today. Take the auto ahead.");
  assert.ok(v.view.facts.includes("role"));
});

test("the boards light after Job 1 and every press reports a link to open", () => {
  const v = new Visitor(false);
  const boards = () => v.view.props.filter(({ kind }) => kind === "board");
  assert.deepEqual(
    boards().map(({ state }) => state),
    [0, 0, 0, 0]
  );
  v.missions.restore(WITH_BOARDS);
  assert.deepEqual(
    boards().map(({ state }) => state),
    [1, 1, 1, 1]
  );
  assert.ok(["email", "github", "linkedin"].every((id) => v.view.facts.includes(id as never)));
  const links = boards().map(({ x, z, heading }) => {
    v.moveTo(x + Math.sin(heading) * 1.2, z + Math.cos(heading) * 1.2);
    v.wait(0.1);
    v.events.length = 0;
    v.step({ interact: true });
    v.wait(0.5);
    return v.events.map((event) => boardLink(event, v.view)).filter(Boolean);
  });
  assert.deepEqual(
    links.map((opened) => opened.length),
    [1, 1, 1, 1]
  );
  assert.equal(links[0][0], "/resume");
  assert.match(links[1][0]!, /^mailto:/);
});

test("finishing Job 1 opens no links, and learning the role is not a press", () => {
  const v = new Visitor(false);
  const links: (string | null)[] = [];
  v.sim.subscribe((event) => links.push(boardLink(event, v.view)));
  v.finish("first-cup");
  v.wait(1);
  assert.ok(links.every((link) => link === null));
});

test("T goes to the next job, but never during one", () => {
  const v = begin("first-cup");
  const { x, z } = v.player;
  v.step({ skip: true });
  assert.ok(Math.hypot(v.player.x - x, v.player.z - z) < 1);
  v.finish("first-cup");
  v.step();
  assert.equal(v.view.prompt?.key, "T");
  v.step({ skip: true });
  assert.equal(v.player.mode, "on-foot");
  near(v, "garage", 3);
  v.step();
  assert.equal(v.view.prompt?.key, "E");
});

test("a save brings back jobs, facts and folders", () => {
  const v = begin("first-cup");
  v.until(() => v.view.facts.includes("nit"));
  v.finish("first-cup");
  const save = v.missions.snapshot();
  const again = new Visitor(false);
  again.missions.restore(save);
  again.wait(1);
  assert.deepEqual(again.missions.snapshot(), save);
  assert.deepEqual(again.view.open, ["find-it", "long-run"]);
  assert.equal(again.view.active, null);
  const folders = again.view.props.filter(({ kind }) => kind === "folder").map(({ id }) => id);
  assert.equal(folders.length, 4);
  assert.ok(!folders.includes("pickup-nit"));
  again.missions.restore({ v: 1, done: [], facts: [] });
  again.step();
  assert.equal(again.view.active, "first-cup");
});

test("the view and its props stay the same objects", () => {
  const v = new Visitor(false);
  const { view } = v;
  const { props } = view;
  v.finish("first-cup");
  assert.equal(v.missions.view, view);
  assert.equal(view.props, props);
  assert.equal(new Set(props.map(({ id }) => id)).size, props.length);
});

test("a step is cheap", () => {
  const v = begin("find-it");
  const start = performance.now();
  for (let i = 0; i < 20000; i += 1) v.missions.step(STEP, IDLE);
  const each = (performance.now() - start) / 20000;
  assert.ok(each < 0.05, `${each} ms a step`);
});
