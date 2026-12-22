import clsx from "clsx";
import { FC } from "react";
import { THEME_GLYPHS } from "components/icons/theme-glyphs";
import { THEME_CHOICES, useThemeChoice } from "components/use-theme-choice";

const LABELS = { light: "Light", system: "System", dark: "Dark" };

type ThemeSwitchProps = {
  className?: string;
  knobClassName: string;
  /** Colours for an option's icon, by whether it is the selected one. */
  optionClassName: (selected: boolean) => string;
};

/** Light, System and Dark side by side, with a knob that slides to the choice. */
export const ThemeSwitch: FC<ThemeSwitchProps> = ({
  className,
  knobClassName,
  optionClassName,
}) => {
  const { choice, choose } = useThemeChoice();

  return (
    <fieldset className={clsx("relative shrink-0 rounded-full border p-0.5", className)}>
      <legend className="sr-only">Colour theme</legend>
      <div className="relative flex">
        {choice && (
          <span
            aria-hidden="true"
            className={clsx(
              "pointer-events-none absolute left-0 top-0 h-8 w-8 rounded-full shadow",
              "transition-transform duration-200 ease-in-out",
              knobClassName
            )}
            style={{ transform: `translateX(${THEME_CHOICES.indexOf(choice) * 100}%)` }}
          />
        )}
        {THEME_CHOICES.map((option) => {
          const Glyph = THEME_GLYPHS[option];
          return (
            <label key={option} title={LABELS[option]} className="relative h-8 w-8 cursor-pointer">
              <input
                type="radio"
                name="colour-theme"
                value={option}
                checked={option === choice}
                onChange={() => choose(option)}
                className="peer sr-only"
              />
              <span className="sr-only">{LABELS[option]}</span>
              <span
                className={clsx(
                  "flex h-full w-full items-center justify-center rounded-full transition-colors",
                  "peer-focus-visible:ring-2",
                  optionClassName(option === choice)
                )}
              >
                <Glyph className="h-[15px] w-[15px]" />
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};
