import { FC, useState } from "react";
import { useAchievementActions } from "components/achievements";
import { EXPERIENCE_JOURNEY } from "content/experience";
import { barLayoutFor, buildYearMarkers, COMPANIES_BY_RECENCY, DEFAULT_COMPANY_ID, shortYear } from "lib/experience-timeline";
import css from "../fable.module.css";
import { ArrowGlyph, Heading } from "./shared";

const YEAR_MARKERS = buildYearMarkers();

/**
 * The career, drawn to scale and built like a level: every stint is a ledge
 * whose length is its real duration. The ball can land on them. Selecting one
 * opens what happened there.
 */
export const Experience: FC = () => {
  const { trackAchievementEvent } = useAchievementActions();
  const [selectedId, setSelectedId] = useState(DEFAULT_COMPANY_ID);
  const selected =
    COMPANIES_BY_RECENCY.find((company) => company.id === selectedId) ?? COMPANIES_BY_RECENCY[0];
  const achievements = selected.achievements.filter((item) => !item.hidden);

  return (
    <section id="experience" className={css.section} data-section="experience">
      <div className={css.expHead}>
        <Heading title={EXPERIENCE_JOURNEY.heading} />
        <p className={css.hint}>
          Every bar is as long as the job was. The ball can stand on them. Pick one and I&apos;ll
          explain myself.
        </p>
      </div>

      <div className={css.levelPlot} role="tablist" aria-label="Where I have worked and studied">
        <div className={css.levelGrid} aria-hidden="true">
          {YEAR_MARKERS.map(({ year, left }) => (
            <span key={year} style={{ left: `${left}%` }}>
              <i>{shortYear(year)}</i>
            </span>
          ))}
          <span className={css.levelNow} style={{ left: "100%" }}>
            <i>still going</i>
          </span>
        </div>
        {COMPANIES_BY_RECENCY.map((company) => {
          const { left, width } = barLayoutFor(company);
          const isSelected = company.id === selected.id;
          return (
            <div key={company.id} className={css.levelRow}>
              <button
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls="experience-detail"
                className={css.ledge}
                data-kind={company.kind}
                data-solid="static"
                style={{ left: `${left}%`, width: `${width}%` }}
                onClick={() => {
                  setSelectedId(company.id);
                  trackAchievementEvent({ type: "experience:expanded", id: company.id });
                }}
              >
                <span className={css.srOnly}>
                  {company.company}, {company.roleShort}, {company.period}
                </span>
              </button>
              <span
                className={css.ledgeLabel}
                data-side={left > 52 ? "left" : "right"}
                data-on={isSelected ? "true" : undefined}
                style={left > 52 ? { right: `${100 - left}%` } : { left: `${left + width}%` }}
                aria-hidden="true"
              >
                <b>{company.timeline.rowLabel}</b>
                <span>{company.roleShort}</span>
              </span>
            </div>
          );
        })}
      </div>

      <article id="experience-detail" className={css.detail} role="tabpanel" key={selected.id}>
        <div>
          <p className={css.hint}>
            {selected.period}
            {selected.live ? ". Still here." : ` (${selected.duration})`}
          </p>
          <h3 className={css.detailTitle}>{selected.company}</h3>
          <p className={css.detailRole}>{selected.role}</p>
          {selected.links?.length
            ? <p className={css.links}>
                {selected.links.map((link) => (
                  <a key={link.href} href={link.href} target="_blank" rel="noreferrer">
                    {link.label}
                    <ArrowGlyph />
                  </a>
                ))}
              </p>
            : null}
        </div>

        <ul className={css.wins}>
          {achievements.map((item) => (
            <li key={item.id} className={css.win}>
              <p className={css.winImpact}>{item.impact}</p>
              <h4 className={css.winTitle}>{item.title}</h4>
              <p className={css.winBody}>{item.summary}</p>
              {item.pointers?.length
                ? <details className={css.winMore}>
                    <summary>The long version</summary>
                    <ul>
                      {item.pointers.map((pointer) => (
                        <li key={pointer}>{pointer}</li>
                      ))}
                    </ul>
                  </details>
                : null}
              <p className={css.winTech}>{item.technologies.join(", ")}</p>
            </li>
          ))}
        </ul>
      </article>
    </section>
  );
};
