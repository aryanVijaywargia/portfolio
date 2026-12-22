import dynamic from "next/dynamic";
import { FC, useState } from "react";
import { useChatbot } from "components/_stores/chatbot-store";
import type { ScratchpadNote } from "lib/scratchpad";
import page from "./page.module.css";
import styles from "./terminal.module.css";

type Props = { initialScratchpadNotes: ScratchpadNote[] | null };

const TerminalFrame = dynamic<Props>(() => import("./terminal-frame"), {
  ssr: false,
  loading: () => <p role="status">Loading the terminal</p>,
});

export const Terminal: FC<Props> = ({ initialScratchpadNotes }) => {
  const [open, setOpen] = useState(false);
  const requestChatbot = useChatbot((state) => state.requestChatbot);

  return (
    <section className={`${page.wrap} ${styles.section}`}>
      <div className={styles.head}>
        <h2 className={page.h3}>There is still a terminal</h2>
        <div>
          <p>
            It has games, a radio, a scratchpad, and Byte, a dog who answers questions about me.
          </p>
          <div className={styles.actions}>
            {open
              ? null
              : <button type="button" className={page.button} onClick={() => setOpen(true)}>
                  Open the terminal
                </button>}
            <button
              type="button"
              className={page.textButton}
              onClick={() => {
                setOpen(true);
                requestChatbot();
              }}
            >
              Talk to Byte
            </button>
          </div>
        </div>
      </div>
      {open
        ? <div className={styles.frame}>
            <TerminalFrame initialScratchpadNotes={initialScratchpadNotes} />
          </div>
        : null}
    </section>
  );
};
