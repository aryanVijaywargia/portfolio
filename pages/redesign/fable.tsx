import type { InferGetStaticPropsType, NextPage } from "next";
import { NextSeo } from "next-seo";
import { FablePage } from "components/redesign-fable/fable-page";
import { getV2StaticProps } from "lib/v2-page";

export const getStaticProps = getV2StaticProps;

type PageProps = InferGetStaticPropsType<typeof getStaticProps>;

const Page: NextPage<PageProps> & { hasOwnChrome?: boolean } = ({ initialScratchpadNotes }) => (
  <>
    <NextSeo title="Aryan Vijaywargia | Portfolio" noindex nofollow />
    <FablePage initialScratchpadNotes={initialScratchpadNotes} />
  </>
);

Page.hasOwnChrome = true;

export default Page;
