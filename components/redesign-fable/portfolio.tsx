import dynamic from "next/dynamic";
import Head from "next/head";
import { useTheme } from "next-themes";
import { FC, useEffect, useRef } from "react";
import { AchievementProvider } from "components/achievements";
import type { ScratchpadNote } from "lib/scratchpad";
import css from "./fable.module.css";
import { Playground } from "./play/playground";
import { Dock } from "./sections/dock";
import { Hero } from "./sections/hero";

/* Everything under the first screen is split out, the way "/" is assembled.
   They still render on the server, so the text is in the document. */
const About = dynamic(() => import("./sections/about").then((m) => m.About));
const Experience = dynamic(() => import("./sections/experience").then((m) => m.Experience));
const Projects = dynamic(() => import("./sections/projects").then((m) => m.Projects));
const Ask = dynamic(() => import("./sections/ask").then((m) => m.Ask));
const Contact = dynamic(() => import("./sections/contact").then((m) => m.Contact));
const Quiz = dynamic(() => import("./sections/quiz").then((m) => m.Quiz));
const Trophies = dynamic(() => import("./sections/trophies").then((m) => m.Trophies));

type FablePortfolioProps = {
  initialScratchpadNotes: ScratchpadNote[] | null;
};

/**
 * The portfolio as a playground.
 *
 * One idea runs through the page: there is a ball, the page is solid, and
 * Byte (the dog who already answers questions in the terminal) fetches it.
 * Letters rock, stats topple, project cards swing, and the terminal is where
 * Byte takes orders. The page is dressed as the court the ball belongs on.
 */
export const FablePortfolio: FC<FablePortfolioProps> = ({ initialScratchpadNotes }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();

  // <body> shows through on overscroll, and the terminal portals its expanded
  // modes there, so it needs both this page's colour and the terminal's skin.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;
    const { body } = document;
    const previous = body.style.backgroundColor;
    body.style.backgroundColor = getComputedStyle(root).backgroundColor;
    body.setAttribute("data-v2", "");
    body.setAttribute("data-v2-variant", "graphite");
    return () => {
      body.style.backgroundColor = previous;
      body.removeAttribute("data-v2");
      body.removeAttribute("data-v2-variant");
    };
  }, [resolvedTheme]);

  return (
    <div ref={rootRef} className={css.root}>
      <Head>
        <link
          rel="preload"
          href="/redesign/fable/fonts/bricolage-grotesque.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </Head>
      {/* The provider renders its toast next to its children, so it sits
          inside the root where this page's styles can lift it over the dock. */}
      <AchievementProvider>
        <Playground rootRef={rootRef}>
          <a className={css.skip} href="#about">
            Skip to the content
          </a>
          <Hero initialScratchpadNotes={initialScratchpadNotes} />
          <About />
          <Experience />
          <Projects />
          <Ask />
          <Contact />
          <Quiz />
          <Trophies />
          <Dock />
        </Playground>
      </AchievementProvider>
    </div>
  );
};
