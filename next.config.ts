import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project. Without it, Next.js picks up a
  // stray lockfile in a parent folder and treats that folder as the root.
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
