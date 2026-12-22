import { ReactNode } from "react";
import { V2_EYEBROWS, V2_HERO, V2_IDENTITY_CHIPS, V2Hue } from "content/v2";

/** Everything the first screen says, apart from the terminal and the stack row. */
export type HeroCopy = {
  welcome: string;
  headline: {
    /** The name, broken over two lines on wide screens. */
    nameLines: readonly string[];
    /** Qualifiers for "a(n) … Engineer", played once and settling on the last. */
    roles: readonly string[];
    /** What screen readers hear. */
    label: string;
  };
  /** Each paragraph gets the word that throws confetti, to place or leave out. */
  paragraphs: ((wow: ReactNode) => ReactNode)[];
  buttons: { resume: string; contact: string };
  chips: readonly { label: string; hue: V2Hue }[];
};

const NAME_LINES = ["I'm Aryan", "Vijaywargia,"] as const;

const Gep = () => (
  <a
    href="https://www.gep.com/"
    target="_blank"
    rel="noreferrer"
    className="border-b border-[rgb(var(--v2-line-2))] text-[rgb(var(--v2-fg))]"
  >
    GEP Worldwide
  </a>
);

const Continua = () => (
  <a
    href="https://www.continua.in/"
    target="_blank"
    rel="noreferrer"
    className="border-b border-[rgb(var(--v2-line-2))] text-[rgb(var(--v2-fg))]"
  >
    Continua
  </a>
);

/** What the site says today. */
export const LIVE_HERO_COPY: HeroCopy = {
  welcome: V2_EYEBROWS.hero.label.graphite,
  headline: {
    nameLines: V2_HERO.greetingLines,
    roles: V2_HERO.roles,
    label: `${V2_HERO.greeting} an ${V2_HERO.roleSuffix}.`,
  },
  paragraphs: [
    (wow) => (
      <>
        I build cool things on the internet — backends, side projects, and the occasional experiment
        that ends in {wow} I&apos;m stack-agnostic: Go one week, Python the next, something new
        after that. The hard part is figuring out what to build; the rest is just prompting.
      </>
    ),
    () => (
      <>
        Currently a Senior Software Engineer at <Gep />, shipping the kind of stuff I&apos;d nerd
        out about on a weekend anyway.
      </>
    ),
    () => (
      <>
        Outside work, I&apos;m usually travelling, reading non-fiction, swimming, or trying to keep
        a gym routine alive.
      </>
    ),
  ],
  buttons: { resume: V2_HERO.cta.primary.label, contact: V2_HERO.cta.secondary.label },
  chips: V2_IDENTITY_CHIPS,
};

type Slot<T> = {
  title: string;
  /** The first option is the suggested one. */
  options: readonly { note: string; value: T }[];
};

