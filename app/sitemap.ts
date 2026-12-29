import type { MetadataRoute } from "next";
import { getContent } from "@/lib/content";
import { FILMS_ADDED, filmOf, INTRO } from "@/lib/films";
import { absolute, SITE_URL } from "@/lib/site";
import { toolPages } from "@/lib/tools";

export const revalidate = 3600;

/** When the prices page last changed. Move it on when the packages change. */
const HIRE_CHANGED = "2026-12-29";

/** Next.js writes these values as they are, and one bare "&" makes Google reject the whole file. */
const xml = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const file = (path: string) => xml(absolute(path));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { projects, updatedAt } = await getContent();
  const published = projects.filter((p) => p.published);
  const filmsAdded = new Date(FILMS_ADDED).toISOString();
  return [
    {
      url: SITE_URL,
      lastModified: [updatedAt, filmsAdded].sort().at(-1),
      priority: 1,
      videos: [{ title: xml(INTRO.title), description: xml(INTRO.description), thumbnail_loc: file(INTRO.cover), content_loc: file(INTRO.src), duration: INTRO.seconds }],
    },
    { url: `${SITE_URL}/work`, lastModified: updatedAt, priority: 0.9 },
    { url: `${SITE_URL}/hire`, lastModified: HIRE_CHANGED, priority: 0.9 },
    ...published.map((p) => {
      const film = filmOf(p.slug);
      const changed = [p.changed, film ? filmsAdded : ""].sort().at(-1);
      return {
        url: `${SITE_URL}/work/${p.slug}`,
        // Only given when it is known. Search engines stop trusting dates that change for no reason.
        ...(changed && { lastModified: changed }),
        priority: p.featured ? 0.8 : 0.5,
        images: [p.cover, ...p.gallery.map((g) => g.src)].filter(Boolean).map(file),
        ...(film &&
          p.cover && {
            videos: [{ title: xml(`${p.title}, a short film`), description: xml(p.tagline), thumbnail_loc: file(p.cover), content_loc: file(film.src), duration: film.seconds }],
          }),
      };
    }),
    ...toolPages(published).map((t) => ({ url: `${SITE_URL}/work/with/${t.slug}`, priority: 0.4 })),
  ];
}
