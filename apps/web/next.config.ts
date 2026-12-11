import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  transpilePackages: ["@virallens/contracts"],
  // Answers can take a while (retrieval + LLM); the default dev-proxy timeout is 30s.
  // Uploads go through this proxy too: Next buffers proxied bodies and silently stalls past 10 MB by default.
  // Keep this a little above the API MAX_UPLOAD_MB (50) so oversize files get the API's clear FILE_TOO_LARGE error.
  experimental: { proxyTimeout: 120_000, proxyClientMaxBodySize: "55mb" },
  // Same-origin proxy: the browser only ever talks to the Next origin, so the
  // HTTP-only session cookie is first-party and no CORS/third-party-cookie issues arise.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
