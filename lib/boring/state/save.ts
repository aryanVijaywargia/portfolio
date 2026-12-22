import { FACTS } from "content/boring/facts";
import { JOB_TITLES } from "content/boring/jobs";
import type { FactId, MissionId, SaveData } from "lib/boring/contract";
import { z } from "zod";

const KEY = "boring-save";

const saveSchema = z.object({
  v: z.literal(1),
  done: z.array(z.string()),
  facts: z.array(z.string()),
});

export const emptySave = (): SaveData => ({ v: 1, done: [], facts: [] });

/** Keeps the ids the game still knows, once each. */
const known = <Id extends string>(ids: string[], all: Record<Id, unknown>) =>
  Array.from(new Set(ids)).filter((id): id is Id => Object.keys(all).includes(id));

/** Anything missing, malformed or from another version starts a new game. */
export const parseSave = (stored: string | null): SaveData => {
  try {
    const { done, facts } = saveSchema.parse(JSON.parse(stored ?? ""));
    return {
      v: 1,
      done: known<MissionId>(done, JOB_TITLES),
      facts: known<FactId>(facts, FACTS),
    };
  } catch {
    return emptySave();
  }
};

export const loadSave = () => {
  try {
    return parseSave(window.localStorage.getItem(KEY));
  } catch {
    return emptySave();
  }
};

export const storeSave = (save: SaveData) => {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // Storage can be blocked; progress then lasts for this visit only.
  }
};
