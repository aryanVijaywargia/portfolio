import { FC } from "react";
import { EXPERIENCE_JOURNEY } from "content/experience";
import styles from "../page.module.css";
import list from "./list.module.css";

const { companies, heading } = EXPERIENCE_JOURNEY;
const plain = (text: string) => text.replace(/ - /g, ", ");

type Props = { active: number; onActive: (index: number) => void };

export const Experience: FC<Props> = ({ active, onActive }) => (
  <section id="experience" className={styles.section}>
    <div className={styles.copy}>
      <h2 className={styles.title}>{heading}</h2>
      <ul className={list.list}>
        {companies.map((company, index) => (
          <li key={company.id} data-open={index === active || undefined}>
            <button
              type="button"
              className={list.row}
              aria-expanded={index === active}
              onClick={() => onActive(index)}
            >
              <span>{company.company}</span>
              <small>{company.period.replace(" - ", " to ")}</small>
            </button>
            {index === active
              ? <div className={list.body}>
                  <p className={list.role}>{company.roleShort}</p>
                  {company.achievements
                    .filter((achievement) => !achievement.hidden)
                    .map((achievement) => (
                      <p key={achievement.id}>
                        <strong>{achievement.title}.</strong> {plain(achievement.summary)}{" "}
                        <em>{achievement.impact.replace(/ · /g, ", ")}.</em>
                      </p>
                    ))}
                </div>
              : null}
          </li>
        ))}
      </ul>
    </div>
  </section>
);
