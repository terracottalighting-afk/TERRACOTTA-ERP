import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: { position: "bottom-right" },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
  serverExternalPackages: ["@sparticuz/chromium"],
  outputFileTracingIncludes: {
    "/**/pdf": ["./node_modules/@sparticuz/chromium/bin/**"],
    "/*": ["./node_modules/playwright-core/browsers.json"]
  },
  experimental: {
    agentUpgrade: "security",
    serverActions: {
      // Leave room for multipart fields around a 25 MB product image.
      bodySizeLimit: "26mb"
    }
  },
  reactStrictMode: true
};

export default nextConfig;
