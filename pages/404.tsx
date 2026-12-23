import Head from "next/head";
import { generateNextSeo } from "next-seo/pages";
import { FC } from "react";
import { NotFoundV2 } from "components/v2/not-found-v2";

const NotFoundPage: FC = () => (
  <>
    <Head>
      {generateNextSeo({
        title: "404 — This route was never deployed",
        noindex: true,
        nofollow: true,
      })}
    </Head>
    <NotFoundV2 />
  </>
);

export default NotFoundPage;
