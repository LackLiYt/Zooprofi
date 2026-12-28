import type { NextConfig } from "next";

function getSupabaseImageHostnames(): string[] {
  const hosts = new Set<string>(["ddddzrqoffmnpdltcrkr.supabase.co"]);
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (envUrl) {
    try {
      const parsed = new URL(envUrl);
      if (parsed.hostname) hosts.add(parsed.hostname);
    } catch {
      // Ignore malformed env value during config load
    }
  }
  return Array.from(hosts);
}

const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    proxyClientMaxBodySize: "12mb",
    staleTimes: {
      dynamic: 30,
    },
  },
  images: {
    formats: ["image/avif", "image/webp"],
    remotePatterns: getSupabaseImageHostnames().map((hostname) => ({
      protocol: "https" as const,
      hostname,
      pathname: "/storage/v1/**",
    })),
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(self)",
          },
        ],
      },
      {
        source: "/(admin|account|checkout|login|signup)/:path*",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
      {
        source: "/(admin|account|checkout|login|signup)",
        headers: [{ key: "X-Frame-Options", value: "DENY" }],
      },
    ];
  },
};

export default nextConfig;
