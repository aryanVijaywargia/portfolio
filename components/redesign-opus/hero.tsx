import { useTheme } from "next-themes";
import { FC, useEffect, useState } from "react";
import styles from "./hero.module.css";
import page from "./page.module.css";

const LINKS = [
  { href: "#work", label: "Work" },
  { href: "#experience", label: "Experience" },
  { href: "#about", label: "About" },
  { href: "#contact", label: "Contact" },
  { href: "/resume", label: "Resume" },
];

const ThemeToggle: FC = () => {
  const { resolvedTheme, setTheme } = useTheme();
  // The stored theme is unknown on the server, so the label waits for mount.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const isDark = !mounted || resolvedTheme === "dark";

  return (
    <button
      type="button"
      className={styles.toggle}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? "Day" : "Night"}
    </button>
  );
};

export const Hero: FC = () => (
  <>
    <header className={styles.hero}>
      <img
        className={styles.photo}
        src="/redesign/opus/fuji-2400.webp"
        srcSet="/redesign/opus/fuji-1400.webp 1400w, /redesign/opus/fuji-2400.webp 2400w"
        sizes="max(100vw, 134vh)"
        width={2400}
        height={1800}
        alt="Aryan from behind, looking out at Mount Fuji and the Chureito Pagoda"
      />
      <h1 className={styles.name}>
        Aryan{" "}
        <span className={styles.surname}>
          Vijaywarg<span className={styles.spire}>i</span>a
        </span>
      </h1>
      {/* The pagoda spire, cut out of the same photo. It stands in front of the
          name, exactly where the last "i" goes. */}
      <img className={styles.photo} src="/redesign/opus/spire.webp" alt="" aria-hidden="true" />

      <nav className={styles.nav} aria-label="Main">
        {LINKS.map(({ href, label }) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
        <ThemeToggle />
      </nav>
    </header>

    <section className={`${page.wrap} ${styles.lead}`}>
      <p className={styles.statement}>
        I’m a senior software engineer at{" "}
        <a href="https://www.gep.com/" target="_blank" rel="noreferrer">
          GEP Worldwide
        </a>
        , where I build the systems that AI agents run on. The hard part is figuring out what to
        build; the rest is just prompting.
      </p>
      <p className={styles.aside}>
        Go one week, Python the next, something new after that. Mostly Go, C#, TypeScript and
        Python. Based in India.
      </p>
    </section>
  </>
);
