import type { MetadataRoute } from "next";
import { getContent } from "@/lib/content";
import { absolute, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects, updatedAt } = await getContent();
  return [
    { url: SITE_URL, lastModified: updatedAt, priority: 1 },
    { url: `${SITE_URL}/work`, lastModified: updatedAt, priority: 0.9 },
    ...projects
      .filter((p) => p.published)
      .map((p) => ({
        url: `${SITE_URL}/work/${p.slug}`,
        lastModified: updatedAt,
        priority: p.featured ? 0.8 : 0.5,
        images: [p.cover, ...p.gallery.map((g) => g.src)].filter(Boolean).map(absolute),
      })),
  ];
}
