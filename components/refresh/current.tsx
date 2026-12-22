import { FC } from "react";
import { ABOUT } from "content/about";
import { V2_SECTION_HEADINGS } from "content/v2";
import { V2Heading, V2SectionHeader } from "components/v2/primitives";

/* Parts the live page only has inline, repeated here for the comparison. */

export const CurrentButtons: FC = () => (
  <div className="flex flex-wrap items-center gap-3.5">
    <span className="inline-flex items-center rounded-[var(--v2-radius-sm)] bg-[rgb(var(--v2-btn-bg))] px-[var(--v2-btn-px)] py-[var(--v2-btn-py)] text-sm font-[number:var(--v2-btn-weight)] text-[rgb(var(--v2-btn-fg))]">
      Resume
    </span>
    <span className="inline-flex items-center rounded-[var(--v2-radius-sm)] border border-[rgb(var(--v2-line-2))] px-[26px] py-[13px] text-sm font-medium text-[rgb(var(--v2-fg))]">
      Contact me
    </span>
  </div>
);

export const CurrentHeading: FC = () => (
  <>
    <V2SectionHeader section="about" />
    <V2Heading>{V2_SECTION_HEADINGS.about}</V2Heading>
  </>
);

export const CurrentStats: FC = () => (
  <div className="grid max-w-[560px] grid-cols-2 gap-8 v2sm:grid-cols-4">
    {ABOUT.stats.map(({ statistic, caption }) => (
      <figure key={caption} className="m-0">
        <span className="font-[family-name:var(--v2-font-display)] text-[34px] font-bold leading-none tracking-[-0.04em] text-[rgb(var(--v2-fg))]">
          {statistic}
        </span>
        <figcaption className="mt-2 font-[family-name:var(--v2-font-mono)] text-[10px] uppercase tracking-[0.14em] text-[rgb(var(--v2-fg-4))]">
          {caption}
        </figcaption>
      </figure>
    ))}
  </div>
);
