import { FC } from "react";
import { EXPERIENCE_JOURNEY } from "content/experience";
import type { ExperienceCompany } from "content/experience";
import { V2_SECTION_HEADINGS } from "content/v2";
import { Chronology } from "./chronology";
import { parseFigures, typeset } from "./figures";
import { ExternalLink } from "./marks";
import page from "./page.module.css";
import styles from "./experience.module.css";

const { companies, timelineStart, timelineEnd } = EXPERIENCE_JOURNEY;

const scaleStart = Date.parse(timelineStart);
const scaleSpan = Date.parse(timelineEnd) - scaleStart;
const percent = (date: string) => ((Date.parse(date) - scaleStart) / scaleSpan) * 100;

const firstYear = new Date(timelineStart).getFullYear() + 1;
const lastYear = new Date(timelineEnd).getFullYear();
const years = Array.from({ length: lastYear - firstYear + 1 }, (_, index) => firstYear + index);

/** Every engagement drawn to scale on one shared axis. */
const Spans: FC = () => (
  <div className={styles.spans}>
    <div className={styles.axis} aria-hidden="true">
      {years.map((year) => (
        <span key={year} style={{ left: `${percent(`${year}-01-01`)}%` }}>
          {year}
        </span>
      ))}
    </div>
    <ul className={styles.spanList}>
      {companies.map(({ id, kind, live, period, timeline }) => {
        const left = percent(timeline.start);
        const width = percent(timeline.end ?? timelineEnd) - left;
        return (
          <li key={id} className={styles.spanRow}>
            <a href={`#${id}`} className={styles.spanLabel}>
              {timeline.rowLabel}
              <span className={page.visuallyHidden}>, {period}</span>
            </a>
            <span className={styles.track} aria-hidden="true">
              <span
                className={styles.bar}
                data-kind={kind}
                data-live={live || undefined}
                style={{ left: `${left}%`, width: `${width}%` }}
              />
            </span>
          </li>
        );
      })}
    </ul>
  </div>
);

const Company: FC<{ company: ExperienceCompany }> = ({ company }) => {
  const [title, ...detail] = company.role.split(" · ");

  return (
    <article id={company.id} className={styles.company}>
      <header className={styles.companyHead}>
        <h3 className={styles.companyName}>{company.company}</h3>
        <p className={styles.role}>{title}</p>
        <p className={page.small}>
          {company.period}
          {company.live ? null : <span className={styles.duration}>{company.duration}</span>}
        </p>
        {detail.length > 0 ? <p className={page.small}>{detail.join(", ")}</p> : null}
        {company.links?.length
          ? <p className={`${page.small} ${styles.links}`}>
              {company.links.map(({ label, href }) => (
                <ExternalLink key={href} href={href}>
                  {label}
                </ExternalLink>
              ))}
            </p>
          : null}
      </header>

      <ul className={styles.entries}>
        {company.achievements
          .filter(({ hidden }) => !hidden)
          .map((achievement) => (
            <li key={achievement.id} className={styles.entry}>
              <dl className={styles.figures}>
                {parseFigures(achievement.impact).map(({ value, label }) => (
                  <div key={label} className={styles.figureRow}>
                    {value ? <dd className={styles.value}>{value}</dd> : null}
                    <dt className={value ? styles.unit : `${page.aside} ${styles.unitOnly}`}>
                      {label}
                    </dt>
                  </div>
                ))}
              </dl>
              <div className={styles.entryBody}>
                <h4 className={styles.entryTitle}>{achievement.title}</h4>
                <p className={styles.summary}>{achievement.summary}</p>
                {achievement.pointers?.length
                  ? <ul className={styles.pointers}>
                      {achievement.pointers.map((pointer) => (
                        <li key={pointer}>{pointer}</li>
                      ))}
                    </ul>
                  : null}
                <p className={page.small}>{achievement.technologies.join(", ")}</p>
              </div>
            </li>
          ))}
      </ul>
    </article>
  );
};

export const Experience: FC = () => (
  <section id="experience" className={`${page.wrap} ${page.section}`}>
    <div className={page.sectionHead}>
      <h2 className={page.h2}>{typeset(V2_SECTION_HEADINGS.experience)}</h2>
      <p className={page.headNote}>Bars are drawn in proportion to actual duration.</p>
    </div>

    <Spans />

    {companies.map((company) => (
      <Company key={company.id} company={company} />
    ))}

    <Chronology />
  </section>
);
