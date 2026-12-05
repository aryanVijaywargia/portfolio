import { FC } from "react";

export const Font: FC = ({}) => {
  return (
    <>
      <link
        as="font"
        crossOrigin="anonymous"
        href="/fonts/inter-var-latin.woff2"
        rel="preload"
        type="font/woff2"
      />
      {/* Space Grotesk is self-hosted (@font-face in styles/tailwind.css).
          Bold sets the hero heading, so fetch it before the CSS asks. */}
      <link
        as="font"
        crossOrigin="anonymous"
        href="/fonts/SpaceGrotesk-Bold.latin.woff2"
        rel="preload"
        type="font/woff2"
      />
    </>
  );
};
