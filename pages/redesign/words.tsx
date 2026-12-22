import type { NextPage } from "next";
import { NextSeo } from "next-seo";
import { HeroWords } from "components/refresh/hero-words";
import { previewOnly } from "lib/preview-only";

const Page: NextPage & { hasOwnChrome?: boolean } = () => (
  <>
    <NextSeo title="New words | Aryan Vijaywargia" noindex nofollow />
    <HeroWords />
  </>
);

Page.hasOwnChrome = true;

export const getStaticProps = previewOnly;

export default Page;
