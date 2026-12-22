import { FC, useMemo, useRef, useState } from "react";
import { useAchievementActions } from "components/achievements";
import { PROJECTS } from "content/projects";
import css from "../fable.module.css";
import { useBallHit } from "../play/playground";
import { ArrowGlyph, Heading } from "./shared";

type Project = typeof PROJECTS[number];

const FILTERS = ["All", ...Array.from(new Set(PROJECTS.flatMap((project) => project.type)))];
const TILTS = [-2.6, 1.8, -1.2, 2.4];

const linksFor = (project: Project) => {
  const links: Array<{ label: string; href: string }> = [];
  if (project.url) links.push({ label: "Visit the site", href: project.url });
  if (project.repository) links.push({ label: "Repository", href: project.repository });
  (("links" in project && project.links) || []).forEach((link) => links.push(link));
  return links;
};

const ProjectLinks: FC<{ project: Project }> = ({ project }) => {
  const { trackAchievementEvent } = useAchievementActions();
  return (
    <p className={css.links}>
      {linksFor(project).map((link) => (
        <a
          key={link.href}
          href={link.href}
          target="_blank"
          rel="noreferrer"
          onClick={() => trackAchievementEvent({ type: "portfolio:link-opened" })}
        >
          {link.label}
          <ArrowGlyph />
        </a>
      ))}
    </p>
  );
};

const HangingCard: FC<{
  project: Project;
  index: number;
  selected: boolean;
  onSelect: () => void;
}> = ({ project, index, selected, onSelect }) => {
  const ref = useRef<HTMLDivElement>(null);
  useBallHit(ref, (deliberate) => deliberate && onSelect());

  return (
    <li className={css.hang}>
      <span className={css.pin} aria-hidden="true" />
      <div
        ref={ref}
        className={css.card}
        data-solid="swing"
        data-on={selected ? "true" : undefined}
        style={{ "--tilt": `${TILTS[index % TILTS.length]}deg` } as never}
      >
        <button
          type="button"
          className={css.cardHit}
          aria-expanded={selected}
          aria-controls={`case-${index}`}
          onClick={onSelect}
        >
          <img
            className={css.cardArt}
            src={project.featuredImage}
            alt=""
            width={400}
            height={200}
            loading="lazy"
            decoding="async"
            draggable={false}
          />
          <span className={css.cardYear}>{project.year}</span>
          <span className={css.cardName}>{project.name}</span>
          <span className={css.cardBlurb}>{project.description}</span>
        </button>
        <ul className={css.cardTech} aria-label="Built with">
          {project.tech.map(({ name, Icon }) => (
            <li key={name} title={name}>
              <Icon className={css.techIcon} />
              <span>{name}</span>
            </li>
          ))}
        </ul>
        <div className={css.cardCase} id={`case-${index}`} hidden={!selected}>
          <div className={css.caseBody}>{project.content}</div>
          <ProjectLinks project={project} />
        </div>
      </div>
    </li>
  );
};

/**
 * Four cards hung from pins. They swing when something hits them, and the
 * one you pick opens on the bench underneath.
 */
export const Projects: FC = () => {
  const { trackAchievementEvent } = useAchievementActions();
  const [filter, setFilter] = useState("All");
  const [selectedName, setSelectedName] = useState(PROJECTS[0].name);

  const visible = useMemo(
    () => PROJECTS.filter((project) => filter === "All" || project.type.includes(filter)),
    [filter]
  );
  const selected = visible.find((project) => project.name === selectedName) ?? visible[0];

  return (
    <div className={css.band}>
      <section id="portfolio" className={css.section} data-section="portfolio">
        <div className={css.projHead}>
          <Heading title="Every readme is more confident than the repo." />
          <div className={css.pick} role="group" aria-label="Filter projects">
            {FILTERS.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={filter === item}
                onClick={() => {
                  setFilter(item);
                  if (item !== "All")
                    trackAchievementEvent({ type: "portfolio:filter-used", filter: item });
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className={css.railLine} aria-hidden="true" />
        <ul className={css.hangers} data-count={visible.length}>
          {visible.map((project) => (
            <HangingCard
              key={project.name}
              project={project}
              index={PROJECTS.indexOf(project)}
              selected={project.name === selected.name}
              onSelect={() => setSelectedName(project.name)}
            />
          ))}
        </ul>

        <article
          className={css.bench}
          key={selected.name}
          aria-label={`${selected.name}, in detail`}
        >
          <div>
            <p className={css.hint}>
              {selected.year}, {selected.type.join(", ")}
            </p>
            <h3 className={css.benchTitle}>{selected.name}</h3>
            <ProjectLinks project={selected} />
          </div>
          <div className={css.caseBody}>{selected.content}</div>
        </article>
      </section>
    </div>
  );
};
