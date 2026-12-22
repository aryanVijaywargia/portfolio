import Link from "next/link";
import { FC, ReactNode } from "react";

import styles from "./game/game.module.scss";

type LoadingScreenProps = {
  status: string;
  /** 0 to 1. */
  progress: number;
  children?: ReactNode;
};

/** Rendered on the server too, so the route is never blank while the game downloads. */
export const LoadingScreen: FC<LoadingScreenProps> = ({ status, progress, children }) => (
  <section className={styles.screen}>
    <div className={styles.card}>
      <h1 className={styles.title}>Boring Mode</h1>
      <p>A peaceful drive around Bhopal, by Aryan Vijaywargia.</p>
      <p role="status">{status}</p>
      <div className={styles.progress} aria-hidden="true">
        <i style={{ transform: `scaleX(${progress})` }} />
      </div>
      <ul className={styles.keys}>
        <li>
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> move and drive
        </li>
        <li>
          <kbd>E</kbd> get in or out
        </li>
        <li>
          <kbd>N</kbd> Namaste
        </li>
        <li>
          <kbd>P</kbd> pause
        </li>
      </ul>
      <p>Sound is off until you turn it on. On a phone, use the on-screen pad and buttons.</p>
      <div className={styles.actions}>
        {children}
        <Link href="/boring/dossier">
          <a>Read the text version</a>
        </Link>
        <Link href="/">
          <a>Exit to portfolio</a>
        </Link>
      </div>
    </div>
  </section>
);
