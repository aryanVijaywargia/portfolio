import Link from "next/link";
import { FC, useEffect, useRef, useState } from "react";
import { DogIcon } from "components/icons/dog-icon";
import { useOpenChatbot } from "components/v2/use-open-chatbot";
import css from "../fable.module.css";
import { usePlay, usePlayStats } from "../play/playground";
import { BallGlyph, onAnchorClick, ThemeToggle } from "./shared";

const NAV = [
  { id: "about", label: "About" },
  { id: "experience", label: "Work" },
  { id: "portfolio", label: "Projects" },
  { id: "ask", label: "Q&A" },
  { id: "contact", label: "Contact" },
] as const;

/* What Byte says the first time each part of the page comes into view. */
const BYTE_ON_SECTION: Record<string, string> = {
  about: "hit the photo pile. the numbers fall over too.",
  experience: "the ball can stand on the bars. I can't.",
  portfolio: "they swing if you hit them.",
  ask: "I reviewed his answers. I have notes.",
  contact: "it sends real mail. I carry it.",
  quiz: "no scrolling up. I'm watching.",
  trophies: "I know where they all are. not telling.",
};

/**
 * The floor. It is fixed to the bottom of the window, Byte stands on it, the
 * ball lands on it, and it doubles as the navigation and the scoreboard. The
 * empty bay is Byte's: he sits in it whenever the page has no clear floor.
 */
export const Dock: FC = () => {
  const play = usePlay();
  const stats = usePlayStats();
  const openChatbot = useOpenChatbot();
  const [active, setActive] = useState<string>("top");
  const [napping, setNapping] = useState(false);
  const spoken = useRef(new Set<string>());

  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>("[data-section]"));
    if (!sections.length || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = (entry.target as HTMLElement).dataset.section ?? "top";
          setActive(id);
          const line = BYTE_ON_SECTION[id];
          if (line && !spoken.current.has(id)) {
            spoken.current.add(id);
            play.say(line, 2400, 0);
          }
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [play]);

  return (
    <nav id="fable-dock" className={css.dock} aria-label="Primary">
      <a
        className={css.dockMark}
        href="#top"
        onClick={onAnchorClick("top")}
        aria-label="Back to the top"
      >
        AV
      </a>
      <ul className={css.dockNav}>
        {NAV.map(({ id, label }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              onClick={onAnchorClick(id)}
              aria-current={active === id ? "true" : undefined}
            >
              {label}
            </a>
          </li>
        ))}
      </ul>

      <span id="fable-kennel" className={css.dockBay} aria-hidden="true" />

      <p className={css.dockScore}>
        <b>{stats.hits}</b> hit, <b>{stats.fetches}</b> fetched
      </p>

      <div className={css.dockTools}>
        <button
          type="button"
          className={css.dockThrow}
          onClick={() => {
            if (napping) {
              setNapping(false);
              play.setStay(false);
            }
            play.lob();
          }}
        >
          <BallGlyph className={css.dockBall} />
          <span>Throw</span>
        </button>
        <button
          type="button"
          className={`${css.dockBtn} ${css.dockChat}`}
          onClick={openChatbot}
          aria-label="Chat with Byte in the terminal"
          title="Chat with Byte"
        >
          <DogIcon className={css.dockIcon} />
        </button>
        <button
          type="button"
          className={css.dockBtn}
          aria-pressed={napping}
          aria-label={napping ? "Wake Byte up" : "Send Byte for a nap"}
          title={napping ? "Wake Byte up" : "Send Byte for a nap"}
          onClick={() => {
            play.setStay(!napping);
            setNapping(!napping);
          }}
        >
          <span className={css.dockZ} aria-hidden="true">
            {napping ? "zz" : "z"}
          </span>
        </button>
        <ThemeToggle className={css.dockBtn} />
        <Link href="/resume?theme=graphite">
          <a className={css.dockResume}>Resume</a>
        </Link>
      </div>
    </nav>
  );
};
