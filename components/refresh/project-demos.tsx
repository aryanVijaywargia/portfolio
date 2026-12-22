import clsx from "clsx";
import { useInView } from "framer-motion";
import { FC, ReactNode, useEffect, useRef, useState } from "react";
import kit from "./kit.module.css";
import styles from "./projects.module.css";
import { useCanvas } from "./use-canvas";

const LESSONS = ["Use pnpm, not npm.", "Tests need Postgres.", "Leave legacy/ alone."];

const BrainDemo: FC = () => {
  const [learned, setLearned] = useState(2);
  const [approved, setApproved] = useState(1);
  const waiting = learned > approved;
  const full = approved === LESSONS.length;

  const act = () => {
    if (waiting) setApproved(learned);
    else if (full) {
      setLearned(1);
      setApproved(0);
    } else setLearned(learned + 1);
  };

  return (
    <div className={styles.brain}>
      <div className={styles.agent}>
        <b>Claude Code</b>
        {LESSONS.slice(0, learned).map((lesson) => (
          <div key={lesson} className={styles.lesson}>
            {lesson}
          </div>
        ))}
      </div>
      <div className={styles.agent} aria-live="polite">
        <b>Codex, later</b>
        {approved === 0 ? <div>Knows nothing yet</div> : null}
        {LESSONS.slice(0, approved).map((lesson) => (
          <div key={lesson} className={styles.lesson}>
            {lesson}
          </div>
        ))}
      </div>
      <div className={styles.review}>
        <span>{waiting ? "Share this one?" : full ? "That’s all of them." : "Shared."}</span>
        <button type="button" className={clsx(kit.button, kit.small)} onClick={act}>
          {waiting ? "Approve" : full ? "Start over" : "Learn another"}
        </button>
      </div>
    </div>
  );
};

const STEPS = ["Read ticket", "Search docs", "Call model", "Draft reply", "Ask human", "Send"];
const STEP_MS = 900;
const RECOVER_MS = 1100;

const EngineDemo: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [done, setDone] = useState(0);
  const [worker, setWorker] = useState(1);
  const [dead, setDead] = useState(false);
  const finished = done === STEPS.length;

  useEffect(() => {
    if (!inView || finished) return undefined;
    const timer = window.setTimeout(
      () => {
        if (dead) {
          setDead(false);
          setWorker(worker + 1);
        } else setDone(done + 1);
      },
      dead ? RECOVER_MS : STEP_MS
    );
    return () => window.clearTimeout(timer);
  }, [inView, finished, dead, done, worker]);

  const act = () => {
    if (!finished) {
      setDead(true);
      return;
    }
    setDone(0);
    setWorker(1);
  };

  const kills = worker - 1;
  const status = dead
    ? `Worker ${worker} is dead. ${done} steps are safe.`
    : finished
    ? kills
      ? `Done. You killed ${kills}, nothing ran twice.`
      : "Done. You could have killed it."
    : `Worker ${worker} is on it.`;

  const stateOf = (index: number) => {
    if (index < done) return "done";
    if (index > done) return "waiting";
    return dead ? "lost" : "running";
  };

  return (
    <div ref={ref} className={styles.engine}>
      <div className={styles.steps}>
        {STEPS.map((step, index) => (
          <div key={step} className={styles.step} data-state={stateOf(index)}>
            {step}
          </div>
        ))}
      </div>
      <div className={styles.review}>
        <span role="status">{status}</span>
        <button type="button" className={clsx(kit.button, kit.small)} disabled={dead} onClick={act}>
          {finished ? "Run again" : "Kill it"}
        </button>
      </div>
    </div>
  );
};

