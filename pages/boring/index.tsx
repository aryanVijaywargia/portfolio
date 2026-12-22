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
      description="A small third-person game in Bhopal. Do three short jobs and find out what Aryan Vijaywargia builds."
    />
    <GameShell />
  </>
);

BoringPage.hasOwnChrome = true;

export default BoringPage;
