import { FC } from "react";
import { PROJECTS } from "content/projects";
import { V2_SECTION_HEADINGS } from "content/v2";
import { ExternalLink } from "./marks";
import { typeset } from "./figures";
import page from "./page.module.css";
import chronology from "./chronology.module.css";
import styles from "./projects.module.css";

type Project = typeof PROJECTS[number];

const projectLinks = (project: Project) => [
  ...(project.url ? [{ label: "Website", href: project.url }] : []),
  ...(project.repository ? [{ label: "Repository", href: project.repository }] : []),
  ...(("links" in project && project.links) || []),
];

export const Projects: FC = () => (
  <section id="portfolio" className={`${page.wrap} ${page.section}`}>
    <div className={page.sectionHead}>
      <h2 className={page.h2}>{typeset(V2_SECTION_HEADINGS.portfolio)}</h2>
    </div>

    <ul className={styles.list}>
      {PROJECTS.map((project) => (
        <li key={project.name} className={styles.project}>
          <div className={styles.title}>
            <p className={styles.year}>{project.year}</p>
            <h3 className={styles.name}>{project.name}</h3>
            <p className={page.small}>{project.type.join(", ")}</p>
          </div>

          <div className={styles.body}>
            <p className={styles.description}>{project.description}</p>
            <details className={styles.details}>
              <summary className={`${chronology.summary} ${styles.summary}`}>
                <span className={chronology.marker} aria-hidden="true" />
                How it works
              </summary>
              <div className={styles.more}>{project.content}</div>
            </details>
          </div>

          <div className={styles.meta}>
            <p className={page.small}>{project.tech.map(({ name }) => name).join(", ")}</p>
            <ul className={styles.links}>
              {projectLinks(project).map(({ label, href }) => (
                <li key={href}>
                  <ExternalLink href={href}>{label}</ExternalLink>
                </li>
              ))}
            </ul>
          </div>
        </li>
      ))}
    </ul>
  </section>
);
