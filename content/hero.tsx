import { SiGo } from "@react-icons/all-files/si/SiGo";
import { SiTypescript } from "@react-icons/all-files/si/SiTypescript";
import { SiCsharp } from "@react-icons/all-files/si/SiCsharp";
import { SiPython } from "@react-icons/all-files/si/SiPython";
import { Link } from "components/link";

export const HERO = {
  pre: "Welcome to my site.",
  name: "Aryan Vijaywargia",
  roles: ["Backend", "Fullstack", "AI", ""] as const,
  /* `brand` is each mark's own colour, from simple-icons. The glyphs are
     single-path and paint in `currentColor`, so a row of them reads as one
     monochrome set until something asks for the brand — which is what the v2
     hero does on hover. Unused here; the v1 row stays monochrome throughout. */
  tech: [
    {
      name: "Go",
      brand: "#00ADD8",
      Icon: ({ className }) => <SiGo className={className} aria-hidden="true" />,
    },
    {
      name: "C#",
      brand: "#239120",
      Icon: ({ className }) => <SiCsharp className={className} aria-hidden="true" />,
    },
    {
      name: "TypeScript",
      brand: "#3178C6",
      Icon: ({ className }) => <SiTypescript className={className} aria-hidden="true" />,
    },
    {
      name: "Python",
      brand: "#3776AB",
      Icon: ({ className }) => <SiPython className={className} aria-hidden="true" />,
    },
  ] as const,
  body: (onWowClick?: () => void) => (
    <>
      I build cool things on the internet - backends, side projects, and the occasional experiment
      that ends in{" "}
      <em
        className="relative cursor-pointer before:absolute b:bottom-0 b:-z-10 b:h-3 b:w-full b:-rotate-2 b:animate-hint-hint b:bg-pink-400/70 b:blur-sm d:b:bg-pink-600"
        onClick={async (e) => {
          const target = e.currentTarget;
          target.classList.remove("before:absolute");
          const party = (await import("party-js")).default;
          party.settings.respectReducedMotion = false;
          party.confetti(target, { count: 40 });
          onWowClick?.();
        }}
      >
        WOW!
      </em>
      . I’m stack-agnostic: Go one week, Python the next, something new after that. The hard part is
      figuring out what to build; the rest is just prompting.
      <span className="mt-4 block" />
      Currently a Senior Software Engineer at{" "}
      <Link target="_blank" href="https://www.gep.com/" className="underline hfa:text-sky-500">
        GEP Worldwide
      </Link>
      , shipping the kind of stuff I’d nerd out about on a weekend anyway.
      <span className="mt-4 block" />
      Outside work, I’m usually travelling, reading non-fiction, swimming, or trying to keep a gym
      routine alive.
    </>
  ),
  cta1: {
    href: "/resume",
    name: "Resume",
  },
  cta2: {
    href: "mailto:aryanvijaywargia@gmail.com",
    name: "Contact Me",
  },
};
