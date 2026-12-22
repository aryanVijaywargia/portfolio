import { EXPERIENCE_JOURNEY } from "content/experience";
import { shadeForText } from "./photo";
import { isNarrow, paper } from "./types";
import type { Scene } from "./types";

const { companies, timelineStart } = EXPERIENCE_JOURNEY;
const COLORS = ["#ff5a36", "#ffb52e", "#5ec8ff", "#b48cff", "#4fe0a8"];

const wave = (x: number, seed: number) =>
  Math.sin(x * 9 + seed * 5.1) * 0.5 +
  Math.sin(x * 23 + seed * 2.7) * 0.26 +
  Math.sin(x * 51 + seed * 8.3) * 0.12;

/** One mountain per job. It rises over the years that job covered. */
export const careerScene = (getActive: () => number): Scene => {
  const starts = Date.parse(timelineStart);
  const span = Date.now() - starts;
  const lifts = companies.map(() => 0);
  const at = (date?: string) => (date ? (Date.parse(date) - starts) / span : 1);

  return {
    live: true,
    lens: false,
    draw: (frame) => {
      const { context, width, height, time, light } = frame;
      context.fillStyle = paper(light);
      context.fillRect(0, 0, width, height);
      const narrow = isNarrow(width);
      const left = narrow ? 0 : width * 0.4;
      const reach = width - left;
      const base = narrow ? height * 0.16 : height * 0.3;
      const gap = narrow ? height * 0.045 : height * 0.105;

      companies.forEach((company, index) => {
        const active = index === getActive();
        lifts[index] += ((active ? 1 : 0) - lifts[index]) * 0.12;
        const lift = lifts[index];
        const from = at(company.timeline.start);
        const to = at(company.timeline.end);
        const middle = (from + to) / 2;
        const spread = Math.max((to - from) * 0.42, 0.07);
        const floor = base + gap * (index + 1);
        const peak = (narrow ? 0.09 : 0.2) * height * (1 + lift * 0.45);

        context.beginPath();
        context.moveTo(left, height);
        for (let step = 0; step <= 120; step += 1) {
          const x = step / 120;
          const hill = Math.exp(-(((x - middle) / spread) ** 2));
          const drift = wave(x + time * 0.012, index);
          const y = floor - hill * peak * (0.82 + drift * 0.26) - drift * height * 0.012;
          context.lineTo(left + x * reach, y);
        }
        context.lineTo(width, height);
        context.closePath();
        context.fillStyle = paper(light);
        context.fill();
        context.save();
        context.clip();
        const slope = context.createLinearGradient(0, floor - peak, 0, floor + gap * 2);
        slope.addColorStop(0, COLORS[index]);
        slope.addColorStop(1, light ? "rgba(246,247,244,0)" : "rgba(9,10,12,0)");
        context.globalAlpha = 0.45 + lift * 0.55;
        context.fillStyle = slope;
        context.fillRect(left, 0, reach, height);
        context.restore();
        context.globalAlpha = 1;
      });
      shadeForText(frame, narrow ? 0.96 : 1);
    },
  };
};
