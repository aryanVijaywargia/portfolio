import type { InferGetStaticPropsType, NextPage } from "next";
import { NextSeo } from "next-seo";
import Head from "next/head";
import { OpusPage } from "components/redesign-opus/opus-page";
import { getV2StaticProps } from "lib/v2-page";

export const getStaticProps = getV2StaticProps;

type PageProps = InferGetStaticPropsType<typeof getStaticProps>;

const Page: NextPage<PageProps> & { hasOwnChrome?: boolean } = ({ initialScratchpadNotes }) => (
  <>
    <NextSeo title="Aryan Vijaywargia | Portfolio" noindex nofollow />
    <Head>
      <link
        rel="preload"
        as="font"
        type="font/woff2"
        crossOrigin="anonymous"
        href="/redesign/opus/familjen-grotesk-var.woff2"
      />
    </Head>
    <OpusPage initialScratchpadNotes={initialScratchpadNotes} />
  </>
);

Page.hasOwnChrome = true;

export default Page;
