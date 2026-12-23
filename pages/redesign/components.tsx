import type { NextPage } from "next";
import dynamic from "next/dynamic";
import Head from "next/head";
import { generateNextSeo } from "next-seo/pages";
import { previewOnly } from "lib/preview-only";

// Several parts count up to today, so the browser's clock draws them.
const Gallery = dynamic(
  () => import("components/refresh/gallery").then((module) => module.Gallery),
  { ssr: false }
);

const Page: NextPage & { hasOwnChrome?: boolean } = () => (
  <>
    <Head>
      {generateNextSeo({
        title: "New components | Aryan Vijaywargia",
        noindex: true,
        nofollow: true,
      })}
    </Head>
    <Gallery />
  </>
);

Page.hasOwnChrome = true;

export const getStaticProps = previewOnly;

export default Page;
