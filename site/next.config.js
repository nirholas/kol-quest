/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Each build worker loads the full wallet data. The default is one per core,
  // which runs out of memory on build machines with many cores.
  experimental: { cpus: 2 },
  // The repo root also carries a package-lock.json (for the scrapers), so Next
  // otherwise infers the wrong workspace root for this app and warns on build.
  turbopack: { root: __dirname },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "pbs.twimg.com" },
      { protocol: "https", hostname: "abs.twimg.com" },
      { protocol: "https", hostname: "**.githubusercontent.com" },
      { protocol: "https", hostname: "dd.dexscreener.com" },
      { protocol: "https", hostname: "gmgn.ai" },
      { protocol: "https", hostname: "*.gmgn.ai" },
    ],
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "img-src 'self' data: https:",
      "font-src 'self' data: https://fonts.gstatic.com",
      "connect-src 'self' https:",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; ");

    return [
      {
        // x402 discovery: advertise the discovery document on all responses
        source: "/(.*)",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Content-Security-Policy", value: csp },
          {
            key: "Link",
            value: '</.well-known/x402.json>; rel="x402-discovery"',
          },
        ],
      },
    ];
  },
};

module.exports = nextConfig;
