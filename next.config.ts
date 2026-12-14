import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the tracing root so a lockfile in a parent directory can't confuse us.
  outputFileTracingRoot: import.meta.dirname,
};

export default nextConfig;
