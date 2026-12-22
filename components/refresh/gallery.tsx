import { FC, ReactNode, useState } from "react";
import { SECTION_MESSAGES } from "components/ambient-messages";
import { V2Header } from "components/v2/sections/header";
import { V2Quiz } from "components/v2/sections/quiz";
import { V2Timeline } from "components/v2/sections/timeline";
import { V2_SECTION_HEADINGS } from "content/v2";
import { Buttons } from "./buttons";
import { CurrentButtons, CurrentHeading, CurrentStats } from "./current";
import { CursorGroup } from "./cursor-group";
import styles from "./gallery.module.css";
import { Heading } from "./heading";
import kit from "./kit.module.css";
import { NavBar } from "./nav-bar";
import { PreviewShell } from "./preview-shell";
import { Quiz } from "./quiz";
import { Stats } from "./stats";
import { Timeline } from "./timeline";

const ABOUT_ASIDES = SECTION_MESSAGES.find(({ selector }) => selector === "#about")!.messages;

type Version = "New" | "Current";

type PieceProps = {
  id: string;
  name: string;
  why: string;
  fresh: ReactNode;
  current: ReactNode;
};

const Piece: FC<PieceProps> = ({ id, name, why, fresh, current }) => {
  const [version, setVersion] = useState<Version>("New");

  return (
    <div id={id} className={styles.piece}>
      <div className={styles.bar}>
        <p>
          <strong>{name}.</strong> {why}
        </p>
        <CursorGroup active={version} label={`Version of ${name}`} className={styles.switch}>
          {(at) =>
            (["New", "Current"] as const).map((option) => (
              <button
                key={option}
                type="button"
                data-cursor={option}
                data-at={at === option || undefined}
                aria-pressed={version === option}
                className={kit.item}
                onClick={() => setVersion(option)}
              >
                {option}
              </button>
            ))
          }
        </CursorGroup>
      </div>
      {version === "New" ? fresh : <div className={styles.current}>{current}</div>}
    </div>
  );
};

const PIECES: PieceProps[] = [
  {
    id: "nav-bar",
    name: "Navigation",
    why: "Words instead of icons you have to hover to decode. The green block is your terminal’s cursor.",
    fresh: <NavBar />,
    current: <V2Header />,
  },
  {
    id: "buttons",
    name: "Buttons and links",
    why: "The cursor waits after the label, then takes over the button. Point at them.",
    fresh: <Buttons />,
    current: <CurrentButtons />,
  },
  {
    id: "heading",
    name: "Section heading",
    why: "The tiny green label is gone. The asides that used to float around the page are typed here.",
    fresh: <Heading title={V2_SECTION_HEADINGS.about} asides={ABOUT_ASIDES} />,
    current: <CurrentHeading />,
  },
  {
    id: "stats",
    name: "Stats",
    why: "“1K+” means nothing until you can see it. Pick a number.",
    fresh: <Stats />,
    current: <CurrentStats />,
  },
  {
    id: "history",
    name: "Timeline",
    why: "Your history as a git graph, with everything visible at once. Move across it.",
    fresh: <Timeline />,
    current: <V2Timeline />,
  },
  {
    id: "questions",
    name: "Quiz",
    why: "Starts on question one and tells you straight away if you were wrong.",
    fresh: <Quiz />,
    current: <V2Quiz />,
  },
];

export const Gallery: FC = () => (
  <PreviewShell
    title="New parts for the site you already have"
    intro="Experience and the project cards have moved to the real page. These are the parts still waiting for a yes or a no, each with a switch to the one that is live now."
  >
    {PIECES.map((piece) => (
      <Piece key={piece.id} {...piece} />
    ))}
  </PreviewShell>
);
