import assert from "node:assert/strict";
import test from "node:test";

import { phaseReducer, type GamePhase } from "./phase";

const run = (...steps: GamePhase[]) => steps.reduce(phaseReducer, "boot" as GamePhase);

test("a visitor can load, play, pause and resume", () => {
  assert.equal(run("title", "free-roam", "pause", "free-roam"), "free-roam");
});

test("the game cannot be paused or played before it has loaded", () => {
  assert.equal(run("pause"), "boot");
  assert.equal(run("free-roam"), "boot");
});

test("a failed load can be retried, and missing WebGL is final", () => {
  assert.equal(run("loading-error", "boot", "title"), "title");
  assert.equal(run("webgl-unavailable", "title"), "webgl-unavailable");
});
