import assert from "node:assert/strict";
import test from "node:test";

import type { SaveData } from "lib/boring/contract";
import { emptySave, parseSave } from "lib/boring/state/save";

test("a save survives the round trip", () => {
  const save: SaveData = { v: 1, done: ["first-cup"], facts: ["role", "ttft", "email"] };
  assert.deepEqual(parseSave(JSON.stringify(save)), save);
});

test("nothing stored, nonsense and other versions start a new game", () => {
  [null, "", "{", "[]", '{"v":2,"done":[],"facts":[]}', '{"v":1,"done":"first-cup"}'].forEach(
    (stored) => assert.deepEqual(parseSave(stored), emptySave(), String(stored))
  );
});

test("ids the game no longer knows, and repeats, are dropped", () => {
  const stored = '{"v":1,"done":["old-job","find-it","find-it"],"facts":["toString","nit"]}';
  assert.deepEqual(parseSave(stored), { v: 1, done: ["find-it"], facts: ["nit"] });
});
