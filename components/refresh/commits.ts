import { TIMELINEOBJECT } from "content/timeline";

export type Lane = 0 | 1 | 2;

export const LANES = ["Things I did for fun", "Degree, then day job", "Research and internships"];

/** Lane 1 is the main line; anything not listed here happened on it. */
const BRANCHES: Record<string, Lane> = {
  "First Python Project": 0,
  "Deep Dive into ML": 0,
  "First ML Project": 0,
  "OpenCV Sudoku Solver": 0,
  "Computer Vision Focus": 0,
  "Forex Trading ML System": 0,
  "Deep Handwriting Synthesis": 0,
  "Continua launched": 0,
  "ISRO-NESAC Research": 2,
  "Omdena Netherlands Chapter": 2,
  "IMD Research Intern": 2,
  "Omdena ML Engineer": 2,
  "IHub-Data IIIT Hyderabad": 2,
};

/** content/timeline tells these two stories twice, so each is kept once. */
const REPEATS = new Set(["2022-01-01", "2022-05-01"]);

/** Everything on the timeline, oldest first. */
export const COMMITS = Object.values(TIMELINEOBJECT)
  .flat()
  .filter(({ date }) => !REPEATS.has(date))
  // ISO dates sort as plain text. localeCompare would load the browser's whole
  // collation data here, which holds up the page for no gain.
  .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
  .map((event) => ({ ...event, lane: BRANCHES[event.heading] ?? (1 as Lane) }));
