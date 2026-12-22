import { FC, ReactNode } from "react";
import { ContactLinter } from "./contact-linter";
import { ContactPrompt } from "./contact-prompt";
import { ContactSentence } from "./contact-sentence";
import styles from "./gallery.module.css";
import { PreviewShell } from "./preview-shell";

const Idea: FC<{ id: string; name: string; why: string; children: ReactNode }> = ({
  id,
  name,
  why,
  children,
}) => (
  <div id={id} className={styles.piece}>
    <div className={styles.bar}>
      <p>
        <strong>{name}.</strong> {why}
      </p>
    </div>
    {children}
  </div>
);

export const ContactIdeas: FC = () => (
  <PreviewShell
    title="Three ways to contact me, on a laptop"
    intro="Working sketches, so type in them. Nothing is sent from this page. The phone version stays as it is."
  >
    <Idea
      id="linter"
      name="The editor that reads your message"
      why="Still a code editor, but it checks what you write as you write it. Try “quick call”."
    >
      <ContactLinter />
    </Idea>
    <Idea
      id="sentence"
      name="The sentence"
      why="Your phone version, grown up. Pick one from each side and the email writes itself."
    >
      <ContactSentence />
    </Idea>
    <Idea
      id="prompt"
      name="One question at a time"
      why="No form to look at. It asks, you answer, press Enter."
    >
      <ContactPrompt />
    </Idea>
  </PreviewShell>
);
