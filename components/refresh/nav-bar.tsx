import Link from "next/link";
import { FC, useState } from "react";
import { SiGithub } from "@react-icons/all-files/si/SiGithub";
import { DogIcon } from "components/icons/dog-icon";
import { V2Brand } from "components/v2/brand";
import { V2_CONTROL_CLASS } from "components/v2/primitives";
import { V2ThemeToggle } from "components/v2/theme-toggle";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import { V2_NAV } from "content/v2";
import { CursorGroup } from "./cursor-group";
import styles from "./kit.module.css";

const LABELS: Record<string, string> = { portfolio: "Projects" };
const labelFor = (id: string) => LABELS[id] ?? id[0].toUpperCase() + id.slice(1);

type NavBarProps = { onByte?: () => void };

/** Words instead of icons: nothing has to be hovered to find out what it is. */
export const NavBar: FC<NavBarProps> = ({ onByte }) => {
  const [active, setActive] = useState<string>(V2_NAV[0].id);

  return (
    <div className={styles.nav}>
      <V2Brand className="h-10 w-10 text-[rgb(var(--v2-fg))]" />
      <CursorGroup as="nav" label="Sections" active={active} className={styles.navLinks}>
        {(at) =>
          V2_NAV.map(({ id }) => (
            <button
              key={id}
              type="button"
              data-cursor={id}
              data-at={at === id || undefined}
              aria-current={active === id ? "location" : undefined}
              className={styles.item}
              onClick={() => setActive(id)}
            >
              {labelFor(id)}
            </button>
          ))
        }
      </CursorGroup>
      <div className={styles.navTools}>
        <button
          type="button"
          className={V2_CONTROL_CLASS}
          aria-label="Chat with Byte"
          onClick={onByte}
        >
          <DogIcon className="h-5 w-5 text-[rgb(var(--v2-accent))]" />
        </button>
        <V2ThemeToggle />
        <a
          href={SOCIAL_ACCOUNTS.github.href}
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub profile"
          className={V2_CONTROL_CLASS}
        >
          <SiGithub className="h-5 w-5" />
        </a>
        <Link href="/resume">
          <a className={`${styles.button} ${styles.outline} ${styles.small} ml-3`}>Resume</a>
        </Link>
      </div>
    </div>
  );
};
