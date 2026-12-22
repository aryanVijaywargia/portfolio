import { z } from "zod";

const KEY = "boring-settings";

const settingsSchema = z.object({
  muted: z.boolean().default(true),
  quality: z.enum(["auto", "high", "medium", "low"]).default("auto"),
  largeText: z.boolean().default(false),
});

export type GameSettings = z.infer<typeof settingsSchema>;

/** Anything missing or malformed falls back to the defaults. */
export const parseSettings = (stored: string | null): GameSettings => {
  try {
    return settingsSchema.parse(JSON.parse(stored ?? "{}"));
  } catch {
    return settingsSchema.parse({});
  }
};

export const loadSettings = () => {
  try {
    return parseSettings(window.localStorage.getItem(KEY));
  } catch {
    return parseSettings(null);
  }
};

export const saveSettings = (settings: GameSettings) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
};
