import { FC } from "react";
import type { ScratchpadNote } from "lib/scratchpad";
import { Contact } from "./contact";
import { Continua } from "./continua";
import { Experience } from "./experience";
import { Hero } from "./hero";
import { OffDuty } from "./off-duty";
import { Projects } from "./projects";
import { Streaming } from "./streaming";
import { Terminal } from "./terminal";
import styles from "./page.module.css";

export const OpusPage: FC<{ initialScratchpadNotes: ScratchpadNote[] | null }> = ({
  initialScratchpadNotes,
}) => (
  <div className={styles.page}>
    <Hero />
    <Streaming />
    <Continua />
    <Projects />
    <Experience />
    <OffDuty />
    <Terminal initialScratchpadNotes={initialScratchpadNotes} />
    <Contact />
  </div>
);
