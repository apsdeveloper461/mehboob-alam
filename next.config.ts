import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";

/**
 * The policy for the public pages. They are built ahead of time, so they can't
 * carry a per-visit nonce, and Next.js needs inline scripts. The policy still
 * limits where scripts, frames and requests may come from, and blocks plugins,
 * <base> tricks and other sites framing the pages. /admin gets a stricter one,
 * with a nonce, from proxy.ts.
 */
const sitePolicy = [
  "default-src 'self'",
  // Vercel Analytics loads from this site in production and from va.vercel-scripts.com elsewhere.
  `script-src 'self' 'unsafe-inline' https://app.cal.com https://va.vercel-scripts.com https://vercel.live${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://i.ytimg.com https://vercel.live https://vercel.com",
  "font-src 'self' data: https://vercel.live",
  "media-src 'self' blob:",
  // EmailJS sends the contact form; Cal.com's booking widget; Vercel's preview toolbar.
  `connect-src 'self' https://api.emailjs.com https://app.cal.com https://vercel.live wss://ws-us3.pusher.com${dev ? " ws: wss:" : ""}`,
  "frame-src https://app.cal.com https://cal.com https://www.youtube-nocookie.com https://vercel.live",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  ...(dev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const config: NextConfig = {
  poweredByHeader: false,
  // CMS uploads go through a server action. Vercel itself stops at 4.5 MB.
  experimental: { serverActions: { bodySizeLimit: "4.5mb" } },
  // Share images and document PDFs read the fonts, covers and logos from disk.
  outputFileTracingIncludes: { "/**": ["./assets/*.woff", "./public/og/stack.webp", "./public/projects/*/cover*.webp", "./public/email/*.png"] },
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
          // Browsers that have seen the site once only ever use https for it, for two years.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
      // The admin and the portal get a stricter policy with a fresh nonce from proxy.ts.
      { source: "/((?!admin(?:/|$)|portal(?:/|$)).*)", headers: [{ key: "Content-Security-Policy", value: sitePolicy }] },
      // Films are a few megabytes, so browsers keep them for a week.
      { source: "/projects/:slug/:file(film.*)", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/intro/:file(film.*)", headers: [{ key: "Cache-Control", value: "public, max-age=604800" }] },
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/portal/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      { source: "/portal", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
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
