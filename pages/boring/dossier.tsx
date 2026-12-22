import styles from "components/boring/dossier.module.scss";
import { CONTACT } from "content/contact";
import { EXPERIENCE_JOURNEY } from "content/experience";
import { PROJECTS } from "content/projects";
import type { NextPage } from "next";
import { NextSeo } from "next-seo";
import Link from "next/link";

/** The portfolio behind the game as plain HTML, for anyone who can't or won't run WebGL. */
const DossierPage: NextPage & { hasOwnChrome?: boolean } = () => (
  <div className={styles.dossier}>
    <NextSeo
      title="Boring Mode, the text version | Aryan Vijaywargia"
      description="Aryan Vijaywargia's work, projects and contact details as plain text."
    />
    <nav aria-label="Boring Mode">
      <Link href="/boring">
        <a>Play the game</a>
      </Link>
      <Link href="/">
        <a>Back to portfolio</a>
      </Link>
    </nav>
    <h1>{CONTACT.footer.name}</h1>
    <p>{CONTACT.footer.title}</p>

    <h2>Experience and education</h2>
    {EXPERIENCE_JOURNEY.companies.map(({ id, company, role, period, achievements }) => (
      <section key={id}>
        <h3>{company}</h3>
        <p>
          {role}, {period}
        </p>
        <ul>
          {achievements
            .filter(({ hidden }) => !hidden)
            .map((achievement) => (
              <li key={achievement.id}>
                <strong>{achievement.title}.</strong> {achievement.summary}
              </li>
            ))}
        </ul>
      </section>
    ))}

    <h2>Projects</h2>
    {PROJECTS.map(({ name, year, description, repository, url }) => (
      <section key={name}>
        <h3>{name}</h3>
        <p>{description}</p>
        <p>
          {year}. <a href={repository}>{name} code</a>
          {url
            ? <>
                {" "}
                and <a href={url}>{name} website</a>
              </>
            : null}
        </p>
      </section>
    ))}

    <h2>Contact</h2>
    <ul>
      <li>
        <a href={`mailto:${CONTACT.contactInfo.email}`}>{CONTACT.contactInfo.email}</a>
      </li>
      <li>
        <a href={CONTACT.socialLinks.github}>GitHub</a>
      </li>
      <li>
        <a href={CONTACT.socialLinks.linkedin}>LinkedIn</a>
      </li>
      <li>
        <Link href="/resume">
          <a>Résumé</a>
        </Link>
      </li>
    </ul>
  </div>
);

DossierPage.hasOwnChrome = true;

export default DossierPage;
