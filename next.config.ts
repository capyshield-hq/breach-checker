import type { NextConfig } from "next";

// Set by actions/configure-pages in CI ("/zero-leak" for a project site, "" for a custom domain)
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
