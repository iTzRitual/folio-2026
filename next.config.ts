import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  reactStrictMode: false,
  outputFileTracingExcludes: { "/*": ["./raw/hands-e/**/*"] },
};

export default nextConfig;
