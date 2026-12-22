import { FC } from "react";
import { THEME_GLYPHS } from "components/icons/theme-glyphs";
import { useThemeChoice } from "components/use-theme-choice";

/** One icon that shows the current theme setting and steps to the next one. */
export const ThemeButton: FC<{ className?: string; glyphClassName?: string }> = ({
  className,
  glyphClassName,
}) => {
  const { choice, next, choose } = useThemeChoice();
  const Glyph = THEME_GLYPHS[choice ?? "system"];
  const label = choice ? `Theme: ${choice}. Switch to ${next}` : "Switch colour theme";

  return (
    <button
      type="button"
      onClick={() => choose(next)}
      aria-label={label}
      title={label}
      className={className}
    >
      <Glyph className={glyphClassName} />
    </button>
  );
};
