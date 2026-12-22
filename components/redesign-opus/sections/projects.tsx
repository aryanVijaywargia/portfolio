import { FC } from "react";
import { PROJECTS } from "content/projects";
import styles from "../page.module.css";
import type { SceneId } from "../use-scenes";
import list from "./list.module.css";

const SCENES: Record<string, { scene: SceneId; note: string }> = {
  "Herdr Brain": { scene: "brain", note: "Agents on the outside, shared memory in the middle." },
  "Earthquake Precursor Detection - ISRO-NESAC": {
    scene: "quake",
    note: "You are the earthquake. Shake the pointer.",
  },
  "Forex Trading Recommendation System": {
    scene: "forex",
    note: "Prices made up on the spot. Not financial advice.",
  },
};

export const PROJECT_LIST = PROJECTS.filter(({ name }) => SCENES[name]).map((project) => ({
  ...project,
  ...SCENES[project.name],
}));

type Props = { active: number; onActive: (index: number) => void };

export const Projects: FC<Props> = ({ active, onActive }) => (
  <section id="projects" className={styles.section}>
    <div className={styles.copy}>
      <h2 className={styles.title}>The demo works. Please don’t poke it</h2>
      <ul className={list.list}>
        {PROJECT_LIST.map((project, index) => (
          <li key={project.name} data-open={index === active || undefined}>
            <button
              type="button"
              className={list.row}
              aria-expanded={index === active}
              onClick={() => onActive(index)}
            >
              <span>{project.name.replace(" - ", ", ")}</span>
              <small>{project.year}</small>
            </button>
            {index === active
              ? <div className={list.body}>
                  {project.content}
                  <p>
                    <a href={project.repository} target="_blank" rel="noreferrer">
                      Source
                    </a>
                    {project.links?.map((link) => (
                      <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                        {link.label}
                      </a>
                    ))}
                  </p>
                </div>
              : null}
          </li>
        ))}
      </ul>
    </div>
    <div className={styles.caption}>
      <p>{PROJECT_LIST[active].note}</p>
    </div>
  </section>
);
