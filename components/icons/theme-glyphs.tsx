import { FC, PropsWithChildren } from "react";
import type { ThemeChoice } from "components/use-theme-choice";

type GlyphProps = { className?: string };

/* Thin outlines rather than solid glyphs, so the theme controls read as part of
   the interface instead of filled blobs. */
const Glyph: FC<PropsWithChildren<GlyphProps>> = ({ className, children }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    {children}
  </svg>
);

const SunGlyph: FC<GlyphProps> = (props) => (
  <Glyph {...props}>
    <path d="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z" />
    <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
  </Glyph>
);

const MoonGlyph: FC<GlyphProps> = (props) => (
  <Glyph {...props}>
    <path d="M21 12.79A8.5 8.5 0 1 1 11.21 3 6.6 6.6 0 0 0 21 12.79Z" />
  </Glyph>
);

const MonitorGlyph: FC<GlyphProps> = (props) => (
  <Glyph {...props}>
    <path d="M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z" />
    <path d="M12 17v4M8 21h8" />
  </Glyph>
);

export const THEME_GLYPHS: Record<ThemeChoice, FC<GlyphProps>> = {
  light: SunGlyph,
  system: MonitorGlyph,
  dark: MoonGlyph,
};
