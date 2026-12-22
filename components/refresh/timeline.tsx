import clsx from "clsx";
import { FC, useEffect, useMemo, useRef, useState } from "react";
import { TIMELINEOBJECT } from "content/timeline";
import kit from "./kit.module.css";
import { ICON_PATHS } from "./timeline-icons";
import styles from "./timeline.module.css";

type Lane = 0 | 1 | 2;

const LANES = ["Things I did for fun", "Degree, then day job", "Research and internships"];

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

const START = Date.parse("2019-05-01");
const at = (date: string) => (Date.parse(date) - START) / (Date.now() - START);

const COMMITS = Object.values(TIMELINEOBJECT)
  .flat()
  .filter(({ date }) => !REPEATS.has(date))
  .sort((a, b) => a.date.localeCompare(b.date))
  .map((event) => ({ ...event, lane: BRANCHES[event.heading] ?? (1 as Lane), x: at(event.date) }));

/** For each commit, the one before it on the same lane, or -1. */
const PREVIOUS = COMMITS.map(({ lane }, i) =>
  COMMITS.slice(0, i)
    .map((commit) => commit.lane)
    .lastIndexOf(lane)
);

/** The longest run of commits that has to sit side by side. */
const LONGEST_RUN = PREVIOUS.reduce<number[]>((runs, same, i) => {
  runs.push(Math.max(i ? runs[i - 1] : 0, same >= 0 ? runs[same] + 1 : 0));
  return runs;
}, []).pop()!;

/**
 * Where each commit is drawn: near its date, but with icons on one lane at
 * least `gap` apart and every commit still in order. Pushing them all right and
 * pushing them all left both satisfy that, and so does the average of the two.
 */
const spread = (left: number, right: number, wanted: number) => {
  const gap = Math.min(wanted, (right - left) / LONGEST_RUN);

  const pushRight = (from: number[]) => {
    const xs: number[] = [];
    from.forEach((x, i) => {
      const same = PREVIOUS[i];
      xs[i] = Math.max(x, i ? xs[i - 1] : left, same >= 0 ? xs[same] + gap : left);
    });
    return xs;
  };
  const pushLeft = (from: number[]) => {
    const xs = [...from];
    for (let i = xs.length - 1; i >= 0; i -= 1) {
      if (i < xs.length - 1) xs[i] = Math.min(xs[i], xs[i + 1]);
      const same = PREVIOUS[i];
      if (same >= 0) xs[same] = Math.min(xs[same], xs[i] - gap);
    }
    return xs;
  };

  const dated = COMMITS.map(({ x }) => left + x * (right - left));
  const ahead = pushRight(dated);
  const behind = pushLeft(dated);
  const earliest = pushRight(dated.map(() => left));
  const latest = pushLeft(dated.map(() => right));
  return COMMITS.map(
    (_, i) => (Math.min(ahead[i], latest[i]) + Math.max(behind[i], earliest[i])) / 2
  );
};

const monthOf = (date: string) =>
  new Date(date).toLocaleDateString("en", { month: "long", year: "numeric", timeZone: "UTC" });

/** A branch leaves the main line, runs along its own lane, and may merge back. */
const branch = (from: number, to: number, y: number, main: number, merges: boolean) => {
  const bend = 22;
  const out = `M${from - bend * 2} ${main} C${from - bend} ${main} ${
    from - bend
  } ${y} ${from} ${y} H${to}`;
  return merges ? `${out} C${to + bend} ${y} ${to + bend} ${main} ${to + bend * 2} ${main}` : out;
};

/** The career as what it was: one main line and a lot of branches. */
export const Timeline: FC = () => {
  const graphRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [selected, setSelected] = useState(COMMITS.length - 1);
  const { heading, description, date, lane } = COMMITS[selected];

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return undefined;
    const observer = new ResizeObserver(() =>
      setSize({ width: graph.clientWidth, height: graph.clientHeight })
    );
    observer.observe(graph);
    return () => observer.disconnect();
  }, []);

  const xs = useMemo(() => spread(18, size.width - 18, 40), [size.width]);
  const toY = (index: number) => size.height * (0.24 + index * 0.31);

  const nearest = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    const distance = (index: number) =>
      Math.hypot(
        xs[index] - (event.clientX - box.left),
        toY(COMMITS[index].lane) - (event.clientY - box.top)
      );
    const closest = COMMITS.reduce(
      (best, _, index) => (distance(index) < distance(best) ? index : best),
      0
    );
    setSelected(closest);
  };

  const first = (index: Lane) => xs[COMMITS.findIndex((commit) => commit.lane === index)];
  const last = (index: Lane) => xs[COMMITS.map((commit) => commit.lane).lastIndexOf(index)];

  return (
    <div>
      <div ref={graphRef} className={styles.graph} onPointerMove={nearest}>
        <svg aria-hidden="true">
          <path d={`M0 ${toY(1)} H${size.width}`} />
          <path d={branch(first(0), size.width, toY(0), toY(1), false)} />
          <path d={branch(first(2), last(2), toY(2), toY(1), true)} />
          <line
            x1={xs[selected]}
            x2={xs[selected]}
            y1={0}
            y2={size.height}
            className={styles.head}
          />
          <text x={0} y={toY(0) - 26}>
            {LANES[0]}
          </text>
          <text x={0} y={toY(1) + 30}>
            {LANES[1]}
          </text>
          <text x={0} y={toY(2) + (size.width < 700 ? 30 : 5)}>
            {LANES[2]}
          </text>
        </svg>
        {COMMITS.map((commit, index) => (
          <button
            key={commit.date}
            type="button"
            className={styles.commit}
            style={{ left: xs[index], top: toY(commit.lane) }}
            data-past={index < selected || undefined}
            data-on={index === selected || undefined}
            aria-label={`${monthOf(commit.date)}: ${commit.heading}`}
            onClick={() => setSelected(index)}
            onFocus={() => setSelected(index)}
          >
            <svg viewBox="0 0 9 9" aria-hidden="true">
              <path d={ICON_PATHS[commit.date]} />
            </svg>
          </button>
        ))}
      </div>
      <div className={styles.detail}>
        <div aria-live="polite">
          <time dateTime={date}>
            {monthOf(date)}, {LANES[lane].replace(/^[TDR]/, (letter) => letter.toLowerCase())}
          </time>
          <h3>{heading}</h3>
          <p>{description}</p>
        </div>
        <div className={styles.steps}>
          <button
            type="button"
            className={clsx(kit.button, kit.outline, kit.small)}
            disabled={selected === 0}
            onClick={() => setSelected(selected - 1)}
          >
            Earlier
          </button>
          <button
            type="button"
            className={clsx(kit.button, kit.outline, kit.small)}
            disabled={selected === COMMITS.length - 1}
            onClick={() => setSelected(selected + 1)}
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
};
