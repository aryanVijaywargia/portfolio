import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";

import { cropWorld } from "./crop";
import { buildBhopalMap, sha256, validateBhopalMap, type OsmSnapshot } from "./pipeline";
import { buildWorld } from "./world";

const root = process.cwd();
const sourcePath = path.join(root, "data/boring/map/bhopal-central.osm.json");
const outputDirectory = path.join(root, "public/game/maps");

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

  const city = buildWorld(map);
  const world = cropWorld(city);
  await mkdir(outputDirectory, { recursive: true });
  await writeFile(path.join(outputDirectory, "bhopal-v2.json"), `${JSON.stringify(city)}\n`);
  const output = `${JSON.stringify(world)}\n`;
  await writeFile(path.join(outputDirectory, "bhopal-lakefront-v3.json"), output);
  console.log(
    `Built the lakefront: ${world.roads.length} roads, ${world.nodes.length} junctions, ` +
      `${world.closures.length} closed roads, ${world.sites.length} sites, ` +
      `${gzipSync(output).byteLength} bytes gzip.`
  );
};

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
