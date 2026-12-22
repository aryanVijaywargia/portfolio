import { useInView } from "framer-motion";
import { CSSProperties, FC, useEffect, useRef, useState } from "react";
import { Drawn, Stage } from "./stage";
import styles from "./stage.module.css";
import { Frame } from "./use-canvas";

/* Every number in these scenes comes from content/experience or byte-knowledge. */

/** Milliseconds since `run` last changed, up to `total`. Starts when `ref` is on screen. */
const useClock = (inView: boolean, run: number, total: number) => {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!inView) return undefined;
    const startedAt = performance.now();
    const timer = window.setInterval(
      () => {
        const now = Math.min(total, performance.now() - startedAt);
        setElapsed(now);
        if (now === total) window.clearInterval(timer);
      },
      50
    );
    return () => window.clearInterval(timer);
  }, [inView, run, total]);

  return elapsed;
};

const ANSWER =
  "Hello. I am the same answer in both boxes. In one of them you get to watch me think, in the other you get to wonder if I died.";
const BEFORE_MS = 5000;
const AFTER_MS = 500;

/** Both boxes finish together. Only the wait for the first word is different. */
const streamed = (elapsed: number) => {
  const part = (elapsed - AFTER_MS) / (BEFORE_MS - AFTER_MS);
  return ANSWER.slice(0, Math.max(0, Math.round(part * ANSWER.length)));
};

export const FirstWord: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [run, setRun] = useState(0);
  const elapsed = useClock(inView, run, BEFORE_MS + 400);
  const finished = elapsed >= BEFORE_MS + 400;

  const lanes = [
    { name: "Before", first: BEFORE_MS, text: elapsed >= BEFORE_MS ? ANSWER : "" },
    { name: "After", first: AFTER_MS, text: streamed(elapsed) },
  ];

  return (
    <Stage
      note="Waiting for the first word, in real time."
      action={{ label: "Again", onClick: () => setRun(run + 1), disabled: !finished }}
    >
      <div ref={ref} className={styles.lanes}>
        {lanes.map(({ name, first, text }) => (
          <div key={name}>
            <h4>
              {name} <span>{(Math.min(elapsed, first) / 1000).toFixed(1)} s</span>
            </h4>
            <p>
              {text}
              {finished ? null : <i />}
            </p>
          </div>
        ))}
      </div>
    </Stage>
  );
};

const CALLS = 5;
const HELLO_MS = 200;
const WORK_MS = 50;
const SLOWER = 4;

type Bar = { from: number; length: number; work: boolean };

const range = (count: number) => Array.from({ length: count }, (_, index) => index);

const ONE_HELLO_EACH: Bar[] = range(CALLS).flatMap((call) => {
  const from = call * (HELLO_MS + WORK_MS);
  return [
    { from, length: HELLO_MS, work: false },
    { from: from + HELLO_MS, length: WORK_MS, work: true },
  ];
});
const ONE_HELLO: Bar[] = [
  { from: 0, length: HELLO_MS, work: false },
  ...range(CALLS).map((call) => ({
    from: HELLO_MS + call * WORK_MS,
    length: WORK_MS,
    work: true,
  })),
];
const endOf = (bars: Bar[]) => bars[bars.length - 1].from + bars[bars.length - 1].length;
const SLOWEST = endOf(ONE_HELLO_EACH);

const drawCalls = ({ context, width, height, color, time, calm }: Frame) => {
  const now = calm ? SLOWEST : (time / SLOWER) % (SLOWEST * 1.5);
  const inner = width - 36;
  [
    { name: "Before", bars: ONE_HELLO_EACH },
    { name: "After", bars: ONE_HELLO },
  ].forEach(({ name, bars }, row) => {
    const top = height * (0.2 + row * 0.42);
    context.fillStyle = color("--v2-fg-3");
    context.fillText(name, 18, top - 10);
    context.fillStyle = color("--v2-fg");
    context.textAlign = "right";
    context.fillText(`${Math.round(Math.min(now, endOf(bars)))} ms`, width - 18, top - 10);
    context.textAlign = "left";
    bars.forEach(({ from, length, work }) => {
      const x = 18 + (from / SLOWEST) * inner;
      const full = (length / SLOWEST) * inner - 2;
      const drawn = Math.min(1, Math.max(0, (now - from) / length)) * full;
      context.fillStyle = color(work ? "--v2-accent" : "--v2-fg", 0.09);
      context.fillRect(x, top, full, 44);
      context.fillStyle = work ? color("--v2-accent") : color("--v2-fg", 0.34);
      context.fillRect(x, top, drawn, 44);
    });
  });
};

export const ToolCalls: FC = () => (
  <Drawn
    label="Five tool calls: 1250 milliseconds before, 450 after"
    note="Five tool calls. Grey is saying hello, green is the work. Slowed down 4 times."
    draw={drawCalls}
  />
);

const RUN = ["Read request", "Check budget", "Ask a human", "Place order", "Tell the team"];
const ASK = 2;

