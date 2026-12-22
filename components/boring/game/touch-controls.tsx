import type { MissionView } from "lib/boring/contract";
import type { GameAction, InputController } from "lib/boring/input/actions";
import { FC, PointerEvent, useRef, useState } from "react";

import styles from "./game.module.scss";

const RADIUS = 52;

export const PROMPT_ACTIONS: Record<"E" | "Q" | "F" | "T", GameAction> = {
  E: "interact",
  Q: "scan",
  F: "meaning",
  T: "skip",
};

type TouchControlsProps = {
  input: InputController;
  driving: boolean;
  /** What the job asks for: the Action button. */
  prompt: MissionView["prompt"];
  /** What the Vehicle button would do now, such as "Get in", or null when there is nothing. */
  vehicle: string | null;
};

/**
 * Stick and buttons for touch screens, hidden by CSS where there is a mouse. Dragging anywhere
 * else on the right half looks around: see `attachLookControls`.
 */
export const TouchControls: FC<TouchControlsProps> = ({ input, driving, prompt, vehicle }) => {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprint, setSprint] = useState(false);

  const move = (event: PointerEvent) => {
    if (!origin.current) return;
    const dx = event.clientX - origin.current.x;
    const dy = event.clientY - origin.current.y;
    const pull = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    setKnob({ x: dx * pull, y: dy * pull });
    input.analog.moveX = (dx * pull) / RADIUS;
    input.analog.moveY = (-dy * pull) / RADIUS;
    // Pausing clears the input, but this button stays down.
    input.analog.run = sprint;
  };

  const release = () => {
    origin.current = null;
    setKnob({ x: 0, y: 0 });
    input.analog.moveX = 0;
    input.analog.moveY = 0;
  };

  const toggleSprint = () => {
    input.analog.run = !sprint;
    setSprint(!sprint);
  };

  return (
    <div className={styles.touch}>
      <div
        className={styles.pad}
        onPointerDown={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          event.currentTarget.setPointerCapture(event.pointerId);
          origin.current = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
          move(event);
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <i style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }} />
        <span>{driving ? "Drive" : "Move"}</span>
      </div>
      <div className={styles.touchButtons}>
        <button type="button" onClick={() => input.trigger("pause")}>
          Pause
        </button>
        {prompt
          ? <button type="button" onClick={() => input.trigger(PROMPT_ACTIONS[prompt.key])}>
              {prompt.text}
            </button>
          : null}
        {vehicle
          ? <button type="button" onClick={() => input.trigger("interact")}>
              {vehicle}
            </button>
          : null}
        {driving
          ? null
          : <button type="button" aria-pressed={sprint} onClick={toggleSprint}>
              Sprint
            </button>}
      </div>
    </div>
  );
};
