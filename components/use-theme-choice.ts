import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { useAchievementActions } from "components/achievements";

export const THEME_CHOICES = ["light", "system", "dark"] as const;

export type ThemeChoice = typeof THEME_CHOICES[number];

/* From "system" the button goes to the theme the device is not using, so the
   first press always changes the page. */
const nextChoice = (choice: ThemeChoice, deviceTheme: "light" | "dark"): ThemeChoice => {
  const otherTheme = deviceTheme === "dark" ? "light" : "dark";
  if (choice === "system") return otherTheme;
  return choice === otherTheme ? deviceTheme : "system";
};

/**
 * The visitor's theme setting: light, dark, or whatever the device uses.
 *
 * next-themes is the site-wide source; styles key off the `dark` class it
 * writes onto <html>, so switching is pure CSS. `choice` is undefined until
 * mount because the server cannot know the stored setting. `shown` is the theme on
 * screen, which for "system" is the device's.
 */
export const useThemeChoice = () => {
  const { theme, resolvedTheme, systemTheme, setTheme } = useTheme();
  const { trackAchievementEvent } = useAchievementActions();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const choice = mounted ? THEME_CHOICES.find((option) => option === theme) : undefined;

  const choose = (next: ThemeChoice) => {
    setTheme(next);
    trackAchievementEvent({ type: "hero:theme-toggled" });
  };

  return {
    choice,
    next: nextChoice(choice ?? "system", systemTheme ?? "dark"),
    shown: mounted && resolvedTheme === "light" ? ("light" as const) : ("dark" as const),
    choose,
  };
};
