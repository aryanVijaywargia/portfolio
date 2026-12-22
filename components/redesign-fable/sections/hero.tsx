import Link from "next/link";
import { FC, Fragment, KeyboardEvent, useRef } from "react";
import { SiGithub } from "@react-icons/all-files/si/SiGithub";
import { SiLinkedin } from "@react-icons/all-files/si/SiLinkedin";
import { useAchievementActions } from "components/achievements";
import { InteractiveTerminal } from "components/interactive-terminal";
import { useRoleCycle } from "components/v2/use-role-cycle";
import { SOCIAL_ACCOUNTS } from "content/social-accounts";
import { V2_HERO } from "content/v2";
import type { ScratchpadNote } from "lib/scratchpad";
import css from "../fable.module.css";
import type { ByteCommand } from "../play/engine";
import { useBallHit, usePlay } from "../play/playground";
import { onAnchorClick, prefersReducedMotion, ThemeToggle } from "./shared";

const FIRST = "ARYAN";
const LAST = "VIJAYWARGIA";

/* Words Byte answers to when they are typed into the terminal. They never
   reach the shell, so `help` stays honest about what the shell itself does. */
const BYTE_COMMANDS: Record<string, ByteCommand> = {
  fetch: "fetch",
  sit: "sit",
  stay: "sit",
  speak: "speak",
  bark: "speak",
  woof: "speak",
  zoomies: "zoomies",
  zoom: "zoomies",
  moon: "moon",
  earth: "earth",
  treat: "treat",
  "good boy": "goodboy",
  goodboy: "goodboy",
  "good dog": "goodboy",
  nap: "nap",
  sleep: "nap",
  ball: "ball",
  throw: "ball",
  byte: "byte",
};

const BYTE_TRICKS = ["fetch", "sit", "speak", "zoomies", "moon"] as const;

/* ...and what he mutters when the shell gets a command of its own. */
const BYTE_ASIDES: Record<string, string> = {
  help: "he left my commands out of that list. try `fetch`.",
  skills: "mine are fetch, sit, and judging.",
  secret: "I saw nothing.",
  sudo: "bold.",
  game: "I only know one game.",
  chatbot: "that's me in there. long story.",
  radio: "play something with a squeak in it.",
  whoami: "you're the one with the ball.",
  whois: "the guy who feeds me. allegedly.",
  clear: "tidy.",
  achievements: "there's a shelf for those at the bottom.",
  typetest: "no thumbs. I'll watch.",
  scratchpad: "I signed it once. with a paw.",
};

const Letter: FC<{ char: string; index: number }> = ({ char, index }) => (
  <span className={css.letter} data-solid="rock">
    <span className={css.letterInk} style={{ animationDelay: `${90 + index * 38}ms` }}>
      {char}
    </span>
  </span>
);

const Wow: FC = () => {
  const ref = useRef<HTMLElement>(null);
  const { trackAchievementEvent } = useAchievementActions();

  const fire = async () => {
    trackAchievementEvent({ type: "hero:wow-clicked" });
    const target = ref.current;
    if (!target || prefersReducedMotion()) return;
    const party = (await import("party-js")).default;
    party.settings.respectReducedMotion = false;
    party.confetti(target, { count: 40 });
  };
  useBallHit(ref, fire);

  return (
    <em
      ref={ref}
      className={css.wow}
      data-solid="static"
      role="button"
      tabIndex={0}
      onClick={fire}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          fire();
        }
      }}
    >
      WOW!
    </em>
  );
};

type HeroProps = {
  initialScratchpadNotes: ScratchpadNote[] | null;
};

