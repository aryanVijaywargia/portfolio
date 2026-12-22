import { FC } from "react";
import page from "./page.module.css";

/** Small north-east arrow that follows links leaving the site. */
export const ExternalMark: FC = () => (
  <svg className={page.ext} viewBox="0 0 10 10" fill="none" aria-hidden="true">
    <path d="M1.5 8.5 8.5 1.5M3 1.5h5.5V7" stroke="currentColor" strokeWidth="1.4" />
  </svg>
);

/**
 * A link that leaves the site. The mark is tied to the label's last word so it
 * can never wrap onto a line of its own.
 */
export const ExternalLink: FC<{ href: string; children: string }> = ({ href, children }) => {
  const cut = children.lastIndexOf(" ") + 1;

  return (
    <a href={href} target="_blank" rel="noreferrer" className={page.link}>
      {children.slice(0, cut)}
      <span className={page.nowrap}>
        {children.slice(cut)}
        <ExternalMark />
      </span>
      <span className={page.visuallyHidden}> (opens in a new tab)</span>
    </a>
  );
};
