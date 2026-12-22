import dynamic from "next/dynamic";
import { FC, useState } from "react";
import { useChatbot } from "components/_stores/chatbot-store";
import type { ScratchpadNote } from "lib/scratchpad";
import page from "./page.module.css";
import styles from "./terminal-bay.module.css";

const TerminalFrame = dynamic(() => import("./terminal-frame"), {
  ssr: false,
  loading: () => (
    <p className={page.aside} role="status">
      Loading the terminal.
    </p>
  ),
});

type TerminalBayProps = {
  initialScratchpadNotes: ScratchpadNote[] | null;
};

/**
 * The interactive terminal from the previous site. Its bundle (games, chatbot,
 * framer-motion) is only fetched once the reader asks for it.
 */
export const TerminalBay: FC<TerminalBayProps> = ({ initialScratchpadNotes }) => {
  const [open, setOpen] = useState(false);
  const requestChatbot = useChatbot((state) => state.requestChatbot);

  const openWithByte = () => {
    setOpen(true);
    // The terminal picks the request up from the store once it has mounted.
    requestChatbot();
  };

  return (
    <section id="terminal" className={`${page.wrap} ${page.section}`}>
      <div className={page.sectionHead}>
        <h2 className={page.h2}>The terminal</h2>
        <p className={page.headNote}>Not work. Kept anyway.</p>
      </div>

      <div className={styles.body}>
        <div className={styles.copy}>
          <p>
            The last version of this site opened on a terminal. It still runs: a handful of
            commands, a few games, a radio, a scratchpad, and Byte, a chatbot that answers questions
            about me.
          </p>
          <div className={styles.actions}>
            {open
              ? null
              : <button type="button" className={page.button} onClick={() => setOpen(true)}>
                  Open the terminal
                </button>}
            <button type="button" className={page.buttonQuiet} onClick={openWithByte}>
              Ask Byte
            </button>
          </div>
          {open ? <p className={page.small}>Type help to see what it knows.</p> : null}
        </div>

        <div className={styles.stage} data-open={open || undefined}>
          {open
            ? <TerminalFrame initialScratchpadNotes={initialScratchpadNotes} />
            : <button
                type="button"
                className={styles.placeholder}
                onClick={() => setOpen(true)}
                aria-label="Open the terminal"
              >
                <span aria-hidden="true">aryan@macbook ~ %</span>
                <span className={styles.caret} aria-hidden="true" />
              </button>}
        </div>
      </div>
    </section>
  );
};
