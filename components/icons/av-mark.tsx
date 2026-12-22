import { FC } from "react";

type AvMarkProps = {
  className?: string;
  /** Any CSS colour. Fills the V; the A takes the surrounding text colour. */
  accent: string;
};

/** The AV initials. The same shapes are used in public/logo.svg and the favicons. */
export const AvMark: FC<AvMarkProps> = ({ className = "h-10 w-10", accent }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 64 64"
    className={`${className} transition-transform duration-300 group-hover/brand:-translate-y-0.5`}
  >
    <path
      d="M2.75 49L15.25 15L24.25 15L36.75 49L27.05 49L19.75 27.5L12.45 49Z"
      fill="currentColor"
    />
    <path d="M61.25 15L48.75 49L39.75 49L27.25 15L36.95 15L44.25 36.5L51.55 15Z" fill={accent} />
  </svg>
);
