import clsx from "clsx";
import { FC, useEffect, useRef, useState } from "react";
import { TIMELINEOBJECT } from "content/timeline";
import kit from "./kit.module.css";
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
  const { heading, description, date, lane, x } = COMMITS[selected];

  useEffect(() => {
    const graph = graphRef.current;
    if (!graph) return undefined;
    const observer = new ResizeObserver(() =>
      setSize({ width: graph.clientWidth, height: graph.clientHeight })
    );
    observer.observe(graph);
    return () => observer.disconnect();
  }, []);

  const toX = (part: number) => 14 + part * (size.width - 28);
  const toY = (index: number) => size.height * (0.24 + index * 0.31);

  const nearest = (event: React.PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    const distance = (index: number) =>
      Math.hypot(
        toX(COMMITS[index].x) - (event.clientX - box.left),
        toY(COMMITS[index].lane) - (event.clientY - box.top)
      );
    const closest = COMMITS.reduce(
      (best, _, index) => (distance(index) < distance(best) ? index : best),
      0
    );
    setSelected(closest);
  };

  const first = (index: Lane) => toX(COMMITS.find((commit) => commit.lane === index)!.x);
  const last = (index: Lane) =>
    toX([...COMMITS].reverse().find((commit) => commit.lane === index)!.x);

  return (
    <div>
      <div ref={graphRef} className={styles.graph} onPointerMove={nearest}>
        <svg aria-hidden="true">
          <path d={`M0 ${toY(1)} H${size.width}`} />
          <path d={branch(first(0), size.width, toY(0), toY(1), false)} />
          <path d={branch(first(2), last(2), toY(2), toY(1), true)} />
          <line x1={toX(x)} x2={toX(x)} y1={0} y2={size.height} className={styles.head} />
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
            style={{ left: toX(commit.x), top: toY(commit.lane) }}
            data-past={index < selected || undefined}
            data-on={index === selected || undefined}
            aria-label={`${monthOf(commit.date)}: ${commit.heading}`}
            onClick={() => setSelected(index)}
            onFocus={() => setSelected(index)}
          />
        ))}
      </div>
      <div className={styles.detail}>
        <div aria-live="polite">
          <time dateTime={date}>
            {monthOf(date)}, {LANES[lane].toLowerCase()}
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