const QuakeDemo: FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const trace = useRef<number[]>([]);
  const step = useRef(0);

  useCanvas(ref, ({ context, width, height, pointer, color }) => {
    const middle = height * 0.46;
    const force = Math.min(1, pointer.speed / 260);
    const limit = Math.ceil(width / 2);
    // The first frame fills the paper, so the pen never starts on a blank.
    const add = trace.current.length < limit ? limit : 2;
    for (let i = 0; i < add; i += 1) {
      step.current += 1;
      const t = step.current;
      const hum = Math.sin(t * 0.21) * 2.4 + Math.sin(t * 0.57) * 1.6;
      const shake = Math.sin(t * 1.7) * Math.sin(t * 0.43 + 1) * force * height * 0.42;
      trace.current.push(hum + shake);
    }
    trace.current = trace.current.slice(-limit);

    context.strokeStyle = color("--v2-fg", 0.09);
    context.beginPath();
    for (let x = width - ((step.current * 2) % 48); x > 0; x -= 48) {
      context.moveTo(x, 0);
      context.lineTo(x, height);
    }
    context.stroke();

    context.strokeStyle = color("--v2-hue-clay-text");
    context.lineWidth = 2;
    context.beginPath();
    trace.current.forEach((value, index) => context.lineTo(index * 2, middle + value));
    context.stroke();
  });

  return (
    <>
      <canvas ref={ref} aria-label="A seismograph that reacts to your pointer" role="img" />
      <span className={styles.hint}>You are the earthquake. Shake it.</span>
    </>
  );
};

type Candle = { open: number; close: number; high: number; low: number };

const ForexDemo: FC = () => {
  const ref = useRef<HTMLCanvasElement>(null);
  const candles = useRef<Candle[]>([]);
  const ticks = useRef(0);

  useCanvas(ref, ({ context, width, height, pointer, color }) => {
    const pitch = 14;
    const count = Math.floor(width / pitch);
    const mood = pointer.inside ? 1 - (pointer.y / height) * 2 : 0;
    const list = candles.current;
    const last = list[list.length - 1];

    const grow = (candle: Candle, pull: number) => {
      const close = Math.min(
        0.92,
        Math.max(0.08, candle.close + (Math.random() - 0.5) * 0.03 + pull)
      );
      Object.assign(candle, {
        close,
        high: Math.max(candle.high, close),
        low: Math.min(candle.low, close),
      });
    };
    const open = (at: number) => list.push({ open: at, close: at, high: at, low: at });

    while (list.length < count) {
      open(list[list.length - 1]?.close ?? 0.5);
      for (let i = 0; i < 12; i += 1) grow(list[list.length - 1], 0);
    }
    ticks.current += 1;
    if (last && ticks.current % 3 === 0) grow(list[list.length - 1], mood * 0.012);
    if (ticks.current % 36 === 0) open(list[list.length - 1].close);
    candles.current = list.slice(-count);

    const toY = (value: number) => (1 - value) * (height - 50) + 8;
    candles.current.forEach((candle, index) => {
      const x = index * pitch + 6;
      const up = candle.close >= candle.open;
      context.fillStyle = color(up ? "--v2-hue-sage-text" : "--v2-fg", up ? 1 : 0.32);
      context.fillRect(x + 3.5, toY(candle.high), 1, toY(candle.low) - toY(candle.high));
      const top = toY(Math.max(candle.open, candle.close));
      context.fillRect(x, top, 8, Math.max(2, Math.abs(toY(candle.open) - toY(candle.close))));
    });
  });

  return (
    <>
      <canvas ref={ref} aria-label="A made-up price chart that follows your mood" role="img" />
      <span className={styles.hint}>Point high to be bullish. Fake prices.</span>
    </>
  );
};

const framed = (Demo: FC) => (
  <div className={kit.kit}>
    <div className={styles.demo}>
      <Demo />
    </div>
  </div>
);

/** A small running version of each project, sized to sit over its card's cover. */
export const PROJECT_DEMOS: Record<string, ReactNode> = {
  "Herdr Brain": framed(BrainDemo),
  Continua: framed(EngineDemo),
  "Earthquake Precursor Detection - ISRO-NESAC": framed(QuakeDemo),
  "Forex Trading Recommendation System": framed(ForexDemo),
};
