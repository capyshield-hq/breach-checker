import type { NextConfig } from "next";

// Set by actions/configure-pages in CI ("/breach-checker" for a project site, "" for a custom domain)
const basePath = process.env.PAGES_BASE_PATH ?? "";

// Pages caches files for 10 minutes. Data URLs carry the build id so a deploy never mixes
// a fresh page with a stale filter (or a stale filter with fresh bloom-meta.json).
const dataVersion = process.env.GITHUB_SHA?.slice(0, 12) ?? String(Date.now());

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_DATA_VERSION: dataVersion },
};

export default nextConfig;
