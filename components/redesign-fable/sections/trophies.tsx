import { FC, useState } from "react";
import { useAchievements } from "components/achievements";
import { ACHIEVEMENT_ORDER, ACHIEVEMENTS } from "components/achievements/achievementsList";
import type { AchievementId } from "components/achievements/achievementsList";
import { V2_FOOTER } from "content/v2";
import css from "../fable.module.css";
import { usePlayStats } from "../play/playground";
import { Heading } from "./shared";

const Cup: FC = () => (
  <svg viewBox="0 0 48 56" aria-hidden="true">
    <path
      d="M12 4h24v14a12 12 0 0 1-24 0V4ZM12 8H4v4a8 8 0 0 0 8 8M36 8h8v4a8 8 0 0 1-8 8M24 30v10M14 50h20M17 50v-5h14v5"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinejoin="round"
      strokeLinecap="round"
    />
  </svg>
);

/**
 * The trophy shelf and the sign-off. Trophies are the site's existing hidden
 * achievements; the ones not found yet stand there as blanks with a hint.
 */
export const Trophies: FC = () => {
  const { unlockedIds, resetAchievements } = useAchievements();
  const stats = usePlayStats();
  const [focus, setFocus] = useState<AchievementId | null>(null);
  const unlocked = new Set(unlockedIds);
  const shown = focus ? ACHIEVEMENTS[focus] : null;
  const shownUnlocked = focus ? unlocked.has(focus) : false;

  return (
    <section id="trophies" className={css.section} data-section="trophies">
      <div className={css.shelfGrid}>
        <div>
          <h2
            className={css.shelfTitle}
            aria-label={`${unlocked.size} of ${ACHIEVEMENT_ORDER.length} trophies found`}
          >
            <b aria-hidden="true">
              {unlocked.size}/{ACHIEVEMENT_ORDER.length}
            </b>
            <span aria-hidden="true">trophies found. The rest are hiding in plain sight.</span>
          </h2>
          {unlocked.size > 0
            ? <button type="button" className={css.shelfReset} onClick={resetAchievements}>
                Put them all back
              </button>
            : null}
        </div>

        <div>
          <ul className={css.shelf}>
            {ACHIEVEMENT_ORDER.map((id) => {
              const got = unlocked.has(id);
              return (
                <li key={id}>
                  <button
                    type="button"
                    className={css.trophy}
                    data-solid="pin"
                    data-got={got ? "true" : undefined}
                    onMouseEnter={() => setFocus(id)}
                    onFocus={() => setFocus(id)}
                    onClick={() => setFocus(id)}
                    aria-label={
                      got
                        ? `${ACHIEVEMENTS[id].title}. ${ACHIEVEMENTS[id].description}`
                        : `Locked trophy. Hint: ${ACHIEVEMENTS[id].hint}`
                    }
                  >
                    {got ? <Cup /> : <span aria-hidden="true">?</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <p className={`${css.hint} ${css.shelfNote}`} aria-live="polite">
            {shown
              ? <>
                  <b>{shownUnlocked ? shown.title : "Locked."}</b>
                  {shownUnlocked ? shown.description : shown.hint}
                </>
              : "Point at a blank for a hint. Byte knows where they all are and is no help."}
          </p>
        </div>
      </div>

      <div className={css.signoff} role="contentinfo">
        <Heading as="p" title="That's the page. The ball is still yours." />
        <dl className={css.tally}>
          <div>
            <dt>things hit</dt>
            <dd>{stats.hits}</dd>
          </div>
          <div>
            <dt>throws</dt>
            <dd>{stats.throws}</dd>
          </div>
          <div>
            <dt>fetched</dt>
            <dd>{stats.fetches}</dd>
          </div>
          <div>
            <dt>pets given</dt>
            <dd>{stats.pets}</dd>
          </div>
        </dl>
        <p className={css.signoffNote}>
          {V2_FOOTER.note} <a href={V2_FOOTER.llmsHref}>llms.txt</a>
          <span>Aryan Vijaywargia, senior software engineer, India</span>
        </p>
      </div>
    </section>
  );
};
