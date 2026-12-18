import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep mammoth outside the server bundle — it loads its internals via
  // require at runtime.
  serverExternalPackages: ["mammoth"],
};

export default nextConfig;
