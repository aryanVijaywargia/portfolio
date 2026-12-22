import { FC } from "react";
import { THEME_GLYPHS } from "components/icons/theme-glyphs";
import { useThemeChoice } from "components/use-theme-choice";

export type ThemeButtonProps = {
  className?: string;
  glyphClassName?: string;
  /** Adds "system" as a third step, for places with no other way to choose it. */
  withSystem?: boolean;
};

/** One icon that shows the theme on screen and switches to the other one. */
export const ThemeButton: FC<ThemeButtonProps> = ({ className, glyphClassName, withSystem }) => {
  const { choice, next, shown, choose } = useThemeChoice();
  const current = withSystem ? choice ?? "system" : shown;
  const target = withSystem ? next : shown === "dark" ? "light" : "dark";
  const Glyph = THEME_GLYPHS[current];
  const label = choice ? `Theme: ${current}. Switch to ${target}` : "Switch colour theme";

  return (
    <button
      type="button"
      onClick={() => choose(target)}
      aria-label={label}
      title={label}
      className={className}
    >
      <Glyph className={glyphClassName} />
    </button>
  );
};
