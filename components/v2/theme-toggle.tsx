import clsx from "clsx";
import { FC } from "react";
import { ThemeButton, ThemeButtonProps } from "components/theme-button";
import { ThemeSwitch } from "components/theme-switch";
import { V2_CONTROL_CLASS } from "components/v2/primitives";

/**
 * Theme button.
 *
 * The header draws it as a bare icon and the hero rail as a round ringed
 * button, so the presentation comes in from the caller — only the behaviour is
 * shared. The two places stay visually distinct, as they do on the v1 site.
 */
export const V2ThemeToggle: FC<ThemeButtonProps> = ({ className, glyphClassName, withSystem }) => (
  <ThemeButton
    withSystem={withSystem}
    className={className ?? V2_CONTROL_CLASS}
    glyphClassName={clsx("h-5 w-5", glyphClassName)}
  />
);

/**
 * The hero's wide-screen control: a track with a sliding knob.
 *
 * Deliberately a different object from the icon button — the v1 site draws
 * these two places differently. Below v2sm the rail uses the icon form instead,
 * where the track crowds the button cluster.
 */
export const V2ThemeSwitch: FC<{ className?: string }> = ({ className }) => (
  <ThemeSwitch
    className={clsx("border-[rgb(var(--v2-line-2))] bg-[rgb(var(--v2-accent)/0.16)]", className)}
    knobClassName="bg-[rgb(var(--v2-fg))]"
    optionClassName={(selected) =>
      clsx(
        "peer-focus-visible:ring-[rgb(var(--v2-accent))]",
        selected
          ? "text-[rgb(var(--v2-bg))]"
          : "text-[rgb(var(--v2-fg-3))] hover:text-[rgb(var(--v2-fg))]"
      )
    }
  />
);
