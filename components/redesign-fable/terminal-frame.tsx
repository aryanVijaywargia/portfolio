import { CSSProperties, FC, useEffect, useRef } from "react";
import { useTheme } from "next-themes";
import { AchievementProvider } from "components/achievements";
import { InteractiveTerminal } from "components/interactive-terminal";
import type { ScratchpadNote } from "lib/scratchpad";

/* The terminal reads its colours from the v2 token layer. Each token is
   repointed at this page's inks, so the terminal prints in them too. */
const TOKENS = {
  "--v2-bg": "--fb-t-bg",
  "--v2-term": "--fb-t-bg",
  "--v2-surface": "--fb-t-surface",
  "--v2-surface-2": "--fb-t-surface-2",
  "--v2-fg": "--fb-t-fg",
  "--v2-fg-2": "--fb-t-fg-2",
  "--v2-fg-3": "--fb-t-fg-3",
  "--v2-fg-4": "--fb-t-fg-4",
  "--v2-line": "--fb-t-line",
  "--v2-line-2": "--fb-t-line-2",
  "--v2-accent": "--fb-t-accent",
  "--v2-btn-bg": "--fb-t-fg",
  "--v2-btn-fg": "--fb-t-bg",
} as const;

const frameStyle = Object.fromEntries(
  Object.entries(TOKENS).map(([token, source]) => [token, `var(${source})`])
) as CSSProperties;

type TerminalFrameProps = {
  initialScratchpadNotes: ScratchpadNote[] | null;
};

const TerminalFrame: FC<TerminalFrameProps> = ({ initialScratchpadNotes }) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  // Byte, the games and the scratchpad open in a portal on <body>, outside this
  // subtree. The markers and resolved tokens are mirrored there so those layers
  // match; <body> cannot see this page's custom properties, hence the copy.
  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return undefined;

    const { body } = document;
    const computed = getComputedStyle(frame);
    body.setAttribute("data-v2", "");
    body.setAttribute("data-v2-variant", "graphite");
    Object.entries(TOKENS).forEach(([token, source]) => {
      body.style.setProperty(token, computed.getPropertyValue(source).trim());
    });

    return () => {
      body.removeAttribute("data-v2");
      body.removeAttribute("data-v2-variant");
      Object.keys(TOKENS).forEach((token) => body.style.removeProperty(token));
    };
  }, [resolvedTheme]);

  return (
    <AchievementProvider>
      <div
        ref={frameRef}
        id="terminal-section"
        data-v2=""
        data-v2-variant="graphite"
        className="v2-terminal-frame flex flex-col"
        style={frameStyle}
      >
        <InteractiveTerminal language="tsx" initialScratchpadNotes={initialScratchpadNotes} />
      </div>
    </AchievementProvider>
  );
};

export default TerminalFrame;
