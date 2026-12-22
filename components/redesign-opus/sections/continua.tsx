import { FC, useEffect, useRef } from "react";
import { PROJECTS } from "content/projects";
import styles from "../page.module.css";
import { STEPS, statusLine, stepState } from "../use-crash-run";
import type { Run } from "../use-crash-run";
import crash from "./continua.module.css";

const continua = PROJECTS.find((project) => project.name === "Continua")!;
const LABELS = { waiting: "", running: "running", done: "done", lost: "lost", saved: "in the log" };

type Props = { run: Run; start: () => void; kill: () => void; active: boolean };

export const Continua: FC<Props> = ({ run, start, kill, active }) => {
  const started = useRef(false);
  const stopped = run.phase === "idle" || run.phase === "finished";

  // The first run starts itself, so there is something to kill on arrival.
  useEffect(() => {
    if (!active || started.current) return;
    started.current = true;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) start();
  }, [active, start]);

  return (
    <section id="continua" className={`${styles.section} ${crash.section}`}>
      <ol className={crash.steps}>
        {STEPS.map((step, index) => {
          const state = stepState(run, index);
          return (
            <li key={step} data-state={state}>
              {step} <span>{LABELS[state]}</span>
            </li>
          );
        })}
      </ol>
      <div className={crash.panel}>
        <button
          type="button"
          className={crash.kill}
          data-stopped={stopped || undefined}
          onClick={stopped ? start : kill}
          disabled={run.phase === "crashed" || run.phase === "replaying"}
        >
          {run.phase === "idle" ? "Start a run" : stopped ? "Run it again" : "Kill the worker"}
        </button>
        <div>
          <h2 className={styles.title}>Continua survives this</h2>
          <p role="status" className={crash.status}>
            {statusLine(run)}
          </p>
        </div>
        <p className={crash.about}>
          My durable execution engine for AI agents, in Go and Postgres. Every finished step goes
          into a log, so a new worker picks up where the dead one stopped.{" "}
          <a href={continua.url} target="_blank" rel="noreferrer">
            continua.in
          </a>{" "}
          <a href={continua.repository} target="_blank" rel="noreferrer">
            Source
          </a>
        </p>
      </div>
    </section>
  );
};
