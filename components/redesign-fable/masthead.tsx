import Link from "next/link";
import { FC } from "react";
import { HERO } from "content/hero";
import { V2_NAV } from "content/v2";
import page from "./page.module.css";
import styles from "./masthead.module.css";
import { ThemeToggle } from "./theme-toggle";

const capitalise = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

export const Masthead: FC = () => (
  <header className={styles.bar}>
    <div className={`${page.wrap} ${styles.inner}`}>
      <a href="#top" className={styles.name}>
        {HERO.name}
      </a>
      <nav aria-label="Sections" className={styles.nav}>
        {V2_NAV.map(({ id, label }) => (
          <a key={id} href={`#${id}`} className={styles.navLink}>
            {capitalise(label)}
          </a>
        ))}
        <Link href={HERO.cta1.href}>
          <a className={styles.navLink}>{HERO.cta1.name}</a>
        </Link>
      </nav>
      <ThemeToggle />
    </div>
  </header>
);
