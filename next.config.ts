import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export default async function nextConfig(phase: string): Promise<NextConfig> {
  const models = phase === PHASE_PRODUCTION_BUILD
    ? await (await import("./scripts/pack-workstation.mjs")).packWorkstation()
    : {};

  return {
    devIndicators: false,
    reactStrictMode: false,
    env: { FOLIO_MODELS: JSON.stringify(models) },
    outputFileTracingExcludes: { "/*": ["./raw/hands-e/**/*"] },
    async headers() {
      return [{
        source: "/glbs/packed/:version/:file",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      }];
    },
  };
}
