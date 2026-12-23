import Head from "next/head";
import { generateNextSeo } from "next-seo/pages";
import type { InferGetStaticPropsType } from "next";
import { FC } from "react";
import { PortfolioV2 } from "components/v2/portfolio-v2";
import { getV2StaticProps } from "lib/v2-page";

export const getStaticProps = getV2StaticProps;

/** Redesign preview — sharp-edged, lime accent. See components/v2. */
const SignalPage: FC<InferGetStaticPropsType<typeof getStaticProps>> = ({
  initialScratchpadNotes,
}) => (
  <>
    <Head>
      {generateNextSeo({
        title: "Aryan Vijaywargia | Portfolio (Signal)",
        noindex: true,
        nofollow: true,
      })}
    </Head>
    <PortfolioV2 variant="signal" initialScratchpadNotes={initialScratchpadNotes} />
  </>
);

export default SignalPage;
