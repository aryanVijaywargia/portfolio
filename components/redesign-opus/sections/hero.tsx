import { FC } from "react";
import styles from "../page.module.css";

export const Hero: FC = () => (
  <section id="top" className={styles.hero}>
    {/* The visible name is drawn by the character field. */}
    <h1 className={styles.heroName}>Aryan Vijaywargia</h1>
    <div className={styles.heroCard}>
      <p className={styles.heroText}>
        Senior software engineer at{" "}
        <a href="https://www.gep.com/" target="_blank" rel="noreferrer">
          GEP Worldwide
        </a>
        . I teach AI agents to survive a restart. On weekends I do the same thing for free and call
        it a side project.
      </p>
      <p className={styles.heroHint}>Move around. Click things. Type anything.</p>
    </div>
  </section>
);
