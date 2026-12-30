import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The local development database loads its own WebAssembly files.
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
