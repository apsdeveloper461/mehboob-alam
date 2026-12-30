import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // CMS uploads go through a server action. Vercel itself stops at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Share images read the fonts and covers from disk.
  outputFileTracingIncludes: { "/**": ["./assets/*.woff", "./public/og/stack.webp", "./public/projects/*/cover*.webp"] },
  images: {
    formats: ["image/avif", "image/webp"],
    // 90 is for covers and screenshots, where small interface text has to stay sharp.
    qualities: [75, 90],
    localPatterns: [{ pathname: "/projects/**" }, { pathname: "/intro/**" }, { pathname: "/media/**" }, { pathname: "/mehboob-alam-portrait.webp" }],
    minimumCacheTTL: 2_678_400,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      // Films are a few megabytes, so browsers keep them for a week.
      { source: "/projects/:slug/:file(film.*)", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/intro/:file(film.*)", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
  // Addresses from the 2024 version of this site.
  async redirects() {
    const old = ["apscodenotes", "medical-store", "student-database", "mern-chat", "lms-cpp", "car-rental"];
    return [
      ...old.map((slug, i) => ({ source: `/project/${i + 1}`, destination: `/work/${slug}`, permanent: true })),
      { source: "/projects", destination: "/work", permanent: true },
    ];
  },
};

export default config;
