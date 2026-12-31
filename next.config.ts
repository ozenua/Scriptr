import path from "node:path";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project. Without it, Next.js picks up a
  // stray lockfile in a parent folder and treats that folder as the root.
  outputFileTracingRoot: path.join(__dirname),
  // Timeline was folded into Progress. Topic pages were removed: study notes keep
  // tags for search only, so old topic links go to search filtered by that tag.
  async redirects() {
    return [
      { source: "/timeline", destination: "/progress", permanent: false },
      { source: "/topics", destination: "/notes", permanent: false },
      { source: "/topics/:id", destination: "/search?topic=:id", permanent: false },
    ];
  },
};

export default nextConfig;
