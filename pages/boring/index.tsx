import { LoadingScreen } from "components/boring/loading-screen";
import type { NextPage } from "next";
import { NextSeo } from "next-seo";
import dynamic from "next/dynamic";

/* Three.js, the city and the map stay out of every other route's bundle. */
const GameShell = dynamic(
  () => import("components/boring/game/game-shell").then((module) => module.GameShell),
  { ssr: false, loading: () => <LoadingScreen status="Downloading the game" progress={0.05} /> }
);

const BoringPage: NextPage & { hasOwnChrome?: boolean } = () => (
  <>
    <NextSeo
      title="Boring Mode | Aryan Vijaywargia"
      description="Walk and drive around a small, friendly Bhopal. A peaceful browser game by Aryan Vijaywargia."
    />
    <GameShell />
  </>
);

BoringPage.hasOwnChrome = true;

export default BoringPage;
