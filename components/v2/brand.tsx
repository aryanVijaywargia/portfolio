import { FC } from "react";
import { AvMark } from "components/icons/av-mark";

/** The AV initials, with the V in the v2 accent. */
export const V2Brand: FC<{ className?: string }> = ({ className }) => (
  <AvMark className={className} accent="rgb(var(--v2-accent))" />
);
