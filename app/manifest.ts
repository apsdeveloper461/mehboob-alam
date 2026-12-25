import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mehboob Alam",
    short_name: "Mehboob",
    start_url: "/",
    display: "minimal-ui",
    background_color: "#eef3f8",
    theme_color: "#eef3f8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
