import { FC } from "react";
import { COMMITS } from "./commits";
import { Drawn } from "./stage";
import { ICON_PATHS } from "./timeline-icons";
import { Frame } from "./use-canvas";

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

/** The same scatter every time, so nothing jumps between frames. */
const scatter = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const ease = (value: number) => 1 - (1 - clamp(value)) ** 3;

type Context = CanvasRenderingContext2D;

const drawSprite = (context: Context, rows: string[], x: number, y: number, dot: number) => {
  rows.forEach((row, down) =>
    Array.from(row).forEach((mark, across) => {
      if (mark === "#") context.fillRect(x + across * dot, y + down * dot, dot, dot);
    })
  );
};

/** A detection box with its label sitting on top, as the real thing draws them. */
const drawBox = (
  context: Context,
  [x, y, width, height]: [number, number, number, number],
  label: string,
  stroke: string,
  text: string
) => {
  context.strokeStyle = stroke;
  context.lineWidth = 2;
  context.strokeRect(x, y, width, height);
  context.fillStyle = stroke;
  context.fillRect(x - 1, y - 22, context.measureText(label).width + 14, 22);
  context.fillStyle = text;
  context.fillText(label, x + 6, y - 6);
};

/* IHub-Data: people on motorbikes */

const BIKE = [
  "...............##...",
  "................##..",
  "..############.###..",
  "..################..",
  ".####..#####..#####.",
  "##..##.####..##..##.",
  "#....#.####..#....#.",
  "##..##.......##..##.",
  ".####.........####..",
];
const RIDER = [".###..", ".###..", ".###..", ".####.", ".#####", ".####.", ".###.."];

/** Riders from the front of the bike to the back; true wears a helmet. */
const BIKES = [[true], [true, false, false], [true, true], [false, false, false], [false]];
const BIKE_EVERY = 3400;
const CROSSING = 5200;

const drawRiders = ({ context, width, height, color, time, calm }: Frame) => {
  const dot = 6;
  const ground = height * 0.88;
  const now = calm ? BIKE_EVERY + CROSSING / 2 : time + CROSSING * 0.45;
  context.fillStyle = color("--v2-fg", 0.2);
  context.fillRect(0, ground, width, 2);

  const newest = Math.floor(now / BIKE_EVERY);
  [newest - 1, newest].forEach((number) => {
    if (number < 0) return;
    const riders = BIKES[number % BIKES.length];
    const part = (now - number * BIKE_EVERY) / CROSSING;
    const x = -140 + part * (width + 160);
    const y = ground - BIKE.length * dot;
    context.fillStyle = color("--v2-fg", 0.75);
    drawSprite(context, BIKE, x, y, dot);
    riders.forEach((helmet, seat) => {
      const left = x + (10 - seat * 4.7) * dot;
      const top = y - (RIDER.length - 2) * dot;
      context.fillStyle = color("--v2-fg", 0.5 - (seat % 2) * 0.14);
      drawSprite(context, RIDER, left, top, dot);
      context.fillStyle = color(helmet ? "--v2-accent" : "--v2-hue-clay-text");
      context.fillRect(left + dot, top, dot * 3, dot * (helmet ? 2 : 3));
    });
    if (part < 0.3 || part > 0.72) return;
    const helmets = riders.filter(Boolean).length;
    const wrong = riders.length > 2 || helmets < riders.length;
    drawBox(
      context,
      [x - 10, y - dot * 5 - 10, BIKE[0].length * dot + 20, (BIKE.length + 5) * dot + 14],
      `${riders.length} on it, ${helmets || "no"} ${helmets === 1 ? "helmet" : "helmets"}`,
      color(wrong ? "--v2-hue-clay-text" : "--v2-accent"),
      color("--v2-term")
    );
  });
};

export const Riders: FC = () => (
  <Drawn
    label="Motorbikes ride past and each one is checked for riders and helmets"
    note="Green passes. Red is three on one bike, or somebody without a helmet."
    draw={drawRiders}
  />
);

/* IHub-Data: the dash cam */

const HAZARDS = [
  { name: "pothole", side: -0.35, token: "--v2-hue-brass-text" },
  { name: "tree in the way", side: 0.62, token: "--v2-hue-sage-text" },
  { name: "three on a bike", side: 0.2, token: "--v2-hue-clay-text" },
];
const FRAME_MS = 1000 / 12;
const DRIVE_MS = 3200;

