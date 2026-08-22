import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/mist",
  assetPrefix: "/mist",
  trailingSlash: true,
  reactStrictMode: false,
};

export default nextConfig;
