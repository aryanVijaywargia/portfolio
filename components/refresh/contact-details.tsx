import { FC } from "react";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import { CopyEmail } from "./buttons";
import styles from "./contact.module.css";
import kit from "./kit.module.css";

/** For people who would rather not fill in anything. */
export const ContactDetails: FC = () => (
  <div className={styles.details}>
    <CopyEmail />
    <a href={SOCIAL_ACCOUNTS.linkedin.href} target="_blank" rel="noreferrer" className={kit.link}>
      LinkedIn
    </a>
    <a href={SOCIAL_ACCOUNTS.github.href} target="_blank" rel="noreferrer" className={kit.link}>
      GitHub
    </a>
    <span className={styles.place}>In India, open to work</span>
  </div>
);
