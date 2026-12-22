export type QualityLevel = "high" | "medium" | "low";

export type QualityPreset = {
  maxPixelRatio: number;
  shadowMapSize: number;
  /** Ink hulls on buildings and props. Vehicles, people and landmarks always keep theirs. */
  cityOutlines: boolean;
  /** Metres. Also where the haze ends. */
  drawDistance: number;
  /** Share of decorative props and trees. */
  props: number;
  vehicles: number;
  pedestrians: number;
};

export const QUALITY: Record<QualityLevel, QualityPreset> = {
  high: {
    maxPixelRatio: 1.75,
    shadowMapSize: 2048,
    cityOutlines: true,
    drawDistance: 260,
    props: 1,
    vehicles: 34,
    pedestrians: 48,
  },
  medium: {
    maxPixelRatio: 1.25,
    shadowMapSize: 1024,
    cityOutlines: true,
    drawDistance: 210,
    props: 0.7,
    vehicles: 26,
    pedestrians: 34,
  },
  low: {
    maxPixelRatio: 1,
    shadowMapSize: 0,
    cityOutlines: false,
    drawDistance: 160,
    props: 0.35,
    vehicles: 14,
    pedestrians: 18,
  },
};