/** Draft wording for the first screen, tried on at /redesign/words. */
export const HERO_COPY_OPTIONS: {
  welcome: Slot<string>;
  headline: Slot<HeroCopy["headline"]>;
  work: Slot<HeroCopy["paragraphs"][number]>;
  side: Slot<HeroCopy["paragraphs"][number]>;
  life: Slot<HeroCopy["paragraphs"][number] | null>;
  buttons: Slot<HeroCopy["buttons"]>;
  chips: Slot<HeroCopy["chips"]>;
} = {
  welcome: {
    title: "Welcome line",
    options: [
      { note: "Byte does live here", value: "come in, the dog is friendly" },
      { note: "Warm and plain", value: "hi, thanks for stopping by" },
      { note: "Shortest", value: "oh, hello" },
    ],
  },
  headline: {
    title: "Headline",
    options: [
      {
        note: "Says your job once and stays still",
        value: {
          nameLines: NAME_LINES,
          roles: ["Backend"],
          label: "I'm Aryan Vijaywargia, a Backend Engineer.",
        },
      },
      {
        note: "Keeps the animation, ends on Backend",
        value: {
          nameLines: NAME_LINES,
          roles: ["AI", "Fullstack", "Backend"],
          label: "I'm Aryan Vijaywargia, a Backend Engineer.",
        },
      },
      {
        note: "Your title at GEP",
        value: {
          nameLines: NAME_LINES,
          roles: ["Senior"],
          label: "I'm Aryan Vijaywargia, a Senior Engineer.",
        },
      },
    ],
  },
  work: {
    title: "Your job",
    options: [
      {
        note: "One thing you built, told as a story",
        value: () => (
          <>
            I&apos;m a senior software engineer at <Gep />, working on AI agents. Say an agent is
            waiting for someone to approve something and the server restarts. When it comes back,
            the agent is still there, still waiting. I built that part.
          </>
        ),
      },
      {
        note: "Your clearest number",
        value: () => (
          <>
            I&apos;m a senior software engineer at <Gep />. Our AI agents used to take about five
            seconds to say their first word. I got that down to half a second.
          </>
        ),
      },
      {
        note: "Covers the most ground",
        value: () => (
          <>
            I&apos;m a senior software engineer at <Gep />. I built a lot of the search there, plus
            the 171 data pipelines that keep it up to date. These days I mostly work on AI agents.
          </>
        ),
      },
    ],
  },
  side: {
    title: "Side projects",
    options: [
      {
        note: "Your research past, with a joke",
        value: (wow) => (
          <>
            In college I built models that tried to predict earthquakes, hailstorms and forex
            prices. Now I&apos;m building <Continua />, which gets AI agents going again after they
            crash. Crashes are much easier to predict. Click this for confetti: {wow}
          </>
        ),
      },
      {
        note: "Explains Continua and moves on",
        value: (wow) => (
          <>
            In my own time I&apos;m building <Continua />. If an AI agent crashes halfway through a
            job, it carries on from there instead of starting again. The site explains it properly.
            This just throws confetti: {wow}
          </>
        ),
      },
      {
        note: "Points people around the site",
        value: (wow) => (
          <>
            I also build things nobody asked for. This page has a dog you can talk to and a terminal
            with games in it. <Continua /> is the useful one: it gets AI agents going again after a
            crash. This one is just confetti: {wow}
          </>
        ),
      },
    ],
  },
  life: {
    title: "Outside work",
    options: [
      { note: "Leave it out. The tags and About Me already say it", value: null },
      {
        note: "Matches your About photos",
        value: () => (
          <>
            I&apos;ve trekked in Nepal and met the deer in Nara. Most weeks it&apos;s just the gym,
            and a swim on the weekend.
          </>
        ),
      },
      {
        note: "Everyday version",
        value: () => (
          <>
            Outside work I lift during the week, swim on weekends, and read non-fiction very, very
            slowly.
          </>
        ),
      },
    ],
  },
  buttons: {
    title: "Buttons",
    options: [
      {
        note: "Says exactly what each one does",
        value: { resume: "Read my resume", contact: "Email me" },
      },
      { note: "More relaxed", value: { resume: "The formal version", contact: "Say hi" } },
      { note: "Same as now", value: { resume: "Resume", contact: "Contact me" } },
    ],
  },
  chips: {
    title: "Also tags",
    options: [
      {
        note: "Same five things, more like you",
        value: [
          { label: "Trekked Nepal", hue: "brass" },
          { label: "Slow reader", hue: "sage" },
          { label: "Lifter", hue: "clay" },
          { label: "Swimmer", hue: "teal" },
          { label: "Coffee snob", hue: "umber" },
        ],
      },
      {
        note: "Three tags instead of five",
        value: [
          { label: "Usually planning a trip", hue: "brass" },
          { label: "Still on the same book", hue: "sage" },
          { label: "Coffee snob", hue: "umber" },
        ],
      },
      { note: "Same as now", value: V2_IDENTITY_CHIPS },
    ],
  },
};
