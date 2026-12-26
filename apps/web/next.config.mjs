export default {
  ...(process.env.STANDARD_BUILD
    ? { output: "standalone", experimental: { cpus: 1 } }
    : {}),
  devIndicators: false,
  poweredByHeader: false,
  async rewrites() {
    return ["/api/v1/:path*", "/health/:path*"].map((source) => ({
      source,
      destination:
        (process.env.STANDARD_BUILD
          ? "http://control-api:4000"
          : "http://127.0.0.1:4000") + source,
    }));
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline' " +
              (process.env.NODE_ENV === "development" ? "'unsafe-eval' " : "") +
              "; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'; connect-src 'self' ws://127.0.0.1:3000 ws://127.0.0.1:4000 ws://127.0.0.1:4300",
          },
        ],
      },
    ];
  },
};
