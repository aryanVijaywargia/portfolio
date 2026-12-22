import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gzipSync } from "node:zlib";

import type { BhopalMapData } from "lib/boring/map/types";
import type { WorldData } from "lib/boring/map/world-types";
import { closureEnds, World } from "lib/boring/world/world";

import { BHOPAL_MAP_CONFIG, LANDMARK_CONFIG } from "./bhopal.config";
import { cropWorld } from "./crop";
import { buildBhopalMap, projectCoordinate, sha256, validateBhopalMap, type OsmSnapshot } from "./pipeline";
import { buildWorld } from "./world";

const sourcePath = new URL("../../../data/boring/map/bhopal-central.osm.json", import.meta.url);
const cityPath = new URL("../../../public/game/maps/bhopal-v2.json", import.meta.url);
const lakefrontPath = new URL(
  "../../../public/game/maps/bhopal-lakefront-v3.json",
  import.meta.url
);

const connectedNodeIds = (map: BhopalMapData, startId: string) => {
  const adjacency = new Map(map.vehicleGraph.nodes.map((node) => [node.id, [] as string[]]));
  map.vehicleGraph.edges.forEach((edge) => {
    adjacency.get(edge.from)?.push(edge.to);
    adjacency.get(edge.to)?.push(edge.from);
  });
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length) {
    const current = queue.pop()!;
    (adjacency.get(current) ?? []).forEach((neighbor) => {
      if (visited.has(neighbor)) return;
      visited.add(neighbor);
      queue.push(neighbor);
    });
  }
  return visited;
};

test("projection is stable at the named local origin", () => {
  const origin = projectCoordinate(
    BHOPAL_MAP_CONFIG.origin.latitude,
    BHOPAL_MAP_CONFIG.origin.longitude
  );
  assert.equal(Math.abs(origin[0]), 0);
  assert.equal(Math.abs(origin[1]), 0);
  const east = projectCoordinate(
    BHOPAL_MAP_CONFIG.origin.latitude,
    BHOPAL_MAP_CONFIG.origin.longitude + 0.001
  );
  const north = projectCoordinate(
    BHOPAL_MAP_CONFIG.origin.latitude + 0.001,
    BHOPAL_MAP_CONFIG.origin.longitude
  );
  assert.ok(east[0] > 0);
  assert.ok(north[1] < 0);
});

test("the pinned snapshot builds deterministic, licensed, connected map output", async () => {
  const source = await readFile(sourcePath);
  const snapshot = JSON.parse(source.toString("utf8")) as OsmSnapshot;
  const generatedAt = "2026-01-01T00:00:00.000Z";
  const first = buildBhopalMap(snapshot, sha256(source), generatedAt);
  const second = buildBhopalMap(snapshot, sha256(source), generatedAt);
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  assert.deepEqual(validateBhopalMap(first), []);
  assert.equal(first.metadata.attribution, "© OpenStreetMap contributors");
  assert.equal(first.districts.length, 4);
  LANDMARK_CONFIG.forEach(({ id }) => {
    assert.ok(
      first.landmarks.some((landmark) => landmark.id === id),
      `missing ${id}`
    );
  });
  [...first.waters, ...first.greenAreas].forEach((polygon) => {
    assert.ok(polygon.points.length >= 4);
    assert.deepEqual(polygon.points[0], polygon.points[polygon.points.length - 1]);
  });

  const spawn = first.anchors.find((anchor) => anchor.id === "spawn-kamla-park")!;
  const spawnNodeId = `n-${spawn.position[0].toFixed(2)}:${spawn.position[1].toFixed(2)}`;
  const reachable = connectedNodeIds(first, spawnNodeId);
  first.anchors.forEach((anchor) => {
    const nodeId = `n-${anchor.position[0].toFixed(2)}:${anchor.position[1].toFixed(2)}`;
    assert.ok(reachable.has(nodeId), `${anchor.id} is disconnected`);
  });
  assert.ok(reachable.size / first.vehicleGraph.nodes.length > 0.9);
});

