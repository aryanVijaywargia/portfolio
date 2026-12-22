import { useCallback, useEffect, useReducer } from "react";

export const STEPS = [
  "Read the ticket",
  "Search the docs",
  "Call the model",
  "Draft a reply",
  "Wait for a human",
  "Send it",
];

type Phase = "idle" | "running" | "crashed" | "replaying" | "finished";

export type Run = {
  phase: Phase;
  /** Steps whose results are saved in the log. Survives a crash. */
  saved: number;
  /** Steps the current worker has caught up on. Starts over after a crash. */
  position: number;
  worker: number;
};

type Action = "start" | "kill" | "advance";

const START: Run = { phase: "running", saved: 0, position: 0, worker: 1 };

const DELAY: Partial<Record<Phase, number>> = { running: 1300, crashed: 1200, replaying: 140 };

const reduce = (run: Run, action: Action): Run => {
  if (action === "start") return START;
  if (action === "kill") {
    return run.phase === "running" ? { ...run, phase: "crashed", position: 0 } : run;
  }

  switch (run.phase) {
    case "crashed":
      return { ...run, phase: run.saved ? "replaying" : "running", worker: run.worker + 1 };
    case "replaying": {
      const position = run.position + 1;
      return { ...run, position, phase: position === run.saved ? "running" : "replaying" };
    }
    case "running": {
      const saved = run.saved + 1;
      return {
        ...run,
        saved,
        position: saved,
        phase: saved === STEPS.length ? "finished" : "running",
      };
    }
    default:
      return run;
  }
};

export const useCrashRun = () => {
  const [run, dispatch] = useReducer(reduce, { ...START, phase: "idle" });

  useEffect(() => {
    const delay = DELAY[run.phase];
    if (delay === undefined) return undefined;
    const timer = window.setTimeout(() => dispatch("advance"), delay);
    return () => window.clearTimeout(timer);
  }, [run]);

  const start = useCallback(() => dispatch("start"), []);
  const kill = useCallback(() => dispatch("kill"), []);

  return { run, start, kill };
};

export type StepState = "waiting" | "running" | "done" | "lost" | "saved";

export const stepState = (run: Run, index: number): StepState => {
  if (index < run.position) return "done";
  if (index < run.saved) return "saved";
  if (index === run.saved && run.phase === "running") return "running";
  if (index === run.saved && run.phase === "crashed") return "lost";
  return "waiting";
};

export const statusLine = ({ phase, saved, worker }: Run): string => {
  const steps = `${saved} ${saved === 1 ? "step" : "steps"}`;
  switch (phase) {
    case "idle":
      return "Start a run, then kill the worker halfway through.";
    case "crashed":
      return `Worker ${worker} is gone. ${
        saved ? `${steps} already in the log.` : "Nothing saved yet."
      }`;
    case "replaying":
      return `Worker ${worker} is reading ${steps} back from the log.`;
    case "running":
      return `Worker ${worker}: ${STEPS[saved].toLowerCase()}.`;
    case "finished":
      return worker === 1
        ? "Finished, and nobody touched it. Try killing the worker next time."
        : `Finished by worker ${worker}. No completed step ran twice.`;
  }
};
