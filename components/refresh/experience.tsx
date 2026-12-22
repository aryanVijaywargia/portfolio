import clsx from "clsx";
import { FC, useId, useState } from "react";
import { EXPERIENCE_JOURNEY, ExperienceCompany } from "content/experience";
import { COMPANIES_BY_RECENCY } from "lib/experience-timeline";
import { CursorGroup } from "./cursor-group";
import { monthsSince, spell } from "./dates";
import styles from "./experience.module.css";
import { SCENES } from "./experience-scenes";
import kit from "./kit.module.css";

const START = EXPERIENCE_JOURNEY.timelineStart;
const TOTAL = monthsSince(START);

const inWords = (duration: string) => duration.replace("mo", "months").replace("yrs", "years");

type StoryProps = { company: ExperienceCompany; open: boolean; onToggle: () => void };

/** One job: a picture of what the work did, a sentence, and the full account on request. */
const Story: FC<StoryProps> = ({ company, open, onToggle }) => {
  const detailId = useId();
  const scenes = SCENES[company.id];
  const [name, setName] = useState(scenes[0].name);
  const { Picture, line, achievement, pointer } = scenes.find((scene) => scene.name === name)!;
  const { title, summary, pointers, technologies, impact } = company.achievements.find(
    ({ id }) => id === achievement
  )!;
  const account = pointer === undefined ? [summary, ...(pointers ?? [])] : [pointers![pointer]];

  return (
    <div className={styles.detail}>
      <h3>{company.company}</h3>
      <p className={styles.role}>
        {company.role.replace(/ · /g, ", ")}. {company.period.replace(" - ", " to ")}.
      </p>
      {scenes.length > 1
        ? <CursorGroup active={name} label={`Work at ${company.company}`} className={styles.scenes}>
            {(at) =>
              scenes.map((scene) => (
                <button
                  key={scene.name}
                  type="button"
                  data-cursor={scene.name}
                  data-at={at === scene.name || undefined}
                  aria-pressed={name === scene.name}
                  className={kit.item}
                  onClick={() => setName(scene.name)}
                >
                  {scene.name}
                </button>
              ))
            }
          </CursorGroup>
        : null}
      <div className={styles.picture}>
        <Picture key={name} />
      </div>
      <p className={styles.line}>{line}</p>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={detailId}
        className={clsx(kit.button, kit.outline, kit.small)}
        onClick={onToggle}
      >
        {open ? "Close the details" : "Read exactly what I did"}
      </button>
      <div id={detailId} hidden={!open} className={styles.account}>
        <h4>{title}</h4>
        {account.map((text) => (
          <p key={text}>{text.replace(/ - /g, ", ")}</p>
        ))}
        {pointer === undefined ? <p>Result: {impact.replace(/ · /g, ", ")}.</p> : null}
        {company.kind === "education"
          ? null
          : <p className={styles.role}>Built with {technologies.join(", ")}.</p>}
        {company.links
          ? <p className={kit.buttonRow}>
              {company.links.map(({ label, href }) => (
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

/** The gantt and the list below it said the same thing, so now they are one. */
export const Experience: FC = () => {
  const [selectedId, setSelectedId] = useState(COMPANIES_BY_RECENCY[0].id);
  const [open, setOpen] = useState(false);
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

      {/* Someone who opened the details once is reading, so they stay open. */}
      <Story key={selectedId} company={selected} open={open} onToggle={() => setOpen(!open)} />
    </div>
  );
};
