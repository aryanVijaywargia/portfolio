/** Screens of the game shell. Missions add their own phases on top of this in #68. */
export type GamePhase =
  | "boot"
  | "title"
  | "free-roam"
  | "pause"
  | "loading-error"
  | "webgl-unavailable";

const NEXT: Record<GamePhase, readonly GamePhase[]> = {
  boot: ["title", "loading-error", "webgl-unavailable"],
  title: ["free-roam", "loading-error"],
  "free-roam": ["pause", "loading-error"],
  pause: ["free-roam", "title", "loading-error"],
  "loading-error": ["boot"],
  "webgl-unavailable": [],
};

export const canTransition = (from: GamePhase, to: GamePhase) => NEXT[from].includes(to);

/** Reducer for the shell: a move the table does not allow leaves the phase as it is. */
export const phaseReducer = (phase: GamePhase, to: GamePhase): GamePhase =>
  canTransition(phase, to) ? to : phase;
