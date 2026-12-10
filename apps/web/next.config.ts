import type { NextConfig } from "next";

const apiUrl = process.env.API_URL ?? "http://localhost:4000";

const config: NextConfig = {
  transpilePackages: ["@virallens/contracts"],
  // Same-origin proxy: the browser only ever talks to the Next origin, so the
  // HTTP-only session cookie is first-party and no CORS/third-party-cookie issues arise.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default config;
