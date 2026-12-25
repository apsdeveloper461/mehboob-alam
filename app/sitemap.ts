import type { MetadataRoute } from "next";
import { getContent } from "@/lib/content";
import { absolute, SITE_URL } from "@/lib/site";
import { toolPages } from "@/lib/tools";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects, updatedAt } = await getContent();
  const published = projects.filter((p) => p.published);
  return [
    { url: SITE_URL, lastModified: updatedAt, priority: 1 },
    { url: `${SITE_URL}/work`, lastModified: updatedAt, priority: 0.9 },
    ...published.map((p) => ({
      url: `${SITE_URL}/work/${p.slug}`,
      // Only given when it is known. Search engines stop trusting dates that change for no reason.
      ...(p.changed && { lastModified: p.changed }),
      priority: p.featured ? 0.8 : 0.5,
      images: [p.cover, ...p.gallery.map((g) => g.src)].filter(Boolean).map(absolute),
    })),
    ...toolPages(published).map((t) => ({ url: `${SITE_URL}/work/with/${t.slug}`, priority: 0.4 })),
  ];
}
