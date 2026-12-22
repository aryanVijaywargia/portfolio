import { FC, useCallback, useRef, useState } from "react";
import { useAchievementActions } from "components/achievements";
import { ABOUT } from "content/about";
import { TIMELINEOBJECT } from "content/timeline";
import css from "../fable.module.css";
import { useBallHit } from "../play/playground";
import { Heading } from "./shared";

/* The heading is the short version, so the dial only has to offer the rest. */
const LENGTHS = [
  { key: "brief", label: "that covers it" },
  { key: "standard", label: "go on" },
  { key: "detailed", label: "overexplain it" },
] as const;

type LengthKey = typeof LENGTHS[number]["key"];

const PHOTO_COUNT = ABOUT.images.length;
const TOSS_MS = 300;

/**
 * Five prints in a pile. Click the pile, or hit it with the ball, and the top
 * one is flicked off and slides back in underneath.
 */
const PhotoStack: FC = () => {
  const ref = useRef<HTMLDivElement>(null);
  const { trackAchievementEvent } = useAchievementActions();
  const [order, setOrder] = useState(() => ABOUT.images.map((_, index) => index));
  const [tossing, setTossing] = useState<number | null>(null);
  const seen = useRef(0);
  const busy = useRef(false);

  const next = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setOrder((current) => {
      setTossing(current[0]);
      return current;
    });
    window.setTimeout(
      () => {
        setOrder((current) => [...current.slice(1), current[0]]);
        setTossing(null);
        busy.current = false;
        seen.current += 1;
        if (seen.current % PHOTO_COUNT === 0)
          trackAchievementEvent({ type: "about:cycle-complete" });
      },
      TOSS_MS
    );
  }, [trackAchievementEvent]);

  useBallHit(ref, next);

  const top = ABOUT.images[order[0]];

  return (
    <figure className={css.photos}>
      <div ref={ref} className={css.photoPile} data-solid="nudge">
        {ABOUT.images.map((image, index) => {
          const depth = order.indexOf(index);
          return (
            <div
              key={index}
              className={css.print}
              data-depth={depth}
              data-toss={tossing === index ? "true" : undefined}
              aria-hidden={depth !== 0}
            >
              <img
                src={`/redesign/fable/photos/aryan-${index + 1}.jpg`}
                srcSet={`/redesign/fable/photos/aryan-${
                  index + 1
                }-s.jpg 520w, /redesign/fable/photos/aryan-${index + 1}.jpg 1000w`}
                sizes="(max-width: 700px) 80vw, 480px"
                alt={image.alt}
                width={1000}
                height={750}
                loading="lazy"
                decoding="async"
                draggable={false}
              />
              <span className={css.printNo} aria-hidden="true">
                {index + 1} of {PHOTO_COUNT}
              </span>
            </div>
          );
        })}
        <button type="button" className={css.photoNext} onClick={next}>
          <span className={css.srOnly}>Next photo</span>
        </button>
      </div>
      <figcaption className={css.photoCaption} aria-live="polite">
        {top.tooltip}
      </figcaption>
    </figure>
  );
};

/** A number that stands on the line until something knocks it over. */
const StatPin: FC<{
  stat: typeof ABOUT.stats[number];
  onPoint: (text: string | null) => void;
}> = ({ stat, onPoint }) => {
  const ref = useRef<HTMLButtonElement>(null);
  useBallHit(ref, () => onPoint(stat.tooltip));

  return (
    <li className={css.stat}>
      <button
        ref={ref}
        type="button"
        className={css.statPin}
        data-solid="pin"
        onMouseEnter={() => onPoint(stat.tooltip)}
        onFocus={() => onPoint(stat.tooltip)}
        onClick={() => onPoint(stat.tooltip)}
        aria-label={`${stat.statistic} ${stat.caption}. ${stat.tooltip}`}
      >
        {stat.statistic}
      </button>
      <span className={css.statCaption} aria-hidden="true">
        {stat.caption}
      </span>
    </li>
  );
};

const Stats: FC = () => {
  const [pointed, setPointed] = useState<string | null>(null);
  return (
    <div className={css.statsBlock}>
      <ul className={css.stats}>
        {ABOUT.stats.map((stat) => (
          <StatPin key={stat.caption} stat={stat} onPoint={setPointed} />
        ))}
      </ul>
      <p className={`${css.hint} ${css.statNote}`} aria-live="polite">
        {pointed ?? "The stats are real, the vibe is performance. Knock one over for its footnote."}
      </p>
    </div>
  );
};

const YEARS = Object.keys(TIMELINEOBJECT).sort() as Array<keyof typeof TIMELINEOBJECT>;

const monthOf = (date: string) =>
  new Date(`${date}T00:00:00`).toLocaleString("en-US", { month: "short" });

/** The years as one long bounce. Pick a year and the ball lands on it. */
const Bounces: FC = () => {
  const { trackAchievementEvent } = useAchievementActions();
  const [year, setYear] = useState(YEARS[YEARS.length - 1]);
  const index = YEARS.indexOf(year);
  const events = [...TIMELINEOBJECT[year]].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className={css.bounces} id="timeline">
      <h3 className={css.bouncesTitle}>Every detour looks intentional in hindsight.</h3>
      <div
        className={css.years}
        role="tablist"
        aria-label="Years"
        style={{ "--years": YEARS.length, "--at": index } as never}
      >
        <span className={css.yearBall} aria-hidden="true">
          <i key={year} />
        </span>
        {YEARS.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={item === year}
            className={css.year}
            onClick={() => {
              setYear(item);
              trackAchievementEvent({ type: "timeline:year-viewed", year: item });
            }}
          >
            <span className={css.yearArc} aria-hidden="true" />
            <span className={css.yearPost} aria-hidden="true" />
            <span className={css.yearText}>{item}</span>
          </button>
        ))}
      </div>
      <ol className={css.events} role="tabpanel" aria-label={`Events in ${year}`}>
        {events.map(({ date, heading, description, Icon }) => (
          <li key={`${date}-${heading}`} className={css.event}>
            <span className={css.eventDate}>
              <Icon className={css.eventIcon} />
              {monthOf(date)} {year}
            </span>
            <h4 className={css.eventTitle}>{heading}</h4>
            <p className={css.eventBody}>{description}</p>
          </li>
        ))}
      </ol>
    </div>
  );
};

export const About: FC = () => {
  const [length, setLength] = useState<LengthKey>("standard");

  return (
    <section id="about" className={css.section} data-section="about">
      <div className={css.aboutGrid}>
        <PhotoStack />

        <div className={css.aboutText}>
          <Heading title="I'm trying my very best." />
          <div
            className={`${css.pick} ${css.aboutDial}`}
            role="radiogroup"
            aria-label="How much do you want to read"
          >
            {LENGTHS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={length === key}
                onClick={() => setLength(key)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className={css.prose}>{length === "brief" ? null : ABOUT.descriptions[length]}</div>
        </div>
      </div>

      <Stats />
      <Bounces />
    </section>
  );
};
