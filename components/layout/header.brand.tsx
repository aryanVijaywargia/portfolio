import { FC } from "react";
import { AvMark } from "components/icons/av-mark";

/* The V's colour comes from a variable so a themed page can repoint it. */
export const HeaderBrand: FC = () => (
  <span className="group/brand inline-flex h-11 w-11 items-center justify-center text-slate-800 d:text-slate-100">
    <AvMark accent="var(--brand-accent, rgb(6 182 212))" />
  </span>
);
