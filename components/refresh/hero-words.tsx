import clsx from "clsx";
import { FC, ReactNode, useEffect, useState } from "react";
import { AchievementProvider } from "components/achievements";
import { V2Container } from "components/v2/primitives";
import { V2Hero } from "components/v2/sections/hero";
import { V2VariantProvider } from "components/v2/variant";
import { HERO_COPY_OPTIONS, HeroCopy, LIVE_HERO_COPY } from "content/hero-copy";

const OPTIONS = HERO_COPY_OPTIONS;
type SlotId = keyof typeof OPTIONS;
type Picks = Record<SlotId, number>;

const SLOT_IDS = Object.keys(OPTIONS) as SlotId[];
const SUGGESTED = Object.fromEntries(SLOT_IDS.map((id) => [id, 0])) as Picks;
const LETTERS = ["A", "B", "C"];

const pickedCopy = (picks: Picks): HeroCopy => {
  const life = OPTIONS.life.options[picks.life].value;
  return {
    welcome: OPTIONS.welcome.options[picks.welcome].value,
    headline: OPTIONS.headline.options[picks.headline].value,
    paragraphs: [
      OPTIONS.work.options[picks.work].value,
      OPTIONS.side.options[picks.side].value,
      ...(life ? [life] : []),
    ],
    buttons: OPTIONS.buttons.options[picks.buttons].value,
    chips: OPTIONS.chips.options[picks.chips].value,
  };
};

const roleText = (role: string) => `${role === "AI" ? "an" : "a"} ${role} Engineer`;

/** The words of one option, as a line of plain text. */
const optionText = (id: SlotId, index: number): ReactNode => {
  switch (id) {
    case "welcome":
      return OPTIONS.welcome.options[index].value;
    case "headline":
      return `I'm Aryan Vijaywargia, ${OPTIONS.headline.options[index].value.roles
        .map(roleText)
        .join(" → ")}.`;
    case "buttons": {
      const { resume, contact } = OPTIONS.buttons.options[index].value;
      return `${resume} / ${contact}`;
    }
    case "chips":
      return OPTIONS.chips.options[index].value.map(({ label }) => label).join(", ");
    default:
      return OPTIONS[id].options[index].value?.("WOW!") ?? "Nothing here.";
  }
};

/** The live hero with draft wording in it, and every draft underneath to swap in. */
export const HeroWords: FC = () => {
  const [picks, setPicks] = useState(SUGGESTED);
  const [showLive, setShowLive] = useState(false);

  // The page canvas belongs to <body>, which sits outside the token scope.
  useEffect(() => {
    document.body.setAttribute("data-v2", "");
    document.body.setAttribute("data-v2-variant", "graphite");
    return () => {
      document.body.removeAttribute("data-v2");
      document.body.removeAttribute("data-v2-variant");
    };
  }, []);

  const summary = SLOT_IDS.map((id, index) => `${index + 1}${LETTERS[picks[id]]}`).join(" ");

  return (
    <V2VariantProvider variant="graphite">
      <AchievementProvider>
        <div
          data-v2=""
          data-v2-variant="graphite"
          className="min-h-screen bg-[rgb(var(--v2-bg))] text-[rgb(var(--v2-fg))]"
        >
          <V2Hero
            initialScratchpadNotes={null}
            copy={showLive ? LIVE_HERO_COPY : pickedCopy(picks)}
          />

          <div className="sticky top-0 z-[60] border-y border-[rgb(var(--v2-line-2))] bg-[rgb(var(--v2-bg))]">
            <V2Container>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-sm">
                <span>
                  Your picks: <strong>{summary}</strong>
                </span>
                <button
                  type="button"
                  aria-pressed={showLive}
                  onClick={() => setShowLive((current) => !current)}
                  className="underline underline-offset-4"
                >
                  {showLive ? "Show the new words" : "Show today's words"}
                </button>
                <a href="#top" className="underline underline-offset-4">
                  See it on the page
                </a>
              </div>
            </V2Container>
          </div>

          <V2Container>
            <div className="py-10">
              {SLOT_IDS.map((id, slotIndex) => (
                <fieldset key={id} className="mb-10">
                  <legend className="mb-3 text-lg font-bold">
                    {slotIndex + 1}. {OPTIONS[id].title}
                  </legend>
                  <div className="grid gap-3 v2md:grid-cols-3">
                    {OPTIONS[id].options.map(({ note }, index) => (
                      <label
                        key={note}
                        className={clsx(
                          "block cursor-pointer rounded-[var(--v2-radius-sm)] border p-4",
                          "focus-within:ring-2 focus-within:ring-[rgb(var(--v2-accent))]",
                          picks[id] === index
                            ? "border-[rgb(var(--v2-accent))]"
                            : "border-[rgb(var(--v2-line-2))]"
                        )}
                      >
                        <input
                          type="radio"
                          name={id}
                          className="sr-only"
                          checked={picks[id] === index}
                          onChange={() => {
                            setPicks((current) => ({ ...current, [id]: index }));
                            setShowLive(false);
                          }}
                        />
                        <span className="mb-2 block text-[13px] text-[rgb(var(--v2-fg-3))]">
                          <strong className="text-[rgb(var(--v2-fg))]">{LETTERS[index]}</strong>{" "}
                          {note}
                          {index === 0 ? " (my pick)" : ""}
                        </span>
                        <span className="pointer-events-none block text-[15px] leading-relaxed">
                          {optionText(id, index)}
                        </span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
            </div>
          </V2Container>
        </div>
      </AchievementProvider>
    </V2VariantProvider>
  );
};
