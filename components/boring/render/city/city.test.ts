import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { WorldData } from "lib/boring/map/world-types";
import { World } from "lib/boring/world/world";

import type { Atlas } from "./atlas";
import { Batch, type Cell } from "./batch";
import { drawBuilding } from "./buildings";
import { CROSSING, Field } from "./field";
import { drawGround } from "./flat";
import { drawLandmark } from "./landmarks";
import { type PlantKind, Plants } from "./plants";
import { drawPowerLines, drawSigns, drawStreetFurniture, drawWilds, type Scene } from "./props";
import { Shade } from "./shade";

const world = new World(
  JSON.parse(readFileSync("public/game/maps/bhopal-lakefront-v3.json", "utf8")) as WorldData
);
const field = new Field(world);
const cell: Cell = [0, 0, 1, 1];
const lookup = new Proxy({}, { get: () => cell });
const cells = Array.from({ length: 6 }, () => cell);
const atlas = {
  blank: [0, 0],
  shops: cells,
  billboards: cells,
  stripes: cells,
  goods: cells,
  posters: cells,
  names: lookup,
  patterns: lookup,
} as unknown as Atlas;

const { bounds, closures } = world.data;
const nearClosure = (x: number, z: number) =>
  x < bounds.minX ||
  x > bounds.maxX ||
  z < bounds.minZ ||
  z > bounds.maxZ ||
  closures.some(({ pts }) => pts.some(([px, pz]) => Math.hypot(px - x, pz - z) < 40));

test("the distance field agrees with the world about where the road is", () => {
  for (let i = 0; i < field.edge.length; i += 997) {
    const x = field.minX + (i % field.nx);
    const z = field.minZ + Math.floor(i / field.nx);
    // The road drawn past a barricade is only for show.
    const past = field.edge[i] <= 0.01 && nearClosure(x, z);
    if (!past) assert.equal(field.edge[i] <= 0.01, world.onRoad(x, z, 0.02), `at ${x}, ${z}`);
  }
});

test("the ground is drawn under every junction", () => {
  const size = 96;
  world.data.nodes.slice(0, 12).forEach(({ p }) => {
    const x = Math.floor((p[0] - field.minX) / size) * size + field.minX;
    const z = Math.floor((p[1] - field.minZ) / size) * size + field.minZ;
    const batch = new Batch();
    drawGround(world, field, { x, z, size, batch });
    const { position } = batch.build().geometry.attributes;
    let nearest = Infinity;
    for (let i = 0; i < position.count; i += 1) {
      nearest = Math.min(nearest, Math.hypot(position.getX(i) - p[0], position.getZ(i) - p[1]));
      assert.ok(Number.isFinite(position.getY(i)));
    }
    assert.ok(nearest < 17, `nothing drawn near ${p}`);
  });
});

test("a batch keeps every triangle, sorted by what it is for", () => {
  const batch = new Batch([0, 0]);
  const wall = (z: number) => batch.quad([0, 0, z], [1, 0, z], [1, 1, z], [0, 1, z], "#ffffff");
  batch.as("detail", () => wall(4));
  batch.as("skin", () => wall(3));
  wall(2);
  batch.as("ledge", () => wall(1));
  const { geometry, runs } = batch.build();
  const { position } = geometry.attributes;
  const order = Array.from(geometry.index!.array, (i) => position.getZ(i));
  const six = (z: number) => Array.from({ length: 6 }, () => z);
  assert.deepEqual(order, [...six(1), ...six(2), ...six(3), ...six(4)]);
  assert.deepEqual(runs, { shadow: [0, 12], far: [6, 12] });
});

test("buildings only leave their footprint above head height or underfoot", () => {
  world.buildings.slice(0, 60).forEach((building) => {
    const solid = new Batch([0, 0]);
    const trims = new Batch([0, 0]);
    drawBuilding(solid, trims, { ...building, x: 0, z: 0, heading: 0 }, atlas, "full");
    [solid, trims].forEach((batch) => {
      const { position } = batch.build().geometry.attributes;
      for (let i = 0; i < position.count; i += 1) {
        const y = position.getY(i);
        const over = Math.max(
          Math.abs(position.getX(i)) - building.width / 2,
          Math.abs(position.getZ(i)) - building.depth / 2
        );
        assert.ok(over < 0.71 || y > 1.8, `${building.id} sticks out ${over} at ${y}`);
      }
    });
  });
});

test("every landmark stays inside its collision circle", () => {
  world.data.landmarks.forEach((landmark) => {
    if (!landmark.radius) return;
    const batch = new Batch();
    const trees: number[] = [];
    drawLandmark(batch, landmark, atlas, (_kind: PlantKind, x: number, z: number) =>
      trees.push(Math.hypot(x, z))
    );
    const { position } = batch.build().geometry.attributes;
    let reach = Math.max(0, ...trees);
    for (let i = 0; i < position.count; i += 1) {
      reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
    }
    assert.ok(reach <= landmark.radius, `${landmark.id} reaches ${reach} of ${landmark.radius}`);
  });
});

test("props keep off carriageways, crossings and job sites", () => {
  const scratch = new Batch();
  const spots: { x: number; z: number; kind: string }[] = [];
  const at = (x: number, z: number) => {
    spots.push({ x, z, kind: "prop" });
    return scratch;
  };
  const plants = new Plants(field);
  plants.add = (kind, x, z) => spots.push({ x, z, kind });
  const scene: Scene = {
    world,
    field,
    plants,
    shade: new Shade(),
    at,
    trimAt: at,
    atlas,
    share: 1,
  };
  // Wires may cross the road, so only the poles they hang from are looked at.
  const count = () => spots.length;
  scratch.cable = () => undefined;
  drawPowerLines({
    ...scene,
    at: (x, z) => {
      scratch.within = () => spots.push({ x, z, kind: "pole" });
      return scratch;
    },
    trimAt: () => scratch,
  });
  assert.ok(count() > 40, "poles");
  delete (scratch as Partial<Batch>).within;
  drawSigns(scene);
  drawStreetFurniture(scene);
  drawWilds(scene);
  assert.ok(count() > 3000, `${count()} props`);
  spots.forEach(({ x, z, kind }) => {
    const where = `${x.toFixed(1)}, ${z.toFixed(1)} (${kind})`;
    assert.ok(!world.onRoad(x, z, 0.1), `on the road: ${where}`);
    assert.ok(!(field.flagsAt(x, z) & CROSSING), `on a crossing: ${where}`);
    world.data.sites.forEach(({ id, p }) =>
      assert.ok(Math.hypot(p[0] - x, p[1] - z) >= 1.5, `${id} blocked at ${where}`)
    );
  });
});
