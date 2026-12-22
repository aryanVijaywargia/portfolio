import { FACTS } from "content/boring/facts";
import { JOB_TITLES } from "content/boring/jobs";
import type { FactId, MissionId } from "lib/boring/contract";
import { FC } from "react";

import styles from "./game.module.scss";

const JOBS = Object.keys(JOB_TITLES) as MissionId[];

export type JobCard = { id: MissionId; seconds: number | null };

const clockTime = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** Big centred title when a job starts, and the result when it ends. */
export const JobTitle: FC<{ card: JobCard; roundDone: boolean }> = ({ card, roundDone }) => {
  const { id, seconds } = card;
  if (seconds === null) {
    return (
      <div className={styles.jobCard} role="status">
        <span>Job {JOBS.indexOf(id) + 1}</span>
        <strong>{JOB_TITLES[id]}</strong>
      </div>
    );
  }
  return (
    <div className={styles.jobCard} role="status" data-done>
      <span>{roundDone ? "Round complete" : "Job done"}</span>
      <strong>{JOB_TITLES[id]}</strong>
      <span>
        {clockTime(seconds)}
        {roundDone ? ". Pause for Aryan's résumé and links" : ""}
      </span>
    </div>
  );
};

/** What the player has just learnt about Aryan. */
export const FactCard: FC<{ id: FactId }> = ({ id }) => {
  const { plain, quote, origin } = FACTS[id];
  return (
    <aside className={styles.fact} role="status">
      <strong>{plain}</strong>
      <q>{quote}</q>
      {origin ? <cite>{origin}</cite> : null}
    </aside>
  );
};
