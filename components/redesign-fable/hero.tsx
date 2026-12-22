import Link from "next/link";
import { FC } from "react";
import { ABOUT } from "content/about";
import { HERO } from "content/hero";
import { ExternalLink } from "./marks";
import page from "./page.module.css";
import styles from "./hero.module.css";

const [firstName, lastName] = HERO.name.split(" ");

export const Hero: FC = () => (
  <section id="top" className={page.wrap}>
    <h1 className={styles.name}>
      <span>{firstName}</span> <span>{lastName}</span>
    </h1>

    <div className={styles.intro}>
      <p className={styles.lead}>
        I build backends, side projects, and the occasional experiment. Stack-agnostic: Go one week,
        Python the next, something new after that. The hard part is figuring out what to build; the
        rest is just prompting.
      </p>

      <div className={styles.side}>
        <p>
          Senior Software Engineer at{" "}
          <ExternalLink href="https://www.gep.com/">GEP Worldwide</ExternalLink>, based in India.
          Mostly {HERO.tech.map(({ name }) => name).join(", ")}.
        </p>
        <p className={page.aside}>
          Outside work I am usually travelling, reading non-fiction, swimming, or trying to keep a
          gym routine alive.
        </p>
        <div className={styles.actions}>
          <Link href={HERO.cta1.href}>
            <a className={page.button}>{HERO.cta1.name}</a>
          </Link>
          <a href="#contact" className={page.buttonQuiet}>
            Contact me
          </a>
        </div>
      </div>
    </div>

    <ul className={styles.ledger} aria-label="In figures">
      {ABOUT.stats.map(({ statistic, caption, tooltip }) => (
        <li key={caption} className={styles.row}>
          <span className={styles.figure}>{statistic}</span>
          <span className={styles.caption}>
            {caption === "Experience" ? "Years of experience" : caption}
          </span>
          <span className={`${page.aside} ${styles.note}`}>{tooltip}.</span>
        </li>
      ))}
    </ul>
  </section>
);
