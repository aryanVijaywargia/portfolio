import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { gzipSync } from "node:zlib";

import { Navigation } from "components/boring/game/navigation";
import type { BhopalMapData } from "lib/boring/map/types";
import type { WorldData } from "lib/boring/map/world-types";
import { World } from "lib/boring/world/world";

import { BHOPAL_MAP_CONFIG, LANDMARK_CONFIG } from "./bhopal.config";
import { buildBhopalMap, projectCoordinate, sha256, validateBhopalMap, type OsmSnapshot } from "./pipeline";
import { buildWorld } from "./world";

const sourcePath = new URL("../../../data/boring/map/bhopal-central.osm.json", import.meta.url);
const runtimePath = new URL("../../../public/game/maps/bhopal-v2.json", import.meta.url);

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

test("the committed world is what the pinned snapshot builds, inside the size budget", async () => {
  const source = await readFile(sourcePath);
  const snapshot = JSON.parse(source.toString("utf8")) as OsmSnapshot;
  const generatedAt = snapshot.osm3s?.timestamp_osm_base ?? "pinned-source";
  const world = buildWorld(buildBhopalMap(snapshot, sha256(source), generatedAt));
  const runtime = await readFile(runtimePath, "utf8");
  assert.ok(
    runtime === `${JSON.stringify(world)}\n`,
    "run pnpm game:map:build and commit the result"
  );
  assert.ok(gzipSync(runtime).byteLength <= 2 * 1024 * 1024);
});

test("a road route joins the start to every landmark", async () => {
  const world = new World(JSON.parse(await readFile(runtimePath, "utf8")) as WorldData);
  const { p: start } = world.anchor("spawn-kamla-park");
  world.data.landmarks.forEach(({ id, p, radius }) => {
    const road = world.nearestRoad(p[0], p[1], 200);
    assert.ok(road, `${id} has no road nearby`);
    const route = world.findRoute(start, [road.x, road.z]);
    const [x, z] = route[route.length - 1];
    assert.ok(route.length > 1 && Math.hypot(x - road.x, z - road.z) < 12, `${id} is cut off`);
    if (radius > 0) {
      assert.equal(new Navigation(world).update(1, road.x, road.z)?.id, id, `${id} never arrives`);
    }
  });
});
