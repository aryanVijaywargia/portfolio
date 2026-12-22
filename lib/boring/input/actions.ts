import type { SimInput } from "lib/boring/sim/types";

/** One-shot actions. Movement is read as axes instead. */
export type GameAction =
  | "interact"
  | "namaste"
  | "recover"
  | "pause"
  | "camera-left"
  | "camera-right"
  | "zoom-in"
  | "zoom-out";

export const KEY_ACTIONS: Record<string, GameAction | undefined> = {
  KeyE: "interact",
  Enter: "interact",
  KeyN: "namaste",
  KeyR: "recover",
  KeyP: "pause",
  Escape: "pause",
  KeyQ: "camera-left",
  KeyC: "camera-right",
  Equal: "zoom-in",
  NumpadAdd: "zoom-in",
  Minus: "zoom-out",
  NumpadSubtract: "zoom-out",
};

const AXES: Record<string, [x: number, y: number] | undefined> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

const HOLDS = ["ShiftLeft", "ShiftRight", "Space"];

/**
 * A touch pad, gamepad or test drives the game through this: axes and holds are state, and
 * actions go through `InputController.trigger`.
 */
export type AnalogInput = { moveX: number; moveY: number; run: boolean; handbrake: boolean };

const IDLE: AnalogInput = { moveX: 0, moveY: 0, run: false, handbrake: false };

const clamp = (value: number) => Math.max(-1, Math.min(1, value));

export class InputController {
  /** Written by touch and controller adapters, and added to the keyboard. */
  readonly analog: AnalogInput = { ...IDLE };
  enabled = false;
  private readonly held = new Set<string>();
  private readonly pending = new Set<GameAction>();
  private listener: ((action: GameAction) => void) | null = null;

  /** `onAction` hears every action; the simulation reads its own through `sample`. */
  attach(onAction: (action: GameAction) => void) {
    this.listener = onAction;
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    window.addEventListener("blur", this.reset);
    return () => {
      window.removeEventListener("keydown", this.onKeyDown);
      window.removeEventListener("keyup", this.onKeyUp);
      window.removeEventListener("blur", this.reset);
      this.listener = null;
      this.reset();
    };
  }

  trigger(action: GameAction) {
    if (this.enabled) this.pending.add(action);
    this.listener?.(action);
  }

  reset = () => {
    this.held.clear();
    this.pending.clear();
    Object.assign(this.analog, IDLE);
  };

  /** Input for one simulation step. One-shot actions are handed out once. */
  sample(cameraYaw: number): SimInput {
    const { analog, pending } = this;
    let moveX = analog.moveX;
    let moveY = analog.moveY;
    this.held.forEach((code) => {
      const axis = AXES[code];
      if (axis) {
        moveX += axis[0];
        moveY += axis[1];
      }
    });
    const input: SimInput = {
      moveX: clamp(moveX),
      moveY: clamp(moveY),
      run: analog.run || this.held.has("ShiftLeft") || this.held.has("ShiftRight"),
      handbrake: analog.handbrake || this.held.has("Space"),
      interact: pending.has("interact"),
      namaste: pending.has("namaste"),
      recover: pending.has("recover"),
      cameraYaw,
    };
    pending.clear();
    return input;
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const action = KEY_ACTIONS[event.code];
    if (action === "pause") {
      event.preventDefault();
      if (!event.repeat) this.trigger(action);
      return;
    }
    // A focused button keeps Enter and Space; everything else still plays the game.
    const presses = event.code === "Enter" || event.code === "Space";
    if (!this.enabled || (presses && target?.closest("button, a"))) return;
    if (action) {
      event.preventDefault();
      if (!event.repeat) this.trigger(action);
    } else if (AXES[event.code] || HOLDS.includes(event.code)) {
      event.preventDefault();
      this.held.add(event.code);
    }
  };

  private onKeyUp = (event: KeyboardEvent) => {
    this.held.delete(event.code);
  };
}
