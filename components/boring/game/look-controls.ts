import type { InputController } from "lib/boring/input/actions";
import type { CameraRig } from "lib/boring/sim/camera-rig";

const MOUSE_RADIANS = 0.0022;
const DRAG_RADIANS = 0.005;
const LOOK_BACK_KEY = "KeyC";
/** Some browsers report one wild movement as the pointer locks. */
const WILD_PIXELS = 300;

export type LookControls = {
  /** Asks for the mouse. Call from a click or key press; without it, dragging still looks. */
  lock(): void;
  /** Gives the mouse back without calling `onRelease`. */
  unlock(): void;
  detach(): void;
};

/**
 * Mouse and touch look, and C to look back. The mouse turns the camera freely under pointer lock, and by dragging
 * wherever the lock is missing or refused.
 */
export const attachLookControls = (options: {
  /** Fills the screen behind the HUD, usually the game canvas. */
  element: HTMLElement;
  rig: CameraRig;
  input: InputController;
  /** The browser took the lock away, which is what Escape does: time to pause. */
  onRelease: () => void;
}): LookControls => {
  const { element, rig, input, onRelease } = options;
  const { ownerDocument: page } = element;
  let dragging: number | null = null;
  let lastX = 0;
  let lastY = 0;
  let letGo = false;

  const isLocked = () => page.pointerLockElement === element;

  const lock = () => {
    if (isLocked() || !element.requestPointerLock) return;
    letGo = false;
    // Older browsers return nothing and fire `pointerlockerror`; newer ones reject.
    const request = element.requestPointerLock() as unknown as Promise<void> | undefined;
    request?.catch(() => undefined);
  };

  const unlock = () => {
    letGo = true;
    if (isLocked()) page.exitPointerLock();
  };

  const onLockChange = () => {
    if (isLocked()) {
      dragging = null;
      // It was asked for just before the game paused.
      if (letGo) page.exitPointerLock();
      return;
    }
    if (!letGo && input.enabled) onRelease();
    letGo = false;
  };

  const onMouseMove = (event: MouseEvent) => {
    if (!isLocked() || !input.enabled) return;
    const { movementX, movementY } = event;
    if (Math.abs(movementX) > WILD_PIXELS || Math.abs(movementY) > WILD_PIXELS) return;
    rig.look(movementX * MOUSE_RADIANS, movementY * MOUSE_RADIANS);
  };

  const onPointerDown = (event: PointerEvent) => {
    if (!input.enabled || isLocked() || dragging !== null) return;
    if (event.pointerType === "mouse") lock();
    else if (event.clientX < window.innerWidth / 2) return;
    dragging = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== dragging || !input.enabled) return;
    rig.look((event.clientX - lastX) * DRAG_RADIANS, (event.clientY - lastY) * DRAG_RADIANS);
    lastX = event.clientX;
    lastY = event.clientY;
  };

  const onPointerEnd = (event: PointerEvent) => {
    if (event.pointerId === dragging) dragging = null;
  };

  const onKey = (event: KeyboardEvent) => {
    if (event.code === LOOK_BACK_KEY) rig.lookBack = event.type === "keydown" && input.enabled;
  };

  const onBlur = () => {
    dragging = null;
    rig.lookBack = false;
  };

  element.addEventListener("pointerdown", onPointerDown);
  page.addEventListener("pointermove", onPointerMove);
  page.addEventListener("pointerup", onPointerEnd);
  page.addEventListener("pointercancel", onPointerEnd);
  page.addEventListener("mousemove", onMouseMove);
  page.addEventListener("pointerlockchange", onLockChange);
  page.addEventListener("keydown", onKey);
  page.addEventListener("keyup", onKey);
  window.addEventListener("blur", onBlur);

  return {
    lock,
    unlock,
    detach() {
      unlock();
      element.removeEventListener("pointerdown", onPointerDown);
      page.removeEventListener("pointermove", onPointerMove);
      page.removeEventListener("pointerup", onPointerEnd);
      page.removeEventListener("pointercancel", onPointerEnd);
      page.removeEventListener("mousemove", onMouseMove);
      page.removeEventListener("pointerlockchange", onLockChange);
      page.removeEventListener("keydown", onKey);
      page.removeEventListener("keyup", onKey);
      window.removeEventListener("blur", onBlur);
      rig.lookBack = false;
    },
  };
};
