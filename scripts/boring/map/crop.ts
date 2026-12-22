import type { Site, SiteId } from "lib/boring/contract";
import type { Point2 } from "lib/boring/map/types";
import type { CityData, WorldClosure, WorldData, WorldRoad } from "lib/boring/map/world-types";
import { Polyline } from "lib/boring/world/geometry";

/** Third pipeline stage: the part of the city that the game is played on. */
const BOUNDS = { minX: -580, minZ: -305, maxX: -80, maxZ: 135 };
const LAKES = ["Upper Lake", "Lower Lake"];
const LANDMARKS = ["kamla-park", "gohar-mahal", "moti-masjid"];

/** Kerb to site, on the pavement. */
const KERB_GAP = 1.7;
/** From the junction to the barricade of a closed road, where the map is deep enough. */
const BARRICADE_AT = 16;
const STUB_LENGTH = 60;

/** `p` alone, the ring alone, or both. The missing one is worked out from the nearest road. */
type SiteSpec = { id: SiteId; p?: Point2; ring?: Point2; alongRoad?: true };

/** Every stop is fictional. */
const SITES: SiteSpec[] = [
  { id: "start", p: [-269.6, -212.7], alongRoad: true },
  { id: "chai-stall", p: [-220.9, -153.2], ring: [-228.1, -153.5] },
  { id: "handoff-1", p: [-236.2, -143.1], ring: [-235.8, -135.9] },
  { id: "handoff-2", ring: [-266.4, -114.4] },
  { id: "handoff-3", ring: [-300.1, -129.7] },
  { id: "handoff-4", ring: [-358, -154.6] },
  { id: "overlook", p: [-411, -172.9], ring: [-406.4, -179.5] },
  { id: "garage", p: [-226.5, -231.6], ring: [-232.7, -231.7] },
  { id: "stop-1", ring: [-175.3, -266] },
  { id: "stop-2", ring: [-114.7, -215.5] },
  { id: "stop-3", ring: [-119.5, -164.2] },
  { id: "relief-auto", p: [-113.6, -199.4], alongRoad: true },
  { id: "gali", p: [-124.6, -175.2], ring: [-122.9, -181.1] },
  { id: "customer", p: [-124.7, -185.7] },
  { id: "stall-1", p: [-130, -174.4] },
  { id: "stall-2", p: [-142.7, -183.4] },
  { id: "stall-3", p: [-154.4, -173.1] },
  { id: "stall-4", p: [-166.6, -182.9] },
  { id: "stall-5", p: [-178.6, -173.1] },
  { id: "stall-6", p: [-190.6, -182.9] },
  { id: "pickup-nit", p: [-262.6, -212.2] },
  { id: "pickup-herdr", p: [-418.9, -178.3] },
  { id: "pickup-omdena", p: [-226.7, -222.6] },
  { id: "pickup-roadex", p: [-110.4, -207.3] },
  { id: "pickup-isro", p: [-196.6, -173.1] },
];

const round = (value: number) => Math.round(value * 10) / 10;
const roundPoint = (x: number, z: number): Point2 => [round(x), round(z)];
const roundAngle = (value: number) => Math.round(value * 1000) / 1000;

const inBounds = ([x, z]: Point2, margin = 0) =>
  x > BOUNDS.minX + margin &&
  x < BOUNDS.maxX - margin &&
  z > BOUNDS.minZ + margin &&
  z < BOUNDS.maxZ - margin;

const pointAt = (path: Polyline, s: number): Point2 => {
  const { x, z } = path.at(s);
  return [x, z];
};

const placeSites = (roads: WorldRoad[]) => {
  const paths = roads.map((road) => ({ road, path: new Polyline(road.pts) }));
  return SITES.map(({ id, p, ring, alongRoad }): Site => {
    const [x, z] = (ring ?? p)!;
    const [{ road, hit }] = paths
      .map(({ road, path }) => ({ road, hit: path.project(x, z) }))
      .sort((a, b) => a.hit.distance - b.hit.distance);
    // Left of the road's own direction, which is how the jobs drive every one of these.
    const out = road.width / 2 + KERB_GAP;
    const at =
      p ?? roundPoint(hit.x + Math.cos(hit.heading) * out, hit.z - Math.sin(hit.heading) * out);
    const roadP = ring ?? roundPoint(hit.x, hit.z);
    const heading = alongRoad ? hit.heading : Math.atan2(roadP[0] - at[0], roadP[1] - at[1]);
    return { id, p: at, roadP, heading: roundAngle(heading) };
  });
};

/** Kerb to kerb, but never across a road that stays open. */
const closeRoad = (road: WorldRoad, fromInside: boolean, open: Polyline[]): WorldClosure => {
  const path = new Polyline(fromInside ? road.pts : [...road.pts].reverse());
  const half = road.width / 2;
  const fits = (s: number) => {
    const { x, z, heading } = path.at(s);
    if (!inBounds([x, z], 1)) return false;
    return [-half, 0, half].every((side) =>
      open.every(
        (other) =>
          other.project(x + Math.cos(heading) * side, z - Math.sin(heading) * side).distance > 7
      )
    );
  };
  let s = BARRICADE_AT;
  while (s < STUB_LENGTH / 2 && !fits(s)) s += 0.5;
  // Close to the edge of the map there is less room: stop just inside it.
  if (!fits(s)) for (s = BARRICADE_AT; s > 3 && !inBounds(pointAt(path, s), 1); ) s -= 0.5;
  const { x, z, heading } = path.at(s);
  return {
    p: roundPoint(x, z),
    heading: roundAngle(heading),
    width: road.width,
    pts: path.slice(0, STUB_LENGTH).map(([px, pz]) => roundPoint(px, pz)),
  };
};

export const cropWorld = ({ anchors, ...city }: CityData): WorldData => {
  const position = new Map(city.nodes.map((node) => [node.id, node.p]));
  const inside = (node: string) => inBounds(position.get(node)!);
  const roads = city.roads.filter((road) => inside(road.from) && inside(road.to));
  const used = new Set(roads.flatMap((road) => [road.from, road.to]));
  const open = roads.map((road) => new Polyline(road.pts));
  const cut = city.roads.filter((road) => inside(road.from) !== inside(road.to));
  return {
    ...city,
    schema: 3,
    bounds: BOUNDS,
    nodes: city.nodes.filter(({ id }) => used.has(id)),
    roads,
    rails: [],
    waters: city.waters.filter(({ name }) => name && LAKES.includes(name)),
    greens: city.greens.filter(({ pts }) => pts.some((p) => inBounds(p))),
    landmarks: city.landmarks.filter(({ id }) => LANDMARKS.includes(id)),
    districts: city.districts.filter(({ id }) => roads.some((road) => road.district === id)),
    sites: placeSites(roads),
    closures: cut.map((road) => closeRoad(road, inside(road.from), open)),
  };
};
