import { NextSeo } from "next-seo";
import { FablePortfolio } from "components/redesign-fable/portfolio";
import { getV2StaticProps } from "lib/v2-page";
import type { V2PageProps } from "lib/v2-page";

/** Redesign candidate: the portfolio as a playground, with Byte and a ball. */
const FablePage = ({ initialScratchpadNotes }: V2PageProps) => (
  <>
    <NextSeo noindex nofollow title="Aryan Vijaywargia | Playground" />
    <FablePortfolio initialScratchpadNotes={initialScratchpadNotes} />
  </>
);

FablePage.hasOwnChrome = true;

export const getStaticProps = getV2StaticProps;

export default FablePage;
