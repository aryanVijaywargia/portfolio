/**
 * @type {import('next').NextConfig}
 */

const withBundleAnalyzer = require("@next/bundle-analyzer")({
  enabled: process.env.ANALYZE === "true",
});
const { siteUrl } = require("./site.config");

module.exports = withBundleAnalyzer({
  swcMinify: true,
  reactStrictMode: false,
  typescript: {
    // Pre-existing TS errors in unused components (portfolio-preview, resume, etc.)
    // TODO: fix these properly and remove this flag
    ignoreBuildErrors: true,
  },
  experimental: {
    // Compile for browsers with ES modules only, instead of down to IE11.
    legacyBrowsers: false,
    browsersListForSwc: true,
  },
  images: {
    formats: ["image/avif", "image/webp"],
    dangerouslyAllowSVG: true,
    domains: [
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
    ],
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
            value:
              process.env.NODE_ENV === "production"
                ? siteUrl
                : "*",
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

    const fileLoaderRule = config.module.rules.find((rule) => rule.test && rule.test.test(".svg"));
    if (fileLoaderRule) {
      fileLoaderRule.exclude = /\.svg$/;
    }
    config.module.rules.push({
      test: /\.svg$/,
      loader: require.resolve("@svgr/webpack"),
    });

    return config;
  },
  env: {
    NEXT_PUBLIC_SITE_URL: siteUrl,
    NEXT_PUBLIC_APP_VERSION: require("./package.json").version,
  },
});