export const HumanReview: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [done, setDone] = useState(0);
  const [approved, setApproved] = useState(false);
  const [down, setDown] = useState(false);
  const [restarts, setRestarts] = useState(0);
  const waiting = done === ASK && !approved;
  const finished = done === RUN.length;

  useEffect(() => {
    if (!inView || finished) return undefined;
    const timer = window.setTimeout(
      () => {
        if (!waiting) setDone(done + 1);
        else if (down) {
          setDown(false);
          setRestarts(restarts + 1);
        } else setDown(true);
      },
      waiting ? (down ? 1000 : 2400) : 850
    );
    return () => window.clearTimeout(timer);
  }, [inView, finished, waiting, down, done, restarts]);

  const again = () => {
    setDone(0);
    setApproved(false);
    setRestarts(0);
  };

  const times = restarts === 1 ? "once" : `${restarts} times`;
  let note = "The agent is working.";
  if (finished) {
    note = restarts
      ? `Done. The server restarted ${times} while you decided.`
      : "Done. Quick decision.";
  } else if (down) note = "The server is restarting. Your question is safe.";
  else if (waiting)
    note = restarts ? `Restarted ${times}. Still your turn.` : "Your turn. Take your time.";

  return (
    <Stage
      note={note}
      action={
        finished
          ? { label: "Again", onClick: again }
          : { label: "Approve", onClick: () => setApproved(true), disabled: !waiting || down }
      }
    >
      <div ref={ref} className={styles.run} data-down={down || undefined}>
        {RUN.map((step, index) => (
          <div
            key={step}
            className={styles.step}
            data-state={index < done ? "done" : index === done ? "running" : "waiting"}
          >
            {step}
          </div>
        ))}
      </div>
    </Stage>
  );
};

const SEARCHES = ["laptops", "something to type on", "chair my back will forgive"];
const MISS_MS = 200;
const HIT_MS = 10;
const SEARCH_SLOWER = 10;

export const RepeatSearch: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [asked, setAsked] = useState([1, 0, 0]);
  const [last, setLast] = useState({ search: 0, run: 0 });
  const cost = asked[last.search] > 1 ? HIT_MS : MISS_MS;
  const elapsed = useClock(inView, last.run, cost * SEARCH_SLOWER);

  const ask = (search: number) => {
    setAsked(asked.map((times, index) => times + (index === search ? 1 : 0)));
    setLast({ search, run: last.run + 1 });
  };

  const answer = (search: number) => {
    if (!asked[search]) return "not asked yet";
    if (search === last.search && elapsed < cost * SEARCH_SLOWER) return "thinking";
    return asked[search] > 1 ? "under 10 ms, remembered" : "200 ms, worked out";
  };

  return (
    <Stage note="Click one, then click it again. Slowed down 10 times.">
      <div ref={ref} className={styles.searches}>
        {SEARCHES.map((search, index) => {
          const part = index === last.search ? elapsed / (cost * SEARCH_SLOWER) : 1;
          return (
            <button key={search} type="button" className={styles.search} onClick={() => ask(index)}>
              <b>{search}</b>
              <span>{answer(index)}</span>
              <span
                className={styles.track}
                style={{ "--part": asked[index] ? Math.min(1, part) : 0 } as CSSProperties}
              />
            </button>
          );
        })}
      </div>
    </Stage>
  );
};

const PIPELINES = 171;
const DOMAINS = 28;

/** The same scatter every time, so nothing jumps between frames. */
const scatter = (seed: number) => {
  const value = Math.sin(seed * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const drawPipelines = ({ context, width, height, pointer, color, time, calm }: Frame) => {
  const pitch = (height - 28) / (PIPELINES + DOMAINS - 1);
  const now = calm ? 4000 : time;
  range(PIPELINES).forEach((pipeline) => {
    const domain = Math.floor((pipeline * DOMAINS) / PIPELINES);
    const y = 14 + (pipeline + domain) * pitch;
    const near = pointer.inside && Math.abs(pointer.y - y) < 7 * pitch;
    context.fillStyle = color("--v2-fg", near ? 0.22 : 0.08);
    context.fillRect(18, y, width - 36, pitch * 0.7);
    context.fillStyle = color("--v2-accent", pointer.inside && !near ? 0.3 : 1);
    const speed = 0.05 + scatter(pipeline) * 0.13;
    range(3).forEach((event) => {
      const start = scatter(pipeline * 7 + event * 31) * width * 2;
      const x = ((start + now * speed) % (width * 1.6)) + 18;
      const length = Math.min(10, width - 18 - x);
      if (length > 0) context.fillRect(x, y, length, pitch);
    });
  });
};

export const Pipelines: FC = () => (
  <Drawn
    label="171 pipelines carrying changes from the databases to the search index"
    note="171 lines, one for each pipeline. Databases on the left, search on the right."
    draw={drawPipelines}
  />
);
