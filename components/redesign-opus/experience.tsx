import { FC } from "react";
import { EXPERIENCE_JOURNEY } from "content/experience";
import styles from "./experience.module.css";
import page from "./page.module.css";
import { prose } from "./text";

export const Experience: FC = () => (
  <section id="experience" className={styles.band}>
    <div className={page.wrap}>
      <h2 className={page.h2}>{EXPERIENCE_JOURNEY.heading.replace("'", "’")}</h2>
      <ol className={styles.list}>
        {EXPERIENCE_JOURNEY.companies.map((company) => (
          <li key={company.id} className={styles.place}>
            <div className={styles.who}>
              <h3>{company.company}</h3>
              <p>{company.roleShort}</p>
              <p className={styles.when}>{prose(company.period).replace(", ", " to ")}</p>
              {company.links
                ? <p className={page.links}>
                    {company.links.map((link) => (
                      <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                        {link.label}
                      </a>
                    ))}
                  </p>
                : null}
            </div>
            <div className={styles.work}>
              {company.achievements
                .filter((achievement) => !achievement.hidden)
                .map((achievement) => (
                  <div key={achievement.id}>
                    <h4>{achievement.title}</h4>
                    <p>{prose(achievement.summary)}</p>
                    {achievement.pointers
                      ? <details className={page.details}>
                          <summary>The details</summary>
                          <ul>
                            {achievement.pointers.map((pointer) => (
                              <li key={pointer}>{prose(pointer)}</li>
                            ))}
                          </ul>
                        </details>
                      : null}
                  </div>
                ))}
            </div>
          </li>
        ))}
      </ol>
    </div>
  </section>
);
