import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { buildBhopalMap, sha256, validateBhopalMap, type OsmSnapshot } from "./pipeline";
import { buildWorld } from "./world";

const root = process.cwd();
const sourcePath = path.join(root, "data/boring/map/bhopal-central.osm.json");
const outputPath = path.join(root, "public/game/maps/bhopal-v2.json");
const GZIP_BUDGET = 2 * 1024 * 1024;

const main = async () => {
  const source = await readFile(sourcePath);
  const snapshot = JSON.parse(source.toString("utf8")) as OsmSnapshot;
  const map = buildBhopalMap(
    snapshot,
    sha256(source),
    snapshot.osm3s?.timestamp_osm_base ?? "pinned-source"
  );
  const errors = validateBhopalMap(map);
  if (errors.length) throw new Error(`Map validation failed:\n- ${errors.join("\n- ")}`);

  const world = buildWorld(map);
  const output = `${JSON.stringify(world)}\n`;
  const gzipBytes = gzipSync(output).byteLength;
  if (gzipBytes > GZIP_BUDGET) {
    throw new Error(`Generated world is ${gzipBytes} bytes gzip, above the 2 MB budget.`);
  }
  await mkdir(path.dirname(outputPath), { recursive: true });
  await writeFile(outputPath, output);
  console.log(
    `Built ${path.relative(root, outputPath)}: ${world.roads.length} roads, ${
      world.nodes.length
    } ` + `junctions, ${world.waters.length} water polygons, ${world.landmarks.length} landmarks.`
  );
  console.log(`${Buffer.byteLength(output)} bytes raw, ${gzipBytes} gzip.`);
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
