import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useRouter } from "next/router";
import { FC, useCallback, useEffect, useRef, useState } from "react";
import { AchievementProvider } from "components/achievements";
import type { TerminalLaunch } from "components/interactive-terminal";
import type { ScratchpadNote } from "lib/scratchpad";
import { CommandLine } from "./command-line";
import type { CommandResult } from "./commands";
import styles from "./page.module.css";
import { About, PHOTO_ORDER } from "./sections/about";
import { Ask, QUESTIONS } from "./sections/ask";
import { Contact } from "./sections/contact";
import { Continua } from "./sections/continua";
import { Experience } from "./sections/experience";
import { Hero } from "./sections/hero";
import { PROJECT_LIST, Projects } from "./sections/projects";
import { useCrashRun } from "./use-crash-run";
import { useGlyphField } from "./use-glyph-field";
import { SceneId, useScenes } from "./use-scenes";
import { useActiveSection } from "./use-active-section";

const TerminalOverlay = dynamic(
  () => import("./terminal-overlay").then((module) => module.TerminalOverlay),
  { ssr: false }
);

const SECTIONS = ["top", "about", "experience", "continua", "projects", "ask", "contact"] as const;

export const OpusPage: FC<{ initialScratchpadNotes: ScratchpadNote[] | null }> = ({
  initialScratchpadNotes,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const light = mounted && resolvedTheme === "light";

  const section = useActiveSection(SECTIONS);
  const [photo, setPhoto] = useState(0);
  const [career, setCareer] = useState(0);
  const [project, setProject] = useState(0);
  const [question, setQuestion] = useState(0);
  const [message, setMessage] = useState("");
  const [launch, setLaunch] = useState<TerminalLaunch | null>(null);
  const crash = useCrashRun();

  const { show, shock } = useGlyphField(canvasRef, light);
  const { ready, getScene } = useScenes({
    career,
    run: crash.run,
    message,
    answer: QUESTIONS[question].short,
  });

  const sceneId: SceneId = {
    top: "hero" as const,
    about: PHOTO_ORDER[photo].scene,
    experience: "career" as const,
    continua: "continua" as const,
    projects: PROJECT_LIST[project].scene,
    ask: "answer" as const,
    contact: "message" as const,
  }[section];

  useEffect(() => {
    if (!ready) return undefined;
    let stale = false;
    getScene(sceneId).then((scene) => {
      if (!stale) show(scene);
    });
    return () => {
      stale = true;
    };
    // getScene only reads refs, so it does not need to retrigger this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sceneId, show]);

  const goTo = useCallback((id: string) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(id)?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  }, []);

  const toggleTheme = () => setTheme(light ? "dark" : "light");

  const boom = () => {
    const { innerWidth: width, innerHeight: height } = window;
    [0, 140, 300, 420, 600].forEach((delay, index) => {
      window.setTimeout(
        () =>
          shock(width * (0.2 + ((index * 0.37) % 0.7)), height * (0.25 + ((index * 0.29) % 0.5))),
        delay
      );
    });
  };

  const party = async () => {
    const { default: confetti } = await import("party-js");
    confetti.confetti(document.getElementById("command")!, { count: 70 });
  };

  const run = (result: CommandResult) => {
    if (result.goTo) goTo(result.goTo);
    if (result.launch) setLaunch(result.launch);
    if (result.href) router.push(result.href);
    if (result.effect === "theme") toggleTheme();
    if (result.effect === "boom") boom();
    if (result.effect === "party") party();
    if (result.effect === "kill") {
      if (crash.run.phase === "running") crash.kill();
      else {
        crash.start();
        window.setTimeout(crash.kill, 3400);
      }
    }
  };

  return (
    <AchievementProvider>
      <div className={styles.page}>
        <canvas ref={canvasRef} className={styles.field} aria-hidden="true" />
        <nav className={styles.nav} aria-label="Main">
          <a href="#top" className={styles.brand}>
            Aryan Vijaywargia
          </a>
          {[
            ["about", "About"],
            ["experience", "Work"],
            ["projects", "Projects"],
            ["ask", "Q&A"],
            ["contact", "Contact"],
          ].map(([id, label]) => (
            <a key={id} href={`#${id}`} aria-current={section === id ? "true" : undefined}>
              {label}
            </a>
          ))}
          <Link href="/resume">
            <a>Resume</a>
          </Link>
          <button type="button" onClick={toggleTheme}>
            {light ? "Night" : "Day"}
          </button>
        </nav>

        <div className={styles.content}>
          <Hero />
          <About photo={photo} onPhoto={setPhoto} />
          <Experience active={career} onActive={setCareer} />
          <Continua {...crash} active={section === "continua"} />
          <Projects active={project} onActive={setProject} />
          <Ask active={question} onActive={setQuestion} />
          <Contact onType={setMessage} onSent={boom} />
        </div>

        <CommandLine onRun={run} />
        {launch
          ? <TerminalOverlay
              launch={launch}
              initialScratchpadNotes={initialScratchpadNotes}
              onClose={() => setLaunch(null)}
            />
          : null}
      </div>
    </AchievementProvider>
  );
};
