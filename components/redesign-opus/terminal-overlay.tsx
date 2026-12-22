import { FC, useEffect, useRef } from "react";
import { InteractiveTerminal, TerminalLaunch } from "components/interactive-terminal";
import type { ScratchpadNote } from "lib/scratchpad";
import styles from "./terminal-overlay.module.css";

type Props = {
  launch: TerminalLaunch;
  initialScratchpadNotes: ScratchpadNote[] | null;
  onClose: () => void;
};

export const TerminalOverlay: FC<Props> = ({ launch, initialScratchpadNotes, onClose }) => {
  const overlayRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Games and Byte open in a portal on <body>, which needs these markers to
  // pick up the terminal's colours.
  useEffect(() => {
    const { body } = document;
    const opener = document.activeElement as HTMLElement | null;
    body.setAttribute("data-v2", "");
    body.setAttribute("data-v2-variant", "graphite");
    closeRef.current?.focus();
    return () => {
      body.removeAttribute("data-v2");
      body.removeAttribute("data-v2-variant");
      opener?.focus({ preventScroll: true });
    };
  }, []);

  // A native listener, because React would also deliver the Escape that closes
  // a game: those live in a portal, outside this element.
  useEffect(() => {
    const overlay = overlayRef.current;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    overlay?.addEventListener("keydown", closeOnEscape);
    return () => overlay?.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <div
      ref={overlayRef}
      className={styles.overlay}
      role="dialog"
      aria-modal="true"
      aria-label="Terminal"
    >
      <button type="button" className={styles.backdrop} onClick={onClose} tabIndex={-1}>
        <span className="sr-only">Close the terminal</span>
      </button>
      <div className={styles.window}>
        <button ref={closeRef} type="button" className={styles.close} onClick={onClose}>
          Back to the page
        </button>
        <div data-v2="" data-v2-variant="graphite" className="v2-terminal-frame flex flex-col">
          <InteractiveTerminal
            key={launch}
            language="tsx"
            launch={launch}
            initialScratchpadNotes={initialScratchpadNotes}
          />
        </div>
      </div>
    </div>
  );
};
