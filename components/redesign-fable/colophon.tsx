import Link from "next/link";
import { FC } from "react";
import { CONTACT } from "content/contact";
import { HERO } from "content/hero";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import { V2_FOOTER } from "content/v2";
import { ExternalLink } from "./marks";
import page from "./page.module.css";
import styles from "./colophon.module.css";

const SOURCE_HREF = "https://github.com/aryanVijaywargia/portfolio";

export const Colophon: FC = () => (
  <footer className={`${page.wrap} ${styles.footer}`}>
    <div className={styles.inner}>
      <p className={styles.who}>
        {CONTACT.footer.name}
        <span>{CONTACT.footer.title}</span>
      </p>

      <ul className={styles.links}>
        {Object.values(SOCIAL_ACCOUNTS).map(({ name, href }) => (
          <li key={name}>
            {href.startsWith("mailto:")
              ? <a href={href} className={page.link}>
                  {name}
                </a>
              : <ExternalLink href={href}>{name}</ExternalLink>}
          </li>
        ))}
        <li>
          <Link href={HERO.cta1.href}>
            <a className={page.link}>{HERO.cta1.name}</a>
          </Link>
        </li>
        <li>
          <ExternalLink href={SOURCE_HREF}>Source</ExternalLink>
        </li>
      </ul>

      <p className={`${page.aside} ${styles.note}`}>
        {V2_FOOTER.note}{" "}
        <Link href={V2_FOOTER.llmsHref}>
          <a className={page.link}>llms.txt</a>
        </Link>
      </p>

      <p className={`${page.small} ${styles.legal}`}>
        © {new Date().getFullYear()} {CONTACT.footer.name}
        <a href="#top" className={page.link}>
          Back to top
        </a>
      </p>
    </div>
  </footer>
);
