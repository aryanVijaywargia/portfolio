import dynamic from "next/dynamic";
import Head from "next/head";
import { FC } from "react";

const BatmanHome = dynamic(
  () => import("components/batman/batman-home").then((mod) => mod.BatmanHome),
  { ssr: false }
);

// Playfair Display is only used by the Batman theme (--bat-serif and the
// BatTransition caption, which shows after the route has switched here), so
// it loads on this route instead of blocking first paint on every page.
const Batman: FC = () => (
  <>
    <Head>
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400;1,700&display=swap"
        rel="stylesheet"
      />
    </Head>
    <BatmanHome />
  </>
);

export default Batman;
