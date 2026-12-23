/** The longest the page may stay busy before the work starts anyway. */
const MAX_WAIT_MS = 1000;

/**
 * Resolves when the browser has a free moment, so code the first screen does
 * not need stays out of the way while the page is becoming interactive.
 */
export const whenIdle = () =>
  new Promise<void>((resolve) => {
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== "function") {
      window.setTimeout(resolve, 200);
      return;
    }
    window.requestIdleCallback(() => resolve(), { timeout: MAX_WAIT_MS });
  });
