import { FC, useEffect } from "react";
import { AchievementProvider } from "components/achievements";
import { InteractiveTerminal } from "components/interactive-terminal";
import type { ScratchpadNote } from "lib/scratchpad";

const TerminalFrame: FC<{ initialScratchpadNotes: ScratchpadNote[] | null }> = ({
  initialScratchpadNotes,
}) => {
  // Byte and the games open in a portal on <body>, which needs the same
  // markers to pick up the terminal's colours.
  useEffect(() => {
    const { body } = document;
    body.setAttribute("data-v2", "");
    body.setAttribute("data-v2-variant", "graphite");
    return () => {
      body.removeAttribute("data-v2");
      body.removeAttribute("data-v2-variant");
    };
  }, []);

  return (
    <AchievementProvider>
      <div
        id="terminal-section"
        data-v2=""
        data-v2-variant="graphite"
        className="v2-terminal-frame flex flex-col"
      >
        <InteractiveTerminal language="tsx" initialScratchpadNotes={initialScratchpadNotes} />
      </div>
    </AchievementProvider>
  );
};

export default TerminalFrame;
