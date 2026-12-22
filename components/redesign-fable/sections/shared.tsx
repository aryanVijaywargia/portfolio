import { useTheme } from "next-themes";
import { FC, MouseEvent, useEffect, useState } from "react";
import { useAchievementActions } from "components/achievements";
import css from "../fable.module.css";

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** In-page links glide unless the visitor asked for less motion. */
export const scrollToId = (id: string) => {
  const target = document.getElementById(id);
  if (!target) return;
  target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
};

export const onAnchorClick = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  scrollToId(id);
  window.history.replaceState(null, "", id === "top" ? window.location.pathname : `#${id}`);
};

type HeadingProps = {
  title: string;
  as?: "h2" | "p";
};

/** A heading whose words are blocks: the ball can land on them and rock them. */
export const Heading: FC<HeadingProps> = ({ title, as: Tag = "h2" }) => (
  <Tag className={css.title} aria-label={title}>
    {title.split(" ").map((word, index) => (
      <span key={index} aria-hidden="true">
        <span className={css.titleWord} data-solid="rock">
          {word}
        </span>{" "}
      </span>
    ))}
  </Tag>
);

export const BallGlyph: FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="10" fill="var(--ball)" stroke="var(--ball-ink)" strokeWidth="1.6" />
    <path
      d="M4.2 6.2c3.6 2.6 3.6 9 0 11.6M19.8 6.2c-3.6 2.6-3.6 9 0 11.6"
      fill="none"
      stroke="var(--ball-seam)"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

export const ArrowGlyph: FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
    <path
      d="M4 12 12 4M5.5 4H12v6.5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

export const ThemeToggle: FC<{ className?: string }> = ({ className }) => {
  const { resolvedTheme, setTheme } = useTheme();
  const { trackAchievementEvent } = useAchievementActions();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = !mounted || resolvedTheme === "dark";

  return (
    <button
      type="button"
      className={className}
      aria-label={isDark ? "Switch to the light theme" : "Switch to the dark theme"}
      title={isDark ? "Lights on" : "Lights off"}
      onClick={() => {
        setTheme(isDark ? "light" : "dark");
        trackAchievementEvent({ type: "hero:theme-toggled" });
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        {isDark
          ? <path
              d="M21 12.8A8.5 8.5 0 1 1 11.2 3 6.6 6.6 0 0 0 21 12.8Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinejoin="round"
            />
          : <>
              <circle cx="12" cy="12" r="4.6" fill="none" stroke="currentColor" strokeWidth="2" />
              <path
                d="M12 2v2.4M12 19.6V22M4.9 4.9l1.7 1.7M17.4 17.4l1.7 1.7M2 12h2.4M19.6 12H22M4.9 19.1l1.7-1.7M17.4 6.6l1.7-1.7"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </>}
      </svg>
    </button>
  );
};
