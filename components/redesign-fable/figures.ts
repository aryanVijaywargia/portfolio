export type Figure = {
  /** The measured value, or null when the entry has nothing to count. */
  value: string | null;
  label: string;
};

const LEADING = /^([~<>]?\d[\d.,]*(?:ms|s|×|%|\+|k)?)\s+(.+)$/;
const TRAILING = /^(\D+?)\s+(\d[\d.,]*)$/;

/**
 * Splits an `impact` string from content/experience ("~500ms TTFT · 2.8× faster")
 * into its figures, so the number can be set large and its unit small.
 */
export const parseFigures = (impact: string): Figure[] =>
  impact.split(" · ").map((part) => {
    const leading = part.match(LEADING);
    if (leading) return { value: leading[1], label: leading[2] };

    const trailing = part.match(TRAILING);
    if (trailing) return { value: trailing[2], label: trailing[1] };

    return { value: null, label: part };
  });

/** Content modules type apostrophes straight; headings are set with real ones. */
export const typeset = (text: string) => text.replace(/'/g, "\u2019");
