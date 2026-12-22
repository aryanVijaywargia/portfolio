export type SceneFrame = {
  context: CanvasRenderingContext2D;
  width: number;
  height: number;
  /** Seconds since the scene appeared. */
  time: number;
  light: boolean;
  pointer: { x: number; y: number };
  /** Size of one character, in CSS pixels. */
  cell: { width: number; height: number };
};

export type Scene = {
  draw: (frame: SceneFrame) => void;
  /** Redrawn continuously. Leave out for a still picture. */
  live?: boolean;
  /** Where the lens rests when nobody is steering it, as fractions of the screen. */
  focus?: [number, number];
  /** Set to false when the picture under the characters is not worth revealing. */
  lens?: boolean;
};

export const isNarrow = (width: number) => width < 860;
export const paper = (light: boolean) => (light ? "#f6f7f4" : "#090a0c");
export const ink = (light: boolean) => (light ? "#14181f" : "#f3f5f7");
