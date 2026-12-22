import { FC, useEffect, useRef } from "react";
import { PROJECTS } from "content/projects";
import styles from "./continua.module.css";
import page from "./page.module.css";
import { statusLine, STEPS, stepState, useCrashRun } from "./use-crash-run";

const continua = PROJECTS.find((project) => project.name === "Continua")!;

const STATE_LABEL = {
  waiting: "",
  running: "Running",
  done: "Done",
  lost: "Lost",
  saved: "In the log",
};

export const Continua: FC = () => {
  const { run, start, kill } = useCrashRun();
  const stepsRef = useRef<HTMLOListElement>(null);

  // The first run starts itself once it is on screen, so there is something to kill.
  useEffect(() => {
    const steps = stepsRef.current;
    if (!steps || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        start();
        observer.disconnect();
      },
      { threshold: 0.8 }
    );
    observer.observe(steps);
    return () => observer.disconnect();
  }, [start]);

  const inactive = run.phase === "idle" || run.phase === "finished";

  return (
    <section className={`${page.wrap} ${page.section}`}>
      <div className={styles.head}>
        <h2 className={page.h2}>Continua keeps the run alive when the worker dies</h2>
        <div>
          <p className={page.lede}>
            My own durable execution engine for AI agents, in Go and Postgres. Every finished step
            goes into a log, so a new worker picks up where the last one fell over.
          </p>
          <p className={page.links}>
            <a href={continua.url} target="_blank" rel="noreferrer">
              continua.in
            </a>
            <a href={continua.repository} target="_blank" rel="noreferrer">
              Source
            </a>
          </p>
        </div>
      </div>

      <ol ref={stepsRef} className={styles.steps}>
        {STEPS.map((step, index) => {
          const state = stepState(run, index);
          return (
            <li key={step} className={styles.step} data-state={state}>
              <span className={styles.bar} aria-hidden="true" />
              <span className={styles.stepName}>{step}</span>
              <span className={styles.stepState}>{STATE_LABEL[state]}</span>
            </li>
          );
        })}
      </ol>

      <div className={styles.controls}>
        <button
          type="button"
          className={inactive ? page.button : styles.kill}
          onClick={inactive ? start : kill}
          disabled={run.phase === "crashed" || run.phase === "replaying"}
        >
          {run.phase === "idle" ? "Start a run" : inactive ? "Run it again" : "Kill the worker"}
        </button>
        <p role="status">{statusLine(run)}</p>
      </div>

      <details className={page.details}>
        <summary>How it works</summary>
        <div className={styles.how}>{continua.content}</div>
      </details>
    </section>
  );
};
