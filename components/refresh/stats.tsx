import { useInView, useReducedMotion } from "framer-motion";
import { useTheme } from "next-themes";
import { FC, useEffect, useRef, useState } from "react";
import { ABOUT } from "content/about";
import { CursorGroup } from "./cursor-group";
import { monthsSince } from "./dates";
import styles from "./stats.module.css";

/** Commits on default branches, the figure behind the "1K+" in content/about. */
const COMMITS = 1875;
const MERGED = 200;
const MONTHS = monthsSince("2023-06-01");

const [years, commits, merged, coffees] = ABOUT.stats;

const VIEWS = [
  {
    id: "commits",
    value: commits.statistic,
    label: "commits",
    note: `One square is one commit, ${COMMITS.toLocaleString("en")} in all. Point at one.`,
    lit: (index: number) => (index < COMMITS ? 1 : 0),
  },
  {
    id: "merged",
    value: merged.statistic,
    label: "pull requests merged",
    note: "Merged pull requests, at the same scale. Quality not pictured.",
    lit: (index: number) => (index < MERGED ? 1 : 0),
  },
  {
    id: "years",
    value: years.statistic,
    label: "years of being paid for it",
    note: `${MONTHS} months of full-time work, one square each. It looked longer from the inside.`,
    lit: (index: number) => (index < MONTHS ? 1 : 0),
  },
  {
    id: "coffees",
    value: coffees.statistic,
    label: "coffees",
    note: "The one metric I refuse to track honestly.",
    lit: (index: number, time: number) =>
      0.12 + 0.88 * Math.max(0, Math.sin(index * 0.13 - time * 2.6 + Math.sin(index * 0.7))),
  },
] as const;

type Field = { columns: number; rows: number; pitch: number; width: number; height: number };

const layout = (width: number): Field => {
  const pitch = width < 700 ? 7 : 12;
  const columns = Math.floor(width / pitch);
  const rows = Math.ceil(COMMITS / columns);
  return { columns, rows, pitch, width, height: rows * pitch };
};

const channel = (style: CSSStyleDeclaration, name: string) =>
  style
    .getPropertyValue(name)
    .trim()
    .split(/[\s/]+/)
    .slice(0, 3)
    .join(" ");

export const Stats: FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cells = useRef(new Float32Array(0));
  const inView = useInView(canvasRef);
  const calm = useReducedMotion();
  const { resolvedTheme } = useTheme();
  const [viewIndex, setViewIndex] = useState(0);
  const [pointed, setPointed] = useState<number | null>(null);
  const view = VIEWS[viewIndex];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !inView) return undefined;
    const context = canvas.getContext("2d")!;
    const style = getComputedStyle(canvas);
    const accent = channel(style, "--v2-accent");
    const ink = channel(style, "--v2-fg");
    let frame = 0;
    let field = layout(canvas.clientWidth);
    const startedAt = performance.now();

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      field = layout(canvas.clientWidth);
      canvas.width = field.width * ratio;
      canvas.height = field.height * ratio;
      canvas.style.height = `${field.height}px`;
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (cells.current.length !== field.columns * field.rows) {
        cells.current = new Float32Array(field.columns * field.rows);
      }
    };

    const draw = (now: number) => {
      const time = (now - startedAt) / 1000;
      const { columns, pitch } = field;
      const size = pitch - (pitch > 8 ? 3 : 2);
      const moving = !calm && (view.id === "coffees" || time < 2.2);
      context.clearRect(0, 0, field.width, field.height);
      cells.current.forEach((value, index) => {
        const column = index % columns;
        const goal = view.lit(index, calm ? 1 : time);
        // Squares change from left to right, as if something is reading them.
        const ready = calm || time * columns * 1.4 > column;
        const next = ready ? value + (goal - value) * (calm ? 1 : 0.18) : value;
        cells.current[index] = next;
        const isPointed = index === pointed;
        context.fillStyle = isPointed
          ? `rgb(${ink})`
          : next > 0.04
          ? `rgb(${accent} / ${0.1 + next * 0.62})`
          : `rgb(${ink} / 0.08)`;
        context.fillRect(column * pitch, Math.floor(index / columns) * pitch, size, size);
      });
      if (moving) frame = requestAnimationFrame(draw);
    };

    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      resize();
      frame = requestAnimationFrame(draw);
    });
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [view, inView, calm, resolvedTheme, pointed]);

  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const { columns, pitch } = layout(box.width);
    const column = Math.min(columns - 1, Math.floor((event.clientX - box.left) / pitch));
    const index = Math.floor((event.clientY - box.top) / pitch) * columns + column;
    setPointed(view.id === "commits" && index >= 0 && index < COMMITS ? index : null);
  };

  return (
    <div>
      <CursorGroup active={view.id} label="Numbers" className={styles.tabs}>
        {(at) =>
          VIEWS.map(({ id, value, label }, index) => (
            <button
              key={id}
              type="button"
              data-cursor={id}
              data-at={at === id || undefined}
              aria-pressed={view.id === id}
              className={styles.tab}
              onClick={() => {
                setPointed(null);
                setViewIndex(index);
              }}
            >
              <b>{value}</b>
              {label}
            </button>
          ))
        }
      </CursorGroup>
      <canvas
        ref={canvasRef}
        className={styles.field}
        style={{ marginTop: 20 }}
        aria-hidden="true"
        onPointerMove={point}
        onPointerLeave={() => setPointed(null)}
      />
      <p className={styles.note}>
        {pointed === null
          ? view.note
          : `Commit number ${(pointed + 1).toLocaleString("en")}. The message was probably “fix”.`}
      </p>
    </div>
  );
};
