import { photoScene } from "./photo";
import type { Scene, SceneFrame } from "./types";

const drawName = ({ context, width, height, light }: SceneFrame) => {
  const stacked = width < 700;
  const lines = stacked ? ["Aryan", "Vijay", "wargia"] : ["Aryan", "Vijaywargia"];
  const shade = context.createLinearGradient(0, 0, 0, height * (stacked ? 0.5 : 0.62));
  const veil = light ? "246,247,244" : "6,18,52";
  shade.addColorStop(0, `rgba(${veil},0.66)`);
  shade.addColorStop(0.75, `rgba(${veil},0.58)`);
  shade.addColorStop(1, `rgba(${veil},0)`);
  context.fillStyle = shade;
  context.fillRect(0, 0, width, height);

  context.font = `700 100px "Space Grotesk", sans-serif`;
  const widest = Math.max(...lines.map((line) => context.measureText(line).width));
  const size = Math.min(
    ((width * (stacked ? 0.9 : 0.93)) / widest) * 100,
    (height * (stacked ? 0.44 : 0.58)) / (lines.length * 0.96)
  );
  context.font = `700 ${size}px "Space Grotesk", sans-serif`;
  context.textBaseline = "alphabetic";
  context.fillStyle = light ? "#0b1a4a" : "#fff";
  const top = stacked ? 64 : Math.max(64, height * 0.075);
  lines.forEach((line, index) => {
    context.fillText(line, width * 0.035, top + size * (0.76 + index * 0.96));
  });
};

export const heroScene = (image: HTMLImageElement): Scene =>
  photoScene({
    image,
    anchor: [0.25, 0.75],
    focus: [0.28, 0.72],
    brightness: 1.45,
    overlay: drawName,
  });
