import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";

export default async function nextConfig(phase: string): Promise<NextConfig> {
  const models = phase === PHASE_PRODUCTION_BUILD
    ? await (await import("./scripts/pack-workstation.mjs")).packWorkstation()
    : {};

  return {
    devIndicators: false,
    reactStrictMode: false,
    env: {
      FOLIO_MODELS: JSON.stringify(models),
      NEXT_PUBLIC_FOLIO_STUDIES: process.env.FOLIO_STUDIES === "1" ? "1" : "0",
    },
    outputFileTracingExcludes: { "/*": ["./raw/hands-e/**/*"] },
    async headers() {
      return [{
        source: "/glbs/packed/:version/:file",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      }];
    },
  };
}
