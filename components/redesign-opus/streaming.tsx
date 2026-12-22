import { FC, useEffect, useState } from "react";
import { EXPERIENCE_JOURNEY } from "content/experience";
import page from "./page.module.css";
import styles from "./streaming.module.css";

const ANSWER =
  "Three suppliers can deliver by Friday. The cheapest is also the one that was late twice this year, so I would take the second quote and ask for the same price. Want me to draft that email?".split(
    " "
  );

/** Measured on the real system: time to first token before and after streaming. */
const BATCH_MS = 5000;
const FIRST_TOKEN_MS = 500;

const streamedWords = (elapsed: number) =>
  elapsed < FIRST_TOKEN_MS
    ? 0
    : Math.ceil(((elapsed - FIRST_TOKEN_MS) / (BATCH_MS - FIRST_TOKEN_MS)) * ANSWER.length);

const Lane: FC<{ title: string; wait: string; words: number; elapsed: number; until: number }> = ({
  title,
  wait,
  words,
  elapsed,
  until,
}) => (
  <div className={styles.lane}>
    <div className={styles.laneHead}>
      <h3>{title}</h3>
      <p className={styles.wait}>{wait}</p>
    </div>
    <div className={styles.track} aria-hidden="true">
      <span
        className={styles.blank}
        style={{ width: `${(Math.min(elapsed, until) / BATCH_MS) * 100}%` }}
      />
      <span
        className={styles.talking}
        style={{ width: `${(Math.max(0, elapsed - until) / BATCH_MS) * 100}%` }}
      />
    </div>
    {/* Unspoken words keep their space, so the page never jumps. */}
    <p className={styles.answer}>
      {ANSWER.map((word, index) => (
        <span key={index} data-hidden={index >= words || undefined}>
          {word}{" "}
        </span>
      ))}
    </p>
  </div>
);

export const Streaming: FC = () => {
  const [elapsed, setElapsed] = useState(BATCH_MS);
  const [startedAt, setStartedAt] = useState<number | null>(null);

  useEffect(() => {
    if (startedAt === null) return undefined;
    let frame = 0;
    const tick = () => {
      const next = Math.min(performance.now() - startedAt, BATCH_MS);
      setElapsed(next);
      if (next < BATCH_MS) frame = requestAnimationFrame(tick);
      else setStartedAt(null);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [startedAt]);

  const running = startedAt !== null;
  const [runtime] = EXPERIENCE_JOURNEY.companies[0].achievements;

  return (
    <section id="work" className={styles.band}>
      <div className={page.wrap}>
        <div className={styles.head}>
          <h2 className={page.h2}>Agents used to think for five seconds before saying a word</h2>
          <div>
            <p className={page.lede}>
              At GEP I built the layer that streams an agent’s work as it happens. The first word
              now shows up in about half a second.
            </p>
            <button
              type="button"
              className={styles.ask}
              disabled={running}
              onClick={() => setStartedAt(performance.now())}
            >
              {running ? `${(elapsed / 1000).toFixed(1)} seconds` : "Ask both and compare"}
            </button>
          </div>
        </div>

        <div className={styles.lanes}>
          <Lane
            title="Before"
            wait="First word at about 5 s"
            until={BATCH_MS}
            elapsed={elapsed}
            words={elapsed >= BATCH_MS ? ANSWER.length : 0}
          />
          <Lane
            title="After"
            wait="First word at about 500 ms"
            until={FIRST_TOKEN_MS}
            elapsed={elapsed}
            words={streamedWords(elapsed)}
          />
        </div>
        <p className={styles.note}>The timings are real. The suppliers are not.</p>

        <ul className={styles.also}>
          {(runtime.pointers ?? []).slice(1).map((pointer) => (
            <li key={pointer}>{pointer.replace(/ - /g, ", ")}</li>
          ))}
        </ul>
      </div>
    </section>
  );
};
