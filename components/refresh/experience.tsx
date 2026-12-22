import { FC, useState } from "react";
import { EXPERIENCE_JOURNEY } from "content/experience";
import { COMPANIES_BY_RECENCY } from "lib/experience-timeline";
import { CursorGroup } from "./cursor-group";
import { monthsSince, spell } from "./dates";
import styles from "./experience.module.css";
import kit from "./kit.module.css";
import { LatencyRace } from "./latency-race";

const START = EXPERIENCE_JOURNEY.timelineStart;
const TOTAL = monthsSince(START);

const inWords = (duration: string) => duration.replace("mo", "months").replace("yrs", "years");

/** The gantt and the list below it said the same thing, so now they are one. */
export const Experience: FC = () => {
  const [selectedId, setSelectedId] = useState(COMPANIES_BY_RECENCY[0].id);
  const selected = COMPANIES_BY_RECENCY.find(({ id }) => id === selectedId)!;

  return (
    <div className={styles.layout}>
      <CursorGroup active={selectedId} label="Places I have worked" className={styles.jobs}>
        {(at) =>
          COMPANIES_BY_RECENCY.map(({ id, company, roleShort, duration, live, timeline }) => {
            const months = monthsSince(timeline.start, timeline.end);
            const before = timeline.start === START ? 0 : monthsSince(START, timeline.start);
            return (
              <button
                key={id}
                type="button"
                data-cursor={id}
                data-at={at === id || undefined}
                aria-pressed={selectedId === id}
                className={styles.job}
                onClick={() => setSelectedId(id)}
              >
                <b>{company}</b>
                <span>{live ? spell(months + 1) : inWords(duration)}</span>
                <span>{roleShort}</span>
                <span
                  aria-hidden="true"
                  className={styles.bar}
                  style={{
                    left: `calc(14px + (100% - 28px) * ${before / TOTAL})`,
                    width: `calc((100% - 28px) * ${months / TOTAL})`,
                  }}
                />
              </button>
            );
          })
        }
      </CursorGroup>

      <div className={styles.detail} aria-live="polite">
        <h3>{selected.company}</h3>
        <p className={styles.role}>
          {selected.role.replace(/ · /g, ", ")}. {selected.period.replace(" - ", " to ")}.
        </p>
        {selected.id === "gep-worldwide" ? <LatencyRace /> : null}
        {selected.achievements
          .filter(({ hidden }) => !hidden)
          .map(({ id, title, summary, impact }) => (
            <div key={id} className={styles.work}>
              <h4>{title}</h4>
              <p>
                {summary.replace(/ - /g, ", ")} <strong>{impact.replace(/ · /g, ", ")}.</strong>
              </p>
            </div>
          ))}
        {selected.links
          ? <p className={`${styles.work} ${kit.buttonRow}`}>
              {selected.links.map(({ label, href }) => (
                <a key={href} href={href} target="_blank" rel="noreferrer" className={kit.link}>
                  {label}
                </a>
              ))}
            </p>
          : null}
      </div>
    </div>
  );
};
