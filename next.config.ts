import type { NextConfig } from "next";
import bundleAnalyzer from "@next/bundle-analyzer";

// Run `ANALYZE=true npm run build` to open an interactive treemap of
// the bundle. The analyzer is wrapped so production builds never include
// the visualizer overhead.
const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

// Baseline security headers for every route. The CSP is intentionally
// limited to directives that don't restrict script/style sources, so
// Clerk's hosted scripts keep working; it blocks framing (clickjacking),
// plugins and <base> hijacking.
export const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // Optimize package imports for libraries that ship many barrel exports.
  // Lucide already imports named; this catches Recharts and others that
  // don't tree-shake by default.
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
};

export default withBundleAnalyzer(nextConfig);
