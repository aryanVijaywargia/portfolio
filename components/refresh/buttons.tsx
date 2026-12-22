import Link from "next/link";
import { FC, useEffect, useState } from "react";
import { CONTACT } from "content/contact";
import styles from "./kit.module.css";

const { email } = CONTACT.contactInfo;

export const CopyEmail: FC = () => {
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!note) return undefined;
    const timer = window.setTimeout(() => setNote(""), 2200);
    return () => window.clearTimeout(timer);
  }, [note]);

  const copy = () =>
    navigator.clipboard.writeText(email).then(
      () => setNote("Copied. Now you have to write."),
      () => setNote("Your browser said no. Select it by hand?")
    );

  return (
    <span className={styles.buttonRow}>
      <button type="button" className={styles.link} onClick={copy}>
        {email}
      </button>
      <span role="status">{note}</span>
    </span>
  );
};

export const Buttons: FC = () => (
  <div className={styles.buttonRow}>
    <Link href="/resume">
      <a className={styles.button}>Resume</a>
    </Link>
    <a href={`mailto:${email}`} className={`${styles.button} ${styles.outline}`}>
      Contact me
    </a>
    <CopyEmail />
  </div>
);
