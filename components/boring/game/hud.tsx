import type { Prompt } from "lib/boring/sim/game-sim";
import type { InputController } from "lib/boring/input/actions";
import { FC, RefObject } from "react";

import styles from "./game.module.scss";
import { TouchControls } from "./touch-controls";

export type HudState = {
  prompt: Prompt | null;
  district: string;
  driving: boolean;
  /** Whole km/h. */
  speed: number;
  /** Metres left on the GPS route, to the nearest ten. */
  remaining: number | null;
};

type HudProps = {
  state: HudState;
  caption: string;
  destination: string | null;
  goodwill: number;
  visited: number;
  places: number;
  muted: boolean;
  input: InputController;
  minimap: RefObject<HTMLCanvasElement>;
  onMute: () => void;
  onPause: () => void;
};

const KEYS = { interact: "E", namaste: "N" };

export const Hud: FC<HudProps> = ({
  state,
  caption,
  destination,
  goodwill,
  visited,
  places,
  muted,
  input,
  minimap,
  onMute,
  onPause,
}) => {
  const { prompt } = state;
  return (
    <div className={styles.hud}>
      <div className={styles.status}>
        <strong>{state.district}</strong>
        {destination
          ? <span>
              To {destination}
              {state.remaining === null ? "" : `, ${state.remaining} m`}
            </span>
          : <span>
              {visited} of {places} places visited
            </span>}
      </div>
      <div className={styles.corner}>
        <span className={styles.goodwill}>Goodwill {goodwill}</span>
        <button type="button" aria-pressed={!muted} onClick={onMute}>
          {muted ? "Sound off" : "Sound on"}
        </button>
        <button type="button" onClick={onPause}>
          Pause
        </button>
      </div>
      <div className={styles.map}>
        <canvas
          ref={minimap}
          width={320}
          height={320}
          role="img"
          aria-label={`Map around you. You are in ${state.district}.`}
        />
        {state.driving ? <b>{state.speed} km/h</b> : null}
      </div>
      <div className={styles.center}>
        <p className={styles.caption} role="status" data-empty={!caption}>
          {caption}
        </p>
        {prompt
          ? <button
              type="button"
              className={styles.prompt}
              onClick={() => input.trigger(prompt.action)}
            >
              <kbd>{KEYS[prompt.action]}</kbd> {prompt.text}
            </button>
          : null}
      </div>
      <TouchControls input={input} driving={state.driving} />
    </div>
  );
};
