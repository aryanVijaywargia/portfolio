import { FC, useState } from "react";
import { useAchievementActions } from "components/achievements";
import { ABOUT } from "content/about";
import styles from "../page.module.css";
import type { SceneId } from "../use-scenes";

/** Scenes in viewing order, matched to their captions in the About content. */
export const PHOTO_ORDER: { scene: SceneId; image: number }[] = [
  { scene: "nara", image: 3 },
  { scene: "himalaya", image: 4 },
  { scene: "degree", image: 2 },
  { scene: "portrait", image: 0 },
  { scene: "fuji", image: 1 },
];

const LENGTHS = ["brief", "standard", "detailed"] as const;

type Props = { photo: number; onPhoto: (photo: number) => void };

export const About: FC<Props> = ({ photo, onPhoto }) => {
  const [length, setLength] = useState<typeof LENGTHS[number]>("standard");
  const { trackAchievementEvent } = useAchievementActions();
  const { tooltip, alt } = ABOUT.images[PHOTO_ORDER[photo].image];

  const next = () => {
    const index = (photo + 1) % PHOTO_ORDER.length;
    onPhoto(index);
    if (index === 0) trackAchievementEvent({ type: "about:cycle-complete" });
  };

  return (
    <section id="about" className={styles.section}>
      <div className={styles.copy}>
        <h2 className={styles.title}>Hi, I’m the human under the characters</h2>
        <div className={styles.lengths} role="group" aria-label="Length of the introduction">
          {LENGTHS.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={option === length}
              onClick={() => setLength(option)}
            >
              {option}
            </button>
          ))}
        </div>
        <div className={styles.prose}>{ABOUT.descriptions[length]}</div>
        <dl className={styles.stats}>
          {ABOUT.stats.map(({ statistic, caption, tooltip: note }) => (
            <div key={caption} title={note}>
              <dt>{caption === "Experience" ? "Years" : caption}</dt>
              <dd>{statistic}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className={styles.caption}>
        <p>
          <span className="sr-only">{alt}. </span>
          {tooltip}
        </p>
        <button type="button" className={styles.button} onClick={next}>
          Next photo
        </button>
      </div>
    </section>
  );
};
