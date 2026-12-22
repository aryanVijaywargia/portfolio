import clsx from "clsx";
import { FC, ReactNode, useRef } from "react";
import kit from "./kit.module.css";
import styles from "./stage.module.css";
import { Frame, useCanvas } from "./use-canvas";

type StageProps = {
  /** One short line under the picture: what is happening, or what to try. */
  note: ReactNode;
  action?: { label: string; onClick: () => void; disabled?: boolean };
  children: ReactNode;
};

/** The one frame every experience is shown in. */
export const Stage: FC<StageProps> = ({ note, action, children }) => (
  <div className={styles.stage}>
    <div className={styles.picture}>{children}</div>
    <div className={styles.foot}>
      <span>{note}</span>
      {action
        ? <button
            type="button"
            className={clsx(kit.button, kit.outline, kit.small)}
            disabled={action.disabled}
            onClick={action.onClick}
          >
            {action.label}
          </button>
        : null}
    </div>
  </div>
);

type DrawnProps = { label: string; note: ReactNode; draw: (frame: Frame) => void };

/** A stage whose picture is drawn on a canvas. */
export const Drawn: FC<DrawnProps> = ({ label, note, draw }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useCanvas(ref, draw);
  return (
    <Stage note={note}>
      <canvas ref={ref} role="img" aria-label={label} />
    </Stage>
  );
};
