import type { GetStaticProps } from "next";

/** Keeps work in progress off the real site: the page exists on previews and locally only. */
export const previewOnly: GetStaticProps = async () =>
  process.env.VERCEL_ENV === "production" ? { notFound: true } : { props: {} };
