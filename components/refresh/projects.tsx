import { FC, ReactNode } from "react";
import { V2Projects } from "components/v2/sections/projects";
import { BrainDemo, EngineDemo, ForexDemo, QuakeDemo } from "./project-demos";
import styles from "./projects.module.css";

const framed = (Demo: FC) => (
  <div className={styles.demo}>
    <Demo />
  </div>
);

const DEMOS: Record<string, ReactNode> = {
  "Herdr Brain": framed(BrainDemo),
  Continua: framed(EngineDemo),
  "Earthquake Precursor Detection - ISRO-NESAC": framed(QuakeDemo),
  "Forex Trading Recommendation System": framed(ForexDemo),
};

/** The live cards, untouched, whose covers turn into a small running version of the project when pointed at. */
export const Projects: FC = () => <V2Projects demos={DEMOS} />;
