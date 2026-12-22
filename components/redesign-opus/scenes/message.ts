import { isNarrow, paper } from "./types";
import type { Scene } from "./types";

const FONT = `"Space Grotesk", sans-serif`;
const HUES = ["#ff5a36", "#ffb52e", "#39c6ff", "#4fe0a8"];

const wrap = (context: CanvasRenderingContext2D, text: string, limit: number) => {
  const lines: string[] = [];
  let line = "";
  text.split(/\s+/).forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > limit) {
      lines.push(line);
      line = word;
    } else line = next;
  });
  if (line) lines.push(line);
  return lines;
};

/** Whatever the visitor types in the form, set as large as it will go. */
export const messageScene = (getText: () => string): Scene => ({
  live: true,
  lens: false,
  draw: ({ context, width, height, time, light }) => {
    context.fillStyle = paper(light);
    context.fillRect(0, 0, width, height);
    const narrow = isNarrow(width);
    const left = narrow ? width * 0.05 : width * 0.44;
    const room = { width: width * (narrow ? 0.9 : 0.53), height: height * (narrow ? 0.3 : 0.74) };
    const text = getText().trim() || "say hi";

    let size = narrow ? 150 : 330;
    let lines: string[] = [];
    do {
      size *= 0.92;
      context.font = `700 ${size}px ${FONT}`;
      lines = wrap(context, text, room.width);
    } while (
      size > 26 &&
      (lines.length * size * 0.92 > room.height ||
        lines.some((line) => context.measureText(line).width > room.width))
    );

    const shown = lines.slice(-Math.max(1, Math.floor(room.height / (size * 0.92))));
    // On a phone the letters share the screen with the text below them.
    const stage = narrow ? height * 0.56 : height - 70;
    const top = (stage - shown.length * size * 0.92) / 2 + (narrow ? 20 : 0);
    context.textBaseline = "alphabetic";
    shown.forEach((line, row) => {
      let x = left;
      Array.from(line).forEach((letter, index) => {
        context.fillStyle = HUES[(row + index) % HUES.length];
        const bob = Math.sin(time * 2.4 + index * 0.55 + row) * size * 0.025;
        context.fillText(letter, x, top + size * (0.76 + row * 0.92) + bob);
        x += context.measureText(letter).width;
      });
    });
  },
});
