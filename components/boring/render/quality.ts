export type QualityLevel = "high" | "medium" | "low";

export type QualityPreset = {
  maxPixelRatio: number;
  /** 0 leaves only the baked shadows of buildings and trees. */
  shadowMapSize: number;
  /** Side in metres of the square around the player that the shadow map covers. */
  shadowSpan: number;
  /** Light and reflections from the sky picture, rather than a plain two-tone fill. */
  environment: boolean;
  /** Moving wave layers on the lakes. 0 is a flat tint. */
  waves: 0 | 1 | 2;
  /** Bloom and grading. */
  post: boolean;
  /** Metres. City blocks further than this are left out; the haze has them by then. */
  drawDistance: number;
  /** Metres at which railings, wires to houses and shop wares appear. */
  trimDistance: number;
  /** Metres within which buildings keep their ledges and small relief. */
  detailDistance: number;
  /** Share of decorative props and trees. */
  props: number;
  vehicles: number;
  pedestrians: number;
};

export const QUALITY: Record<QualityLevel, QualityPreset> = {
  high: {
    maxPixelRatio: 1.5,
    shadowMapSize: 2048,
    shadowSpan: 70,
    environment: true,
    waves: 2,
    post: true,
    drawDistance: 420,
    trimDistance: 60,
    detailDistance: 80,
    props: 1,
    vehicles: 14,
    pedestrians: 40,
  },
  medium: {
    maxPixelRatio: 1.25,
    shadowMapSize: 1024,
    shadowSpan: 45,
    environment: true,
    waves: 1,
    post: false,
    drawDistance: 320,
    trimDistance: 50,
    detailDistance: 80,
    props: 0.7,
    vehicles: 10,
    pedestrians: 28,
  },
  low: {
    maxPixelRatio: 1,
    shadowMapSize: 0,
    shadowSpan: 0,
    environment: false,
    waves: 0,
    post: false,
    drawDistance: 240,
    trimDistance: 25,
    detailDistance: 35,
    props: 0.35,
    vehicles: 6,
    pedestrians: 14,
  },
};
