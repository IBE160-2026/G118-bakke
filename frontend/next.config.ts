import type { NextConfig } from "next";

// Single origin (AD-2): the browser only calls relative /api/* URLs, and Next rewrites
// them to the backend. API_INTERNAL_URL is a Docker build arg; rewrites are fixed at
// build time. Under `next dev` on the host the backend runs on localhost:8000 (AD-27).
const apiInternalUrl = (
  process.env.API_INTERNAL_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : "http://backend:8000")
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiInternalUrl}/api/:path*` }];
  },
};

export default nextConfig;
