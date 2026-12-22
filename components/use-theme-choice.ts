import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { useAchievementActions } from "components/achievements";

export const THEME_CHOICES = ["light", "system", "dark"] as const;

export type ThemeChoice = typeof THEME_CHOICES[number];

/* From an explicit theme the button goes to the other one before "system", so
   the first press on the default dark theme always changes the page, whatever
   the device is set to. */
const NEXT_CHOICE: Record<ThemeChoice, ThemeChoice> = {
  dark: "light",
  light: "system",
  system: "dark",
};

/**
 * The visitor's theme setting: light, dark, or whatever the device uses.
 *
 * next-themes is the site-wide source; styles key off the `dark` class it
 * writes onto <html>, so switching is pure CSS. `choice` is undefined until
 * mount because the server cannot know the stored setting.
 */
export const useThemeChoice = () => {
  const { theme, setTheme } = useTheme();
  const { trackAchievementEvent } = useAchievementActions();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const choice = mounted ? THEME_CHOICES.find((option) => option === theme) : undefined;

  const choose = (next: ThemeChoice) => {
    setTheme(next);
    trackAchievementEvent({ type: "hero:theme-toggled" });
  };

  return { choice, next: NEXT_CHOICE[choice ?? "dark"], choose };
};
