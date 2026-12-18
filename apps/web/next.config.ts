import type { NextConfig } from "next";

// Server-only origin of the API. Rewrites are resolved at build time, so image builds must
// receive it as a build argument. Unset means the browser talks to NEXT_PUBLIC_API_URL directly.
function resolveApiOrigin(): string | undefined {
  const raw = process.env.API_ORIGIN?.trim();
  if (!raw) {
    return undefined;
  }

  const url = new URL(raw);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("API_ORIGIN must use HTTP or HTTPS");
  }
  return url.origin;
}

const apiOrigin = resolveApiOrigin();

const nextConfig: NextConfig = {
  output: "standalone",
  async rewrites() {
    if (!apiOrigin) {
      return [];
    }

    return [{ source: "/api/v1/:path*", destination: `${apiOrigin}/api/v1/:path*` }];
  },
};

export default nextConfig;
