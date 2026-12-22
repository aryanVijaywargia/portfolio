import clsx from "clsx";
import { useInView } from "framer-motion";
import { FC, useEffect, useRef, useState } from "react";
import styles from "./experience.module.css";
import kit from "./kit.module.css";

const ANSWER =
  "Hello. I am the same answer in both boxes. In one of them you get to watch me think, in the other you get to wonder if I died.";

/** Time to first token before and after the streaming adapter, from content/experience. */
const BEFORE_MS = 5000;
const AFTER_MS = 500;
const TOTAL_MS = BEFORE_MS + 400;

/** Both boxes finish together. Only the wait for the first word is different. */
const streamed = (elapsed: number) => {
  const part = (elapsed - AFTER_MS) / (BEFORE_MS - AFTER_MS);
  return ANSWER.slice(0, Math.max(0, Math.round(part * ANSWER.length)));
};

const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export const LatencyRace: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const [run, setRun] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const finished = elapsed >= TOTAL_MS;

  useEffect(() => {
    if (!inView) return undefined;
    const startedAt = performance.now();
    const timer = window.setInterval(
      () => {
        const now = Math.min(TOTAL_MS, performance.now() - startedAt);
        setElapsed(now);
        if (now === TOTAL_MS) window.clearInterval(timer);
      },
      50
    );
    return () => window.clearInterval(timer);
  }, [inView, run]);

  const lanes = [
    { name: "Before", first: BEFORE_MS, text: elapsed >= BEFORE_MS ? ANSWER : "" },
    { name: "After", first: AFTER_MS, text: streamed(elapsed) },
  ];

  return (
    <div ref={ref} className={styles.race}>
      <div className={styles.raceHead}>
        <span>Waiting for the first word, in real time</span>
        <button
          type="button"
          className={clsx(kit.button, kit.outline, kit.small)}
          disabled={!finished}
          onClick={() => setRun(run + 1)}
        >
          Again
        </button>
      </div>
      <div className={styles.lanes}>
        {lanes.map(({ name, first, text }) => (
          <div key={name}>
            <h5>
              {name} <span>{seconds(Math.min(elapsed, first))}</span>
            </h5>
            <p>
              {text}
              {finished ? null : <i />}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
