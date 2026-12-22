import type { Site } from "lib/boring/contract";

import type { AnchorKind, DistrictId, LandmarkKind, Point2 } from "./types";

/**
 * Map data. Units are game metres: 1 unit is about 1 m for people and
 * vehicles, while the city itself is compressed to 0.2 of its real size.
 * +X is east, +Z is south, Y is up. Heading 0 faces +Z and grows towards +X, so the forward
 * vector is [sin(heading), cos(heading)].
 */
export type WorldRoadClass = "primary" | "secondary" | "tertiary" | "lane";

export type WorldNode = { id: string; p: Point2 };

export type WorldRoad = {
  /** Stable: derived from the quantized endpoints. */
  id: string;
  /** Node ids; `pts[0]` is `from` and the last point is `to`. */
  from: string;
  to: string;
  cls: WorldRoadClass;
  /** Carriageway width, kerb to kerb. Sidewalks sit outside it. */
  width: number;
  name?: string;
  district: DistrictId;
  pts: Point2[];
};

export type WorldPolygon = { id: string; name?: string; pts: Point2[] };

export type WorldLandmark = {
  id: string;
  name: string;
  kind: LandmarkKind;
  district: DistrictId;
  /** Centre, moved off roads and water where compression made them overlap. */
  p: Point2;
  /** Yaw that points the front of the building at the nearest road. */
  heading: number;
  /** Clear circle kept free of roads, buildings and trees. 0 for lakes. */
  radius: number;
  sensitive: boolean;
};

export type WorldAnchor = {
  id: string;
  label: string;
  kind: AnchorKind | "vehicle";
  district: DistrictId;
  /** On the left-hand sidewalk of `road`, never on the carriageway. */
  p: Point2;
  /** Nearest point on the road centre line. */
  roadP: Point2;
  heading: number;
  road: string;
};

/** Where a road leaves the playable area: a short stub of tarmac behind a barricade. */
export type WorldClosure = {
  /** Middle of the barricade. */
  p: Point2;
  /** Out of the playable area, along the closed road. */
  heading: number;
  /** Carriageway width of the closed road. */
  width: number;
  /** Centre line from the junction, past the barricade, to where the backdrop hides it. */
  pts: Point2[];
};

type MapBase = {
  source: { date: string; checksum: string; attribution: string; licenseUrl: string };
  scale: number;
  bounds: { minX: number; minZ: number; maxX: number; maxZ: number };
  nodes: WorldNode[];
  roads: WorldRoad[];
  rails: Point2[][];
  waters: WorldPolygon[];
  greens: WorldPolygon[];
  landmarks: WorldLandmark[];
  districts: { id: DistrictId; name: string; accent: string; label: Point2 }[];
};

/** The whole compressed city, as the pipeline builds it. The game loads a crop of it. */
export type CityData = MapBase & { schema: 2; anchors: WorldAnchor[] };

/** The lakefront the game is played on. */
export type WorldData = MapBase & { schema: 3; sites: Site[]; closures: WorldClosure[] };
