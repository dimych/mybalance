import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Docker image only (deploy/Dockerfile sets NEXT_OUTPUT=standalone); `next start` keeps the default.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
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
