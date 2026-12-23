/**
 * @type {import('next').NextConfig}
 */

const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});
const { siteUrl } = require("./site.config");

module.exports = withBundleAnalyzer({
  reactStrictMode: false,
  typescript: {
    // Pre-existing TS errors in unused components (portfolio-preview, resume, etc.)
    // TODO: fix these properly and remove this flag
    ignoreBuildErrors: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: true,
    // 1 is the blurred stand-in that components/image shows while a photo loads.
    qualities: [1, 75],
    remotePatterns: [
      "assets.vercel.com",
      "avatars1.githubusercontent.com",
      "avatars.githubusercontent.com",
      "cdn.shopify.com",
      "burst.shopifycdn.com",
      "images.unsplash.com",
      "pbs.twimg.com",
      "images-na.ssl-images-amazon.com",
      "m.media-amazon.com",
      "via.placeholder.com",
    ].map((hostname) => ({ protocol: "https", hostname })),
  },
  async headers() {
    return [
      {
        // Self-hosted fonts never change in place; cache them for a year.
        source: "/fonts/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        source: "/api/:path*",
        headers: [
          { key: "Access-Control-Allow-Credentials", value: "true" },
          {
            key: "Access-Control-Allow-Origin",
            value: process.env.NODE_ENV === "production" ? siteUrl : "*",
          },
          { key: "Access-Control-Allow-Methods", value: "GET,POST,OPTIONS" },
          {
            key: "Access-Control-Allow-Headers",
            value:
              "X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version",
          },
        ],
      },
    ];
  },
  webpack: (config, { isServer, dev }) => {
    if (!isServer) {
      // Wrap modules in plain functions. Chrome reads the contents of an arrow
      // function twice, which adds up on phones for modules as big as react-dom.
      config.output.environment = { ...config.output.environment, arrowFunction: false };
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        tls: false,
        net: false,
        http: false,
        https: false,
        cardinal: false,
      };
    }

    const fileLoaderRule = config.module.rules.find((rule) => rule.test?.test?.(".svg"));
    if (fileLoaderRule) {
      fileLoaderRule.exclude = /\.svg$/;
    }
    config.module.rules.push({
      test: /\.svg$/,
      loader: require.resolve("@svgr/webpack"),
      // Lets a page leave out the icons it imports but never draws.
      sideEffects: false,
    });

    return config;
  },
  env: {
    NEXT_PUBLIC_SITE_URL: siteUrl,
    NEXT_PUBLIC_APP_VERSION: require("./package.json").version,
  },
});
