import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Evaluation scripts are checked by `npm run typecheck`. They must not block a deploy.
  typescript: { tsconfigPath: "tsconfig.build.json" },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  outputFileTracingExcludes: { "/*": ["eval/**", "media/**", ".env*"] },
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
