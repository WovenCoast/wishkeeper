import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Set in the Dockerfile only, because `next start` doesn't support standalone output.
  output: process.env.BUILD_STANDALONE ? "standalone" : undefined,
  cacheComponents: true,
  partialPrefetching: true,
  // The badge covers the bottom bar on phones. Errors still show without it.
  devIndicators: false,
  images: {
    remotePatterns: [new URL("https://gi.yatta.moe/assets/UI/**")],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
