import { FC, ReactNode } from "react";
import { V2Projects } from "components/v2/sections/projects";
import { BrainDemo, EngineDemo, ForexDemo, QuakeDemo } from "./project-demos";
import styles from "./projects.module.css";

const cover = (Demo: FC) => (
  <div className={styles.demo}>
    <Demo />
  </div>
);

const COVERS: Record<string, ReactNode> = {
  "Herdr Brain": cover(BrainDemo),
  Continua: cover(EngineDemo),
  "Earthquake Precursor Detection - ISRO-NESAC": cover(QuakeDemo),
  "Forex Trading Recommendation System": cover(ForexDemo),
};

/** The live cards, untouched, with a small running version of each project as the cover. */
export const Projects: FC = () => <V2Projects covers={COVERS} />;
