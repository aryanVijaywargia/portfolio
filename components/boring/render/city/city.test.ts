import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import type { WorldData } from "lib/boring/map/world-types";
import { World } from "lib/boring/world/world";

import type { Atlas } from "./atlas";
import { Batch, type Cell } from "./batch";
import { CROSSING, Field } from "./field";
import { drawStreets } from "./flat";
import { drawLandmark } from "./landmarks";
import { type PlantKind, Plants } from "./plants";
import { drawKiosks, drawSigns, drawStreetFurniture, drawWilds, drawHills } from "./props";

const data = JSON.parse(readFileSync("public/game/maps/bhopal-v2.json", "utf8")) as WorldData;
const world = new World(data);
const field = new Field(world);
const cell: Cell = [0, 0, 1, 1];
const lookup = new Proxy({}, { get: () => cell });
const atlas = {
  blank: [0, 0],
  shops: [cell],
  billboards: [cell, cell, cell, cell],
  stripes: [cell, cell, cell, cell, cell, cell],
  goods: [cell, cell, cell],
  names: lookup,
  patterns: lookup,
} as unknown as Atlas;

test("the distance field agrees with the world about where the road is", () => {
  for (let i = 0; i < field.edge.length; i += 997) {
    const x = field.minX + (i % field.nx);
    const z = field.minZ + Math.floor(i / field.nx);
    assert.equal(field.edge[i] <= 0, world.onRoad(x, z), `at ${x}, ${z}`);
  }
});

test("street surfaces cover every crossing and junction", () => {
  const size = 96;
  const batches = new Map<string, Batch>();
  world.data.nodes.slice(0, 12).forEach(({ p }) => {
    const x = Math.floor((p[0] - field.minX) / size) * size + field.minX;
    const z = Math.floor((p[1] - field.minZ) / size) * size + field.minZ;
    const batch = new Batch();
    drawStreets(world, field, { x, z, size, batch });
    batches.set(`${x}:${z}`, batch);
    const { position } = batch.build().fill.attributes;
    let nearest = Infinity;
    for (let i = 0; i < position.count; i += 1) {
      nearest = Math.min(nearest, Math.hypot(position.getX(i) - p[0], position.getZ(i) - p[1]));
      assert.ok(Number.isFinite(position.getY(i)));
    }
    assert.ok(nearest < 17, `nothing drawn near ${p}`);
  });
});

test("every landmark has a stand-in that stays inside its collision circle", () => {
  world.data.landmarks.forEach((landmark) => {
    if (!landmark.radius) return;
    const batch = new Batch();
    const trees: number[] = [];
    drawLandmark(batch, landmark, atlas, (_kind: PlantKind, x: number, z: number) =>
      trees.push(Math.hypot(x, z))
    );
    const { position } = batch.build().fill.attributes;
    assert.ok(position.count > 300, landmark.id);
    let reach = Math.max(0, ...trees);
    for (let i = 0; i < position.count; i += 1) {
      reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
    }
    assert.ok(reach <= landmark.radius, `${landmark.id} reaches ${reach} of ${landmark.radius}`);
  });
});

test("props keep off carriageways, crossings and anchors", () => {
  const scratch = new Batch();
  const spots: { x: number; z: number; lamp: boolean; kiosk: boolean; kind?: string }[] = [];
  let kiosk = false;
  const at = (x: number, z: number) => {
    spots.push({ x, z, lamp: false, kiosk });
    return scratch;
  };
  const plants = new Plants(world);
  plants.add = (kind, x, z) => {
    spots.push({ x, z, lamp: kind === "lamp", kiosk, kind });
  };
  const scene = { world, field: new Field(world), plants, at, atlas, share: 1 };
  kiosk = true;
  drawKiosks(scene);
  kiosk = false;
  drawSigns(scene);
  drawStreetFurniture(scene);
  drawHills(scene);
  drawWilds(scene);
  assert.ok(spots.length > 5000);
  spots.forEach((spot) => {
    const where = `${spot.x.toFixed(1)}, ${spot.z.toFixed(1)} (${spot.kind ?? "prop"})`;
    assert.ok(
      !world.onRoad(spot.x, spot.z, spot.lamp ? 0.1 : 2.4),
      `on the road or sidewalk: ${where}`
    );
    if (spot.kiosk) return;
    assert.ok(!(field.flagsAt(spot.x, spot.z) & CROSSING), `on a crossing: ${where}`);
    world.data.anchors.forEach(({ id, p }) =>
      assert.ok(Math.hypot(p[0] - spot.x, p[1] - spot.z) >= 4, `${id} blocked at ${where}`)
    );
  });
});
