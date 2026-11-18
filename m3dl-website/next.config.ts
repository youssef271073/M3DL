import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()' },
      { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
      // Next.js injects inline bootstrap/RSC scripts, so script-src needs
      // 'unsafe-inline'; the site renders zero user-supplied HTML (static
      // pages, no forms/API), which keeps the XSS surface minimal.
      { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'" },
    ] }];
  },
  // Pin the workspace root to this directory so Next doesn't get confused by
  // the repo-root lockfile when the marketing site deploys on its own.
  turbopack: {
    root: import.meta.dirname,
  },
};

export default nextConfig;
