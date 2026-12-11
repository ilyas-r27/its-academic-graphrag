import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Vercel Services does not route /_next/image; the brand images are small static files anyway.
  images: { unoptimized: true },
  partialPrefetching: true,
};

export default nextConfig;
