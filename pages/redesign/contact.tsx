import type { NextPage } from "next";
import dynamic from "next/dynamic";
import { NextSeo } from "next-seo";
import { previewOnly } from "lib/preview-only";

// Several parts count up to today, so the browser's clock draws them.
const ContactIdeas = dynamic(
  () => import("components/refresh/contact-ideas").then((module) => module.ContactIdeas),
  { ssr: false }
);

const Page: NextPage & { hasOwnChrome?: boolean } = () => (
  <>
    <NextSeo title="Contact ideas | Aryan Vijaywargia" noindex nofollow />
    <ContactIdeas />
  </>
);

Page.hasOwnChrome = true;

export const getStaticProps = previewOnly;

export default Page;
