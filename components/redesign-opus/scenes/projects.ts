import { shadeForText } from "./photo";
import { ink, isNarrow, paper } from "./types";
import type { Scene, SceneFrame } from "./types";

/** The part of the screen that the text leaves free. */
const stage = ({ width, height }: SceneFrame) =>
  isNarrow(width)
    ? { x: 0, y: 56, width, height: height * 0.4 }
    : { x: width * 0.42, y: 56, width: width * 0.58, height: height - 150 };

const clear = ({ context, width, height, light }: SceneFrame) => {
  context.fillStyle = paper(light);
  context.fillRect(0, 0, width, height);
};

/** A seismograph that treats the visitor's pointer as the earthquake. */
export const quakeScene = (): Scene => {
  const trace: number[] = new Array(260).fill(0);
  let last = { x: 0, y: 0 };
  let energy = 1.4;

  return {
    live: true,
    lens: false,
    draw: (frame) => {
      const { context, time, pointer } = frame;
      clear(frame);
      const area = stage(frame);
      const moved = Math.hypot(pointer.x - last.x, pointer.y - last.y);
      last = { x: pointer.x, y: pointer.y };
      energy = Math.min(energy * 0.94 + moved * 0.012, 2.4);
      trace.push(Math.sin(time * 41) * Math.sin(time * 17.3) * energy + Math.sin(time * 5) * 0.05);
      trace.shift();

      const rows = 5;
      for (let row = 0; row < rows; row += 1) {
        const y = area.y + (area.height * (row + 0.5)) / rows;
        const heat = context.createLinearGradient(area.x, 0, area.x + area.width, 0);
        heat.addColorStop(0, "#5a1a3c");
        heat.addColorStop(0.6, "#ff4a2b");
        heat.addColorStop(1, "#ffd23e");
        context.strokeStyle = heat;
        context.lineWidth = row === 2 ? 22 : 12;
        context.globalAlpha = row === 2 ? 1 : 0.55;
        context.beginPath();
        trace.forEach((value, index) => {
          const x = area.x + (index / (trace.length - 1)) * area.width;
          const lag = trace[Math.max(0, index - Math.abs(row - 2) * 9)] ?? value;
          const size = (area.height / rows) * (row === 2 ? 1.15 : 0.5);
          context.lineTo(x, y + lag * size * 0.5);
        });
        context.stroke();
      }
      context.globalAlpha = 1;
      shadeForText(frame, 1);
    },
  };
};

/** Two agents passing what they learned through one shared memory. */
export const brainScene = (): Scene => ({
  live: true,
  lens: false,
  draw: (frame) => {
    const { context, time, pointer, light } = frame;
    clear(frame);
    const area = stage(frame);
    const middle = { x: area.x + area.width / 2, y: area.y + area.height / 2 };
    const size = Math.min(area.width, area.height);
    const lean = (value: number, around: number) => (value - around) * 0.03;
    const core = {
      x: middle.x + lean(pointer.x, middle.x),
      y: middle.y + lean(pointer.y, middle.y),
    };

    const agents = Array.from({ length: 6 }, (_, index) => {
      const angle = (index / 6) * Math.PI * 2 + time * 0.16;
      return {
        x: middle.x + Math.cos(angle) * size * 0.43 * (area.width > area.height ? 1.15 : 1),
        y: middle.y + Math.sin(angle) * size * 0.38,
        color: index % 2 ? "#5ec8ff" : "#ff8a4c",
      };
    });

    agents.forEach(({ x, y, color }, index) => {
      context.strokeStyle = color;
      context.globalAlpha = 0.4;
      context.lineWidth = 9;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(core.x, core.y);
      context.stroke();
      context.globalAlpha = 1;

      const phase = (time * 0.55 + index * 0.37) % 2;
      const along = phase < 1 ? phase : 2 - phase;
      context.fillStyle = phase < 1 ? color : ink(light);
      context.beginPath();
      context.arc(x + (core.x - x) * along, y + (core.y - y) * along, 15, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, size * 0.065, 0, Math.PI * 2);
      context.fill();
    });

    const pulse = size * (0.17 + Math.sin(time * 2.2) * 0.012);
    const glow = context.createRadialGradient(core.x, core.y, 0, core.x, core.y, pulse * 1.5);
    glow.addColorStop(0, light ? "#0b7d5c" : "#eafff7");
    glow.addColorStop(0.5, "#22c793");
    glow.addColorStop(1, "rgba(34,199,147,0)");
    context.fillStyle = glow;
    context.beginPath();
    context.arc(core.x, core.y, pulse * 1.5, 0, Math.PI * 2);
    context.fill();
    shadeForText(frame, 1);
  },
});

/** A made-up market. The candles wander and the average trails behind them. */
export const forexScene = (): Scene => {
  const count = 26;
  const noise = (index: number) =>
    Math.sin(index * 0.41) * 0.5 + Math.sin(index * 1.13 + 2) * 0.28 + Math.sin(index * 2.9) * 0.2;

  return {
    live: true,
    lens: false,
    draw: (frame) => {
      const { context, time } = frame;
      clear(frame);
      const area = stage(frame);
      const shift = time * 1.6;
      const whole = Math.floor(shift);
      const each = area.width / count;
      const level = (value: number) => area.y + area.height * (0.5 - value * 0.34);

      for (let index = 0; index <= count; index += 1) {
        const open = noise(whole + index);
        const close = noise(whole + index + 1);
        const x = area.x + (index - (shift - whole)) * each;
        const up = close > open;
        context.fillStyle = up ? "#31d695" : "#ff4a4a";
        context.fillRect(
          x + each * 0.42,
          level(Math.max(open, close) + 0.16),
          each * 0.16,
          area.height * 0.34 * (Math.abs(open - close) + 0.32)
        );
        context.fillRect(
          x + each * 0.14,
          level(Math.max(open, close)),
          each * 0.72,
          Math.max(area.height * 0.34 * Math.abs(open - close), 12)
        );
      }

      context.strokeStyle = "#ffcf3e";
      context.lineWidth = 12;
      context.beginPath();
      for (let index = 0; index <= count; index += 0.5) {
        const point = shift + index;
        const average = (noise(point - 2) + noise(point) + noise(point + 2)) / 3;
        context.lineTo(area.x + index * each, level(average));
      }
      context.stroke();
      shadeForText(frame, 1);
    },
  };
};
