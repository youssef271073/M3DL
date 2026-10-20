import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this directory so Next doesn't get confused by
  // the repo-root lockfile when the marketing site deploys on its own.
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
