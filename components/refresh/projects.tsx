import { FC, useState } from "react";
import { PROJECTS } from "content/projects";
import { CursorGroup } from "./cursor-group";
import kit from "./kit.module.css";
import { BrainDemo, EngineDemo, ForexDemo, QuakeDemo } from "./project-demos";
import styles from "./projects.module.css";

const CARDS: Record<string, { Demo: FC; title?: string; line: string }> = {
  "Herdr Brain": {
    Demo: BrainDemo,
    line: "One coding agent learns something the hard way. The others get to skip that part, once you approve it.",
  },
  Continua: {
    Demo: EngineDemo,
    line: "An engine that lets AI agents crash halfway through and carry on as if nothing happened.",
  },
  "Earthquake Precursor Detection - ISRO-NESAC": {
    Demo: QuakeDemo,
    title: "Earthquake precursors, at ISRO-NESAC",
    line: "Looking for hints of an earthquake in the ionosphere, with LSTMs. Yes, up there.",
  },
  "Forex Trading Recommendation System": {
    Demo: ForexDemo,
    title: "Forex recommendations from tweets",
    line: "It reads finance Twitter so you don’t have to. F1 score of 0.62, so please don’t bet the house.",
  },
};

const ALL = "All";
const FILTERS = [ALL, ...new Set(PROJECTS.flatMap(({ type }) => type))];

/** Each card runs a small, honest version of the project instead of its logo. */
export const Projects: FC = () => {
  const [filter, setFilter] = useState(ALL);
  const shown = PROJECTS.filter(({ type }) => filter === ALL || type.includes(filter));

  return (
    <div>
      <CursorGroup active={filter} label="Kind of project" className={styles.filters}>
        {(at) =>
          FILTERS.map((name) => (
            <button
              key={name}
              type="button"
              data-cursor={name}
              data-at={at === name || undefined}
              aria-pressed={filter === name}
              className={kit.item}
              onClick={() => setFilter(name)}
            >
              {name}
            </button>
          ))
        }
      </CursorGroup>
      <div className={styles.grid}>
        {shown.map(({ name, tech, year, url, repository, links }) => {
          const { Demo, title = name, line } = CARDS[name];
          const targets = [
            ...(url ? [{ label: "Site", href: url }] : []),
            { label: "Code", href: repository },
            ...(links ?? []),
          ];
          return (
            <article key={name} className={styles.card}>
              <div className={styles.demo}>
                <Demo />
              </div>
              <h3>{title}</h3>
              <p>{line}</p>
              <div className={styles.foot}>
                <span>
                  {year}, {tech.map((item) => item.name).join(", ")}
                </span>
                <span className={styles.targets}>
                  {targets.map(({ label, href }) => (
                    <a key={href} href={href} target="_blank" rel="noreferrer" className={kit.link}>
                      {label}
                    </a>
                  ))}
                </span>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