test("the committed maps are what the pinned snapshot builds", async () => {
  const source = await readFile(sourcePath);
  const snapshot = JSON.parse(source.toString("utf8")) as OsmSnapshot;
  const generatedAt = snapshot.osm3s?.timestamp_osm_base ?? "pinned-source";
  const city = buildWorld(buildBhopalMap(snapshot, sha256(source), generatedAt));
  const stale = "run pnpm game:map:build and commit the result";
  assert.ok((await readFile(cityPath, "utf8")) === `${JSON.stringify(city)}\n`, stale);
  const lakefront = await readFile(lakefrontPath, "utf8");
  assert.ok(lakefront === `${JSON.stringify(cropWorld(city))}\n`, stale);
  assert.ok(gzipSync(lakefront).byteLength < 12 * 1024);
});

const loadLakefront = async () =>
  new World(JSON.parse(await readFile(lakefrontPath, "utf8")) as WorldData);

test("the lakefront is one network of 28 roads, whole lakes and three landmarks", async () => {
  const { data, ...world } = await loadLakefront();
  assert.deepEqual([data.roads.length, data.nodes.length, data.closures.length], [28, 22, 14]);
  assert.deepEqual(data.waters.map(({ name }) => name).sort(), ["Lower Lake", "Upper Lake"]);
  assert.equal(data.landmarks.length, 3);
  assert.equal(data.rails.length, 0);
  const reached = new Set([data.nodes[0].id]);
  for (let grew = true; grew; ) {
    const before = reached.size;
    world.roads.forEach(({ from, to }) => {
      if (reached.has(from) || reached.has(to)) reached.add(from).add(to);
    });
    grew = reached.size > before;
  }
  assert.equal(reached.size, 22);
});

test("every site is walkable, off the carriageway, and its ring is on a road", async () => {
  const world = await loadLakefront();
  assert.equal(world.data.sites.length, 25);
  world.data.sites.forEach(({ id, p, roadP, heading }) => {
    // Stalls are solid, so there it is the spot next to the counter that has to be free.
    const aside = id.includes("stall") ? 1.4 : 0;
    const x = p[0] + Math.cos(heading) * aside;
    const z = p[1] - Math.sin(heading) * aside;
    assert.ok(world.isClear(x, z, 0.4), `${id} is blocked`);
    assert.ok(world.isClear(roadP[0], roadP[1], 0.9), `${id} has a blocked ring`);
    assert.ok(world.onRoad(roadP[0], roadP[1], -1), `${id} has its ring off the road`);
    // The relief auto is itself parked at the kerb.
    if (id !== "relief-auto") assert.ok(!world.onRoad(p[0], p[1], 1), `${id} is on the road`);
    const facing = Math.atan2(roadP[0] - p[0], roadP[1] - p[1]);
    if (id !== "start" && id !== "relief-auto") {
      assert.ok(Math.cos(facing - heading) > 0.99, `${id} looks away from its ring`);
    }
  });
});

test("the streets where jobs begin are built up", async () => {
  const world = await loadLakefront();
  const near = (id: "start" | "garage" | "chai-stall") => {
    const { p } = world.site(id);
    return world.buildings.filter(({ x, z }) => Math.hypot(x - p[0], z - p[1]) < 40).length;
  };
  assert.ok(near("start") >= 12, `${near("start")}`);
  assert.ok(near("garage") >= 12, `${near("garage")}`);
  assert.ok(near("chai-stall") >= 10, `${near("chai-stall")}`);
});

test("barricades stop everyone and leave the open roads open", async () => {
  const world = await loadLakefront();
  world.data.closures.forEach((closure) => {
    const { p, heading } = closure;
    assert.ok(world.resolveCircle(p[0], p[1] + 0.01, 0.35).hit);
    const back = [p[0] - Math.sin(heading) * 0.9, p[1] - Math.cos(heading) * 0.9];
    assert.ok(world.isClear(back[0], back[1], 0.8), `no room in front of ${p}`);
    closureEnds(closure).forEach(([x, z]) => assert.ok(!world.onRoad(x, z), `${p} blocks a road`));
  });
});
