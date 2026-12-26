import type { MetadataRoute } from "next";
import { getContent } from "@/lib/content";
import { FILMS_ADDED, filmOf } from "@/lib/films";
import { absolute, SITE_URL } from "@/lib/site";
import { toolPages } from "@/lib/tools";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects, updatedAt } = await getContent();
  const published = projects.filter((p) => p.published);
  return [
    { url: SITE_URL, lastModified: updatedAt, priority: 1 },
    { url: `${SITE_URL}/work`, lastModified: updatedAt, priority: 0.9 },
    ...published.map((p) => {
      const film = filmOf(p.slug);
      const changed = [p.changed, film ? new Date(FILMS_ADDED).toISOString() : ""].sort().at(-1);
      return {
        url: `${SITE_URL}/work/${p.slug}`,
        // Only given when it is known. Search engines stop trusting dates that change for no reason.
        ...(changed && { lastModified: changed }),
        priority: p.featured ? 0.8 : 0.5,
        images: [p.cover, ...p.gallery.map((g) => g.src)].filter(Boolean).map(absolute),
        ...(film &&
          p.cover && {
            videos: [{ title: `${p.title}, a short film`, description: p.tagline, thumbnail_loc: absolute(p.cover), content_loc: absolute(film.src), duration: film.seconds }],
          }),
      };
    }),
    ...toolPages(published).map((t) => ({ url: `${SITE_URL}/work/with/${t.slug}`, priority: 0.4 })),
  ];
}