export const Hero: FC<HeroProps> = ({ initialScratchpadNotes }) => {
  const play = usePlay();
  const { lead, suffix, label, opacity, fadeMs } = useRoleCycle(V2_HERO.roles, V2_HERO.roleSuffix);

  // Byte listens at the terminal's door. His own words are taken before the
  // shell sees them; everything else passes through and gets a comment.
  const onTerminalKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Enter") return;
    const input = event.target as HTMLInputElement;
    if (input.tagName !== "INPUT" || input.type === "password") return;
    const typed = input.value.trim().toLowerCase();
    if (!typed) return;

    const command = BYTE_COMMANDS[typed];
    if (command) {
      event.preventDefault();
      event.stopPropagation();
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
      setter?.call(input, "");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      play.command(command);
      return;
    }
    const aside = BYTE_ASIDES[typed.split(" ")[0]];
    if (aside) window.setTimeout(() => play.say(aside, 2600, 1), 500);
  };

  return (
    <section id="top" className={css.hero} data-section="top">
      <div className={css.rail}>
        <a
          className={css.railBtn}
          href="https://github.com/aryanVijaywargia/portfolio"
          target="_blank"
          rel="noreferrer"
          aria-label="Star this site on GitHub"
          title="Star on GitHub"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="m12 3 2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8L12 3Z"
              fill="currentColor"
            />
          </svg>
        </a>
        <a
          className={css.railBtn}
          href={SOCIAL_ACCOUNTS.github.href}
          target="_blank"
          rel="noreferrer"
          aria-label="GitHub profile"
          title="GitHub"
        >
          <SiGithub />
        </a>
        <a
          className={css.railBtn}
          href={SOCIAL_ACCOUNTS.linkedin.href}
          target="_blank"
          rel="noreferrer"
          aria-label="LinkedIn profile"
          title="LinkedIn"
        >
          <SiLinkedin />
        </a>
        <ThemeToggle className={css.railBtn} />
      </div>

      <h1 className={css.name} aria-label="Aryan Vijaywargia">
        <span className={css.nameRow} aria-hidden="true">
          {FIRST.split("").map((char, index) => (
            <Letter key={index} char={char} index={index} />
          ))}
        </span>
        <span className={css.nameGap} aria-hidden="true" />
        <span className={css.nameRow} aria-hidden="true">
          {LAST.split("").map((char, index) => (
            <Letter key={index} char={char} index={index + FIRST.length} />
          ))}
        </span>
      </h1>

      <div className={css.heroTop}>
        <div className={css.heroInfo}>
          <p className={css.role} aria-label={`I'm ${label}.`}>
            <span aria-hidden="true">
              <span className={css.roleLead}>I&apos;m</span>{" "}
              <span
                className={css.roleCycle}
                style={{ opacity, transitionDuration: `${fadeMs}ms` }}
              >
                {lead} {suffix}
                <span className={css.roleDot}>.</span>
              </span>
            </span>
          </p>
          <div className={css.bio}>
            <p>
              By day I&apos;m a senior software engineer at{" "}
              <a href="https://www.gep.com/" target="_blank" rel="noreferrer">
                GEP Worldwide
              </a>
              , working on the runtime that lets AI agents stream their answers and stop to ask a
              human first. By night I build roughly the same thing for free and call it a side
              project.
            </p>
            <p>
              Started with Python, got lost on purpose. These days it&apos;s Go one week and
              TypeScript the next. Some of what I build has a point. The rest ends in <Wow />
            </p>
            <p>
              Off the clock I travel, lift, swim, and read non-fiction suspiciously slowly. I also
              have opinions about coffee.
            </p>
          </div>

          <ul className={css.stack} aria-label="Main languages">
            {V2_HERO.stack.map(({ name, brand, Icon }) => (
              <li key={name} style={{ "--brand": brand } as never}>
                <Icon className={css.stackIcon} />
                {name}
              </li>
            ))}
          </ul>

          <div className={css.ctas}>
            <Link href="/resume?theme=graphite">
              <a className={css.btnPrimary}>{V2_HERO.cta.primary.label}</a>
            </Link>
            <a className={css.btnGhost} href="#contact" onClick={onAnchorClick("contact")}>
              Say hi
            </a>
            <a className={css.ctaMail} href={SOCIAL_ACCOUNTS.email.href}>
              aryanvijaywargia@gmail.com
            </a>
          </div>
        </div>

        <div className={css.heroTerm}>
          <div
            id="terminal-section"
            data-v2=""
            data-v2-variant="graphite"
            data-solid="static"
            className={css.termFrame}
            onKeyDownCapture={onTerminalKey}
          >
            <InteractiveTerminal language="tsx" initialScratchpadNotes={initialScratchpadNotes} />
          </div>
          <p className={css.termHint}>
            Byte takes orders in there too. Try{" "}
            {BYTE_TRICKS.map((word, index) => (
              <Fragment key={word}>
                {index === BYTE_TRICKS.length - 1 ? " or " : index ? ", " : ""}
                <button type="button" onClick={() => play.command(word)}>
                  {word}
                </button>
              </Fragment>
            ))}
            .
          </p>
        </div>
      </div>
    </section>
  );
};
