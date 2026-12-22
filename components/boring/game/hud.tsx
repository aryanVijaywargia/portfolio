import type { MissionView } from "lib/boring/contract";
import type { InputController } from "lib/boring/input/actions";
import type { Prompt } from "lib/boring/sim/game-sim";
import { FC, RefObject } from "react";

import styles from "./game.module.scss";
import { PROMPT_ACTIONS, TouchControls } from "./touch-controls";

export type HudState = Pick<MissionView, "objective" | "meter" | "stamps" | "line" | "prompt"> & {
  /** What the player can do besides the job's prompt. */
  other: Prompt | null;
  driving: boolean;
  /** Whole km/h. */
  speed: number;
  /** Metres left on the GPS line, to the nearest ten. */
  remaining: number | null;
};

type HudProps = {
  state: HudState;
  /** Facts learnt so far, out of `total`. */
  learnt: number;
  total: number;
  hint: boolean;
  muted: boolean;
  input: InputController;
  minimap: RefObject<HTMLCanvasElement>;
  onMute: () => void;
  onPause: () => void;
};

export const Hud: FC<HudProps> = ({
  state,
  learnt,
  total,
  hint,
  muted,
  input,
  minimap,
  onMute,
  onPause,
}) => {
  const { line, meter, objective, other, prompt, remaining, stamps } = state;
  return (
    <div className={styles.hud}>
      <div className={styles.objective}>
        <p role="status">{objective}</p>
        {remaining ? <span>{remaining} m</span> : null}
        {stamps
          ? <ol className={styles.stamps} aria-label="Logbook">
              {stamps.map((stamped, index) => (
                // Stamps never move, so their place is their identity.
                // eslint-disable-next-line react/no-array-index-key
                <li key={index} data-stamped={stamped === 1}>
                  {stamped ? "✓" : index + 1}
                </li>
              ))}
            </ol>
          : null}
      </div>
      <div className={styles.corner}>
        <span>
          {learnt} of {total} facts
        </span>
        <a href="/resume" target="_blank" rel="noreferrer">
          Résumé
        </a>
        <button type="button" aria-pressed={!muted} onClick={onMute}>
          {muted ? "Sound off" : "Sound on"}
        </button>
        <button type="button" className={styles.pauseButton} onClick={onPause}>
          Pause
        </button>
      </div>
      <div className={styles.map}>
        <canvas ref={minimap} width={440} height={300} role="img" aria-label="Map around you" />
        {state.driving ? <b>{state.speed} km/h</b> : null}
      </div>
      <div className={styles.center}>
        {hint
          ? <p className={styles.hint}>
              <kbd>W</kbd>
              <kbd>A</kbd>
              <kbd>S</kbd>
              <kbd>D</kbd> move, mouse to look, <kbd>Shift</kbd> sprint
            </p>
          : null}
        {meter
          ? <div className={styles.meter}>
              <span>
                {meter.label}{" "}
                <b>
                  {meter.counts ? `${meter.value} of ${meter.of}` : `${meter.value.toFixed(1)} s`}
                </b>
              </span>
              <i style={{ transform: `scaleX(${Math.min(1, meter.value / meter.of)})` }} />
            </div>
          : null}
        <p className={styles.line} role="status" data-empty={!line}>
          {line
            ? <>
                <b>{line.who}</b> {line.text}
              </>
            : null}
        </p>
        <div className={styles.prompts}>
          {prompt
            ? <button type="button" onClick={() => input.trigger(PROMPT_ACTIONS[prompt.key])}>
                <kbd>{prompt.key}</kbd> {prompt.text}
              </button>
            : null}
          {other
            ? <button type="button" onClick={() => input.trigger(other.action)}>
                <kbd>{other.action === "interact" ? "E" : "N"}</kbd> {other.text}
              </button>
            : null}
        </div>
      </div>
      <TouchControls
        input={input}
        driving={state.driving}
        prompt={prompt}
        vehicle={other?.action === "interact" ? other.text : null}
      />
    </div>
  );
};
