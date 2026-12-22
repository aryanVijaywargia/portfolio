import { STEPS, stepState } from "../use-crash-run";
import type { Run } from "../use-crash-run";
import { isNarrow, paper } from "./types";
import type { Scene } from "./types";

type Column = { fill: number; fall: number };

/**
 * The run as six towers of characters. A tower fills while its step runs, and
 * drops through the floor when the worker is killed.
 */
export const continuaScene = (getRun: () => Run): Scene => {
  const columns: Column[] = STEPS.map(() => ({ fill: 0, fall: 0 }));
  let last = 0;

  return {
    live: true,
    lens: false,
    draw: ({ context, width, height, time, light }) => {
      const delta = Math.min(Math.max(time - last, 0), 0.1);
      last = time;
      const run = getRun();
      context.fillStyle = paper(light);
      context.fillRect(0, 0, width, height);

      const narrow = isNarrow(width);
      const floor = height * (narrow ? 0.4 : 0.62);
      const ceiling = narrow ? 64 : 76;
      const tall = floor - ceiling;
      const margin = width * 0.035;
      const gap = width * 0.008;
      const each = (width - margin * 2 - gap * (STEPS.length - 1)) / STEPS.length;

      columns.forEach((column, index) => {
        const state = stepState(run, index);
        const x = margin + index * (each + gap);
        if (state === "running") column.fill = Math.min(column.fill + delta / 1.3, 1);
        else if (state === "done") column.fill += (1 - column.fill) * 0.35;
        else if (state !== "lost") column.fill = 0;
        if (state === "lost") column.fall += delta * (0.6 + column.fall * 5);
        else column.fall = 0;

        context.fillStyle = light ? "#e4e6e1" : "#15181d";
        context.fillRect(x, ceiling, each, tall);

        // What the log remembers stays visible as an outline.
        if (state === "saved") {
          context.strokeStyle = light ? "#14181f" : "#dfe5ec";
          context.lineWidth = 16;
          context.strokeRect(x + 8, ceiling + 8, each - 16, tall - 16);
        }

        const strips = 14;
        const strip = each / strips;
        const color = state === "lost" ? "#ff4326" : state === "running" ? "#ffb52e" : "#39c6ff";
        for (let part = 0; part < strips; part += 1) {
          const wobble = Math.sin(part * 12.9 + index * 78.2);
          const ripple = state === "running" ? Math.sin(time * 7 + part * 0.8) * 9 : 0;
          const drop = column.fall * (1 + wobble * 0.5) * tall * 1.5;
          const top = floor - tall * column.fill + drop + ripple * (1 - column.fill);
          const bottom = Math.min(floor + drop, height);
          if (top >= bottom) continue;
          context.fillStyle = color;
          context.globalAlpha = 0.74 + 0.26 * Math.sin(part * 3.1 + time * 2 + index);
          context.fillRect(x + part * strip, top, strip + 1, bottom - top);
        }
        context.globalAlpha = 1;
      });
    },
  };
};
