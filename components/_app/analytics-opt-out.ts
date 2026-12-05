// Per-browser opt-out for Vercel Web Analytics and Speed Insights.
// Neither package reads a built-in flag; we enforce it via beforeSend and by not mounting them.
const OPT_OUT_KEY = "va-disable";
const TOGGLE_PARAM = "notrack";

export function isAnalyticsOptedOut(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) !== null;
  } catch {
    return false;
  }
}

/** Applies `?notrack=1` (opt out) or `?notrack=0` (opt back in). Returns the new state, or null if absent/failed. */
export function applyOptOutFromUrl(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const value = new URLSearchParams(window.location.search).get(TOGGLE_PARAM);
    if (value === null) return null;
    const optOut = value !== "0";
    if (optOut) window.localStorage.setItem(OPT_OUT_KEY, "1");
    else window.localStorage.removeItem(OPT_OUT_KEY);
    return optOut;
  } catch {
    return null;
  }
}

/** beforeSend for both packages: drop the event when this browser has opted out. */
export function dropIfOptedOut<T>(event: T): T | null {
  return isAnalyticsOptedOut() ? null : event;
}
