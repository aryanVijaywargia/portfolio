import Head from "next/head";
import { generateNextSeo } from "next-seo/pages";
import type { InferGetStaticPropsType } from "next";
import { FC } from "react";
import { PortfolioV2 } from "components/v2/portfolio-v2";
import { getV2StaticProps } from "lib/v2-page";

export const getStaticProps = getV2StaticProps;

/** The public portfolio uses the Graphite variant. */
const HomePage: FC<InferGetStaticPropsType<typeof getStaticProps>> = ({
  initialScratchpadNotes,
}) => (
  <>
    <Head>{generateNextSeo({ title: "Aryan Vijaywargia | Portfolio" })}</Head>
    <PortfolioV2 variant="graphite" initialScratchpadNotes={initialScratchpadNotes} />
  </>
);

export default HomePage;
