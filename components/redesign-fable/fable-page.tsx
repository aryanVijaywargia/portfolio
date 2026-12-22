import { useTheme } from "next-themes";
import { FC, useEffect, useRef } from "react";
import type { ScratchpadNote } from "lib/scratchpad";
import { About } from "./about";
import { Colophon } from "./colophon";
import { Contact } from "./contact";
import { Experience } from "./experience";
import { Hero } from "./hero";
import { Masthead } from "./masthead";
import { Projects } from "./projects";
import { TerminalBay } from "./terminal-bay";
import page from "./page.module.css";

type FablePageProps = {
  initialScratchpadNotes: ScratchpadNote[] | null;
};

export const FablePage: FC<FablePageProps> = ({ initialScratchpadNotes }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  // Overscroll shows the canvas behind the page, which <body> paints. The paper
  // colour is scoped to this subtree, so its resolved value is copied up.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    const { body } = document;
    const previous = body.style.backgroundColor;
    body.style.backgroundColor = getComputedStyle(root).backgroundColor;
    return () => {
      body.style.backgroundColor = previous;
    };
  }, [resolvedTheme]);

  return (
    <div ref={rootRef} className={page.root}>
      <a href="#about" className={page.skip}>
        Skip to content
      </a>
      <Masthead />
      <Hero />
      <About />
      <Experience />
      <Projects />
      <TerminalBay initialScratchpadNotes={initialScratchpadNotes} />
      <Contact />
      <Colophon />
    </div>
  );
};
