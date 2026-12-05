import path from "node:path";
import type { NextConfig } from "next";

// Backend origin (no trailing slash, no /api/v1). Server-side only: read when
// the config loads, so set it before `next dev` / `next build`.
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:5000").replace(/\/+$/, "");

// `next dev` only: other host names the dashboard is opened from (e.g. the LAN
// IP in password-reset links, STUDIO_URL=http://10.10.28.45:3000). Next 16
// blocks its dev resources for unlisted hosts, which leaves pages
// non-interactive. Comma-separated hosts, no scheme or port.
const ALLOWED_DEV_ORIGINS = (process.env.ALLOWED_DEV_ORIGINS || "")
  .split(",")
  .map((h) => h.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  allowedDevOrigins: ALLOWED_DEV_ORIGINS,

  // Pin the Turbopack root to this app. When inferred, a stale cache made
  // `next dev` panic with "Next.js package not found" (2026-12-05).
  turbopack: {
    root: path.resolve(__dirname),
  },

  experimental: {
    // Timeout of the /api/v1 rewrite proxy (default 30 s, global: Next has no
    // per-route setting). Meditation audio uploads (P7, up to 200 MB) need
    // more: after the last byte the backend probes the file and stores it
    // (S3 in production) before answering. The transfer itself is still
    // capped by Node's 300 s requestTimeout on the Next and backend servers.
    proxyTimeout: 10 * 60_000,
    // Next caps proxied request bodies at 10 MB by default: a larger upload is
    // cut off at 10 MiB and the request hangs (seen in the P7 spike). Room for
    // the backend's 200 MB audio limit plus the multipart overhead; the
    // backend still enforces its own limits (413).
    proxyClientMaxBodySize: "210mb",
  },

  // Same-origin proxy: the browser calls /api/v1/* on the dashboard origin and
  // Next forwards it to the backend. This keeps the admin refresh cookie
  // (httpOnly, SameSite=Lax, Path=/api/v1/admin/auth) first-party and avoids CORS.
  async rewrites() {
    return [
      {
        source: "/api/v1/:path*",
        destination: `${BACKEND_URL}/api/v1/:path*`,
      },
    ];
  },

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**",
      },
      {
        protocol: "http",
        hostname: "**",
      },
    ],
  },
};

export default nextConfig;