const drawRoad = ({ context, width, height, color, time, calm }: Frame) => {
  // Twelve frames a second, because that is what the real one managed.
  const now = calm ? DRIVE_MS * 0.8 : Math.floor(time / FRAME_MS) * FRAME_MS;
  const horizon = height * 0.3;
  const middle = width / 2;
  const reach = Math.min(width * 0.55, 330);
  /** depth 1 is the horizon, 0 is the bumper */
  const project = (depth: number) => {
    const scale = 1 / (1 + depth * 9);
    return { scale, y: horizon + (height - horizon) * (scale - 0.1) * 1.12 };
  };

  context.fillStyle = color("--v2-fg", 0.06);
  context.beginPath();
  context.moveTo(middle - reach * 0.08, horizon);
  context.lineTo(middle + reach * 0.08, horizon);
  context.lineTo(middle + reach * 1.15, height);
  context.lineTo(middle - reach * 1.15, height);
  context.fill();
  context.fillStyle = color("--v2-fg", 0.25);
  context.fillRect(0, horizon, width, 1);
  range(7).forEach((dash) => {
    const depth = (((dash / 7 - now / DRIVE_MS) % 1) + 1) % 1;
    const near = project(depth);
    const far = project(depth + 0.05);
    context.fillRect(middle - 13 * near.scale, far.y, 26 * near.scale, near.y - far.y);
  });

  const turn = Math.floor(now / DRIVE_MS);
  const hazard = HAZARDS[turn % HAZARDS.length];
  const { scale, y } = project((1 - ((now % DRIVE_MS) / DRIVE_MS) * 0.97) ** 1.8);
  const x = middle + hazard.side * reach * scale;
  const size = 120 * scale;
  let box: [number, number, number, number];
  if (hazard.name === "pothole") {
    context.fillStyle = color("--v2-bg");
    context.strokeStyle = color("--v2-fg", 0.5);
    context.lineWidth = 2;
    context.beginPath();
    context.ellipse(x, y, size * 0.55, size * 0.16, 0, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    box = [x - size * 0.62, y - size * 0.24, size * 1.24, size * 0.48];
  } else if (hazard.name === "tree in the way") {
    context.fillStyle = color("--v2-hue-umber");
    context.fillRect(x - size * 0.8, y - size * 0.16, size * 1.2, size * 0.16);
    context.fillStyle = color("--v2-hue-sage");
    context.fillRect(x + size * 0.1, y - size * 0.56, size * 0.7, size * 0.56);
    context.fillRect(x + size * 0.3, y - size * 0.72, size * 0.4, size * 0.2);
    box = [x - size * 0.88, y - size * 0.8, size * 1.76, size * 0.88];
  } else {
    context.fillStyle = color("--v2-fg", 0.75);
    context.fillRect(x - size * 0.07, y - size * 0.34, size * 0.14, size * 0.34);
    context.fillRect(x - size * 0.24, y - size * 0.5, size * 0.48, size * 0.06);
    range(3).forEach((rider) => {
      const lean = (rider - 1) * size * 0.17;
      context.fillStyle = color("--v2-fg-3");
      context.fillRect(x + lean - size * 0.13, y - size * 0.72, size * 0.26, size * 0.4);
      context.fillStyle = color("--v2-hue-clay-text");
      context.fillRect(x + lean - size * 0.08, y - size * 0.92, size * 0.16, size * 0.17);
    });
    box = [x - size * 0.42, y - size * 1.02, size * 0.84, size * 1.08];
  }
  if (scale > 0.17) drawBox(context, box, hazard.name, color(hazard.token), color("--v2-term"));
};

export const DashCam: FC = () => (
  <Drawn
    label="A dash cam view of a road, with hazards boxed as they come closer"
    note="Drawn at 12 frames a second, because that is what the real one ran at."
    draw={drawRoad}
  />
);

/* NIT Agartala: the degree */

const MONTHS = 48;
const BEGAN = 2019 * 12 + 6;
const MONTH_MS = 170;

const monthIndex = (date: string) => {
  const [year, month] = date.split("-").map(Number);
  return year * 12 + month - 1 - BEGAN;
};
const QUESTS = COMMITS.map(({ date }) => ({ month: monthIndex(date), icon: ICON_PATHS[date] }))
  .filter(({ month }) => month > 0 && month < MONTHS)
  .map((quest, index, all) => ({ ...quest, second: all[index - 1]?.month === quest.month }));

const drawDegree = ({ context, width, height, color, time, calm }: Frame) => {
  const now = calm ? MONTHS : (time / MONTH_MS) % (MONTHS + 22);
  const left = 56;
  const cellWidth = (width - left - 14) / 12;
  const cellHeight = (height - 28) / 4;
  range(4).forEach((year) => {
    context.fillStyle = color("--v2-fg-3");
    context.fillText(`Year ${year + 1}`, 10, 14 + (year + 0.5) * cellHeight + 5);
  });
  range(MONTHS).forEach((month) => {
    const x = left + (month % 12) * cellWidth;
    const y = 14 + Math.floor(month / 12) * cellHeight;
    context.fillStyle = color("--v2-fg", month < now ? 0.12 : 0.04);
    if (Math.floor(now) === month) context.fillStyle = color("--v2-accent");
    context.fillRect(x, y, cellWidth - 3, cellHeight - 3);
  });
  QUESTS.filter(({ month }) => month < now).forEach(({ month, icon, second }) => {
    const x = left + (month % 12) * cellWidth;
    const y = 14 + Math.floor(month / 12) * cellHeight;
    const shared = QUESTS.some((quest) => quest.month === month && quest.second);
    const middle = y + (cellHeight - 3) / 2 + (shared ? (second ? 12 : -12) : 0);
    context.save();
    context.translate(Math.round(x + (cellWidth - 3) / 2 - 9), Math.round(middle - 9));
    context.scale(2, 2);
    context.fillStyle = color(Math.floor(now) === month ? "--v2-bg" : "--v2-accent");
    context.fill(new Path2D(icon));
    context.restore();
  });
};

export const Degree: FC = () => (
  <Drawn
    label="The 48 months of the degree, with everything else that happened in them"
    note="One box is one month. The icons are the things that were not the degree."
    draw={drawDegree}
  />
);

/* NIT Agartala: the club */

const PERSON = [".##.", ".##.", "####", "####", ".##.", "#..#"];
const MEMBERS = 23;

const drawClub = ({ context, width, height, pointer, color, time, calm }: Frame) => {
  const dot = 4;
  const perRow = Math.ceil(MEMBERS / 3);
  const gap = Math.min(52, (width - 40) / perRow);
  const now = calm ? 60000 : time;

  const board = Math.min(width - 80, 260);
  context.fillStyle = color("--v2-accent", 0.16);
  context.fillRect((width - board) / 2, 18, board, 54);
  context.fillStyle = color("--v2-accent");
  context.textAlign = "center";
  context.fillText("GDSC Explore", width / 2, 50);
  context.textAlign = "left";

  range(MEMBERS).forEach((member) => {
    const row = Math.floor(member / perRow);
    const inRow = Math.min(perRow, MEMBERS - row * perRow);
    const homeX = width / 2 + ((member % perRow) - (inRow - 1) / 2) * gap;
    const homeY = 116 + row * 46;
    const fromLeft = scatter(member) < 0.5;
    const arrive = ease((now - member * 170) / 1500);
    const x = homeX + (1 - arrive) * (fromLeft ? -width : width) - 2 * dot;
    const near =
      pointer.inside && Math.hypot(pointer.x - homeX, pointer.y - homeY) < 44 && arrive === 1;
    const hop = near ? Math.abs(Math.sin(now / 90 + member)) * 13 : 0;
    const step = arrive < 1 ? Math.abs(Math.sin(now / 60 + member)) * 3 : 0;
    context.fillStyle = color(near ? "--v2-accent" : "--v2-fg", near ? 1 : 0.62 - row * 0.1);
    drawSprite(context, PERSON, x, homeY - 3 * dot - hop - step, dot);
  });
};

export const Club: FC = () => (
  <Drawn
    label="A crowd of students gathering in front of a screen that says GDSC Explore"
    note="They came for the tech. Point at someone and they jump."
    draw={drawClub}
  />
);

/* India Meteorological Department: tomorrow's hail */

const DAYS = 8;
const DAY_MS = 3000;
const severityOf = (day: number) => 0.18 + scatter(day * 3 + 5) * 0.72;
const WORDS = ["mostly noise", "bring the plants in", "park the car indoors"];

const drawHail = ({ context, width, height, color, time, calm }: Frame) => {
  const now = calm ? DAY_MS * 0.8 : time;
  const today = Math.floor(now / DAY_MS);
  const part = (now % DAY_MS) / DAY_MS;
  const slide = 1 - ease(part * 4);
  const floor = height - 38;
  const pitch = (width - 36) / DAYS;
  const tall = floor - 52;

  range(DAYS).forEach((index) => {
    const isTomorrow = index === DAYS - 1;
    const severity = severityOf(today + index);
    const x = 18 + (index + (isTomorrow ? 0 : slide)) * pitch;
    const grown = isTomorrow ? ease((part - 0.12) * 2.2) : 1;
    const bar = severity * tall * grown;
    context.fillStyle = isTomorrow ? color("--v2-accent") : color("--v2-fg", 0.2);
    context.fillRect(x, floor - bar, pitch - 6, bar);
    if (!isTomorrow) return;
    context.fillStyle = color("--v2-fg", 0.9);
    range(Math.round(severity * 26)).forEach((stone) => {
      const fall = (now / (420 + scatter(stone) * 260) + scatter(stone + 50)) % 1;
      const size = 2 + Math.round(scatter(stone + 9) * severity * 4);
      context.fillRect(
        x + scatter(stone + 20) * (pitch - 6 - size),
        8 + fall * (floor - bar - 8 - size),
        size,
        size
      );
    });
    context.fillStyle = color("--v2-fg-3");
    context.textAlign = "right";
    context.fillText("tomorrow", width - 24, height - 14);
    if (part > 0.4) {
      const word = WORDS[Math.min(2, Math.floor((severity - 0.18) / 0.24))];
      context.fillStyle = color("--v2-accent");
      context.fillText(word, width - 24 - pitch, 26);
    }
    context.textAlign = "left";
  });
  context.fillStyle = color("--v2-fg-3");
  context.fillText("the days before", 18, height - 14);
};

export const Hail: FC = () => (
  <Drawn
    label="Bars for the past days, and a forecast bar for tomorrow with hail falling on it"
    note="Seven days in, one day out. This weather is made up, so leave the car where it is."
    draw={drawHail}
  />
);

/* Omdena and EnergyHub: charging profiles */

const CARS = 48;
const HOURS = 14;
const GROUPS = 3;

/** Three habits, blurred enough that they do not give themselves away. */
const PROFILES = range(CARS).map((car) => {
  const habit = Math.floor(scatter(car + 400) * GROUPS);
  const peak = [3, 7, 11][habit] + (scatter(car + 900) - 0.5) * 2;
  return range(HOURS).map((hour) => {
    const load = Math.exp(-((hour - peak) ** 2) / (habit === 1 ? 10 : 4));
    return load * 0.85 + scatter(car * 50 + hour) * 0.15;
  });
});

const distance = (a: number[], b: number[]) =>
  a.reduce((sum, value, hour) => sum + (value - b[hour]) ** 2, 0);

/** Plain k-means. It is told how many groups to look for and nothing else. */
const findGroups = () => {
  const far = (centres: number[][]) =>
    PROFILES.map((profile) => Math.min(...centres.map((centre) => distance(profile, centre))));
  let centres = [PROFILES[0]];
  while (centres.length < GROUPS) {
    const gaps = far(centres);
    centres.push(PROFILES[gaps.indexOf(Math.max(...gaps))]);
  }
  let groups: number[] = [];
  range(10).forEach(() => {
    groups = PROFILES.map((profile) => {
      const gaps = centres.map((centre) => distance(profile, centre));
      return gaps.indexOf(Math.min(...gaps));
    });
    centres = centres.map((centre, group) => {
      const members = PROFILES.filter((_, car) => groups[car] === group);
      return centre.map(
        (_, hour) => members.reduce((sum, member) => sum + member[hour], 0) / members.length
      );
    });
  });
  return groups;
};

const FOUND = findGroups();
const SEAT = FOUND.map(
  (group, car) => FOUND.slice(0, car).filter((other) => other === group).length
);
const MOST = Math.max(...range(GROUPS).map((group) => FOUND.filter((g) => g === group).length));
const GROUP_COLORS = ["--v2-hue-brass-text", "--v2-accent", "--v2-hue-clay-text"];

const drawChargers = ({ context, width, height, color, time, calm }: Frame) => {
  const now = calm ? 6000 : time % 10500;
  const across = 12;
  const cellWidth = (width - 36 - 2 * 14) / across;
  const cellHeight = (height - 28) / Math.max(CARS / across, Math.ceil(MOST / 4));

  PROFILES.forEach((profile, car) => {
    const group = FOUND[car];
    const sorted = ease((now - 1700 - car * 35) / 1100) * (1 - ease((now - 9300) / 1000));
    const looseX = 18 + (car % across) * (cellWidth + 28 / across);
    const looseY = 14 + Math.floor(car / across) * cellHeight;
    const homeX = 18 + (group * 4 + (SEAT[car] % 4)) * cellWidth + group * 14;
    const homeY = 14 + Math.floor(SEAT[car] / 4) * cellHeight;
    const x = looseX + (homeX - looseX) * sorted;
    const y = looseY + (homeY - looseY) * sorted;
    const bar = (cellWidth - 8) / HOURS;
    context.fillStyle = sorted > 0.5 ? color(GROUP_COLORS[group]) : color("--v2-fg", 0.42);
    profile.forEach((load, hour) => {
      const tall = load * (cellHeight - 12);
      context.fillRect(x + hour * bar, y + cellHeight - 10 - tall, Math.max(1, bar - 0.6), tall);
    });
  });
};

export const Chargers: FC = () => (
  <Drawn
    label="48 unlabelled charging profiles sorting themselves into three groups"
    note="48 invented cars and when they charge. The grouping is real, it runs in your browser."
    draw={drawChargers}
  />
);
