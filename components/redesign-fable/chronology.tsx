import { FC } from "react";
import { TIMELINEOBJECT } from "content/timeline";
import page from "./page.module.css";
import styles from "./chronology.module.css";

const years = Object.entries(TIMELINEOBJECT).sort(([a], [b]) => Number(b) - Number(a));

/** The year-by-year list, kept folded so the section stays about the work. */
export const Chronology: FC = () => (
  <details className={styles.details}>
    <summary className={styles.summary}>
      <span className={styles.marker} aria-hidden="true" />
      The same years, one line at a time
    </summary>
    <dl className={styles.list}>
      {years.map(([year, events]) => (
        <div key={year} className={styles.year}>
          <dt className={styles.yearLabel}>{year}</dt>
          <dd className={styles.events}>
            <ul>
              {[...events]
                .sort((a, b) => b.date.localeCompare(a.date))
                .map(({ date, heading, description }) => (
                  <li key={`${date}-${heading}`} className={styles.event}>
                    <span className={styles.heading}>{heading}</span>
                    <span className={page.small}>{description}</span>
                  </li>
                ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  </details>
);
