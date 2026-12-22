import type { InputController } from "lib/boring/input/actions";
import { FC, PointerEvent, useRef, useState } from "react";

import styles from "./game.module.scss";

const RADIUS = 52;

/** Drag pad and buttons for touch screens. Hidden by CSS where there is a mouse. */
export const TouchControls: FC<{ input: InputController; driving: boolean }> = ({
  input,
  driving,
}) => {
  const origin = useRef<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [fast, setFast] = useState(false);

  const move = (event: PointerEvent) => {
    if (!origin.current) return;
    const dx = event.clientX - origin.current.x;
    const dy = event.clientY - origin.current.y;
    const pull = Math.min(1, RADIUS / (Math.hypot(dx, dy) || 1));
    setKnob({ x: dx * pull, y: dy * pull });
    input.analog.moveX = (dx * pull) / RADIUS;
    input.analog.moveY = (-dy * pull) / RADIUS;
  };

  const release = () => {
    origin.current = null;
    setKnob({ x: 0, y: 0 });
    input.analog.moveX = 0;
    input.analog.moveY = 0;
  };

  const toggleFast = () => {
    input.analog.run = !fast;
    setFast(!fast);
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
        <span>{driving ? "Drive" : "Walk"}</span>
      </div>
      <div className={styles.touchButtons}>
        <button type="button" onClick={() => input.trigger("namaste")}>
          Namaste
        </button>
        <button type="button" onClick={() => input.trigger("interact")}>
          {driving ? "Get out" : "Get in"}
        </button>
        {driving
          ? null
          : <button type="button" aria-pressed={fast} onClick={toggleFast}>
              Run
            </button>}
        <button type="button" onClick={() => input.trigger("recover")}>
          Unstick
        </button>
      </div>
    </div>
  );
};
