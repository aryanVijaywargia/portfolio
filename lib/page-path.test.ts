import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAsPath, pagePathFromAsPath } from "./page-path";

test("normalizeAsPath maps /index to /", () => {
  assert.equal(normalizeAsPath("/index"), "/");
  assert.equal(normalizeAsPath("/index#about"), "/#about");
  assert.equal(normalizeAsPath("/index?x=1#about"), "/?x=1#about");
});

test("normalizeAsPath leaves other paths alone", () => {
  assert.equal(normalizeAsPath("/"), "/");
  assert.equal(normalizeAsPath("/signal#about"), "/signal#about");
  assert.equal(normalizeAsPath("/indexes"), "/indexes");
  assert.equal(normalizeAsPath("/posts/index"), "/posts/index");
});

test("pagePathFromAsPath drops the query and hash", () => {
  assert.equal(pagePathFromAsPath("/index?x=1#about"), "/");
  assert.equal(pagePathFromAsPath("/#about"), "/");
  assert.equal(pagePathFromAsPath("/signal?theme=graphite"), "/signal");
  assert.equal(pagePathFromAsPath(""), "/");
});
