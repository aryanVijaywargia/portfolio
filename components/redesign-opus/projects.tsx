import { FC } from "react";
import { PROJECTS } from "content/projects";
import page from "./page.module.css";
import styles from "./projects.module.css";
import { prose } from "./text";

const OTHERS = PROJECTS.filter((project) => project.name !== "Continua");

export const Projects: FC = () => (
  <section className={`${page.wrap} ${styles.section}`}>
    <h2 className={page.h2}>Also built</h2>
    <ul className={styles.list}>
      {OTHERS.map(({ name, year, description, content, tech, repository, links }) => (
        <li key={name} className={styles.project}>
          <h3>{prose(name)}</h3>
          <div>
            <p className={page.lede}>{prose(description)}</p>
            <details className={page.details}>
              <summary>How it works</summary>
              {content}
            </details>
          </div>
          <div className={styles.meta}>
            <p>
              {year}, {tech.map((item) => item.name).join(" and ")}
            </p>
            <p className={page.links}>
              <a href={repository} target="_blank" rel="noreferrer">
                Source
              </a>
              {links?.map((link) => (
                <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                  {link.label}
                </a>
              ))}
            </p>
          </div>
        </li>
      ))}
    </ul>
  </section>
);
