import Link from "next/link";
import type { CSSProperties } from "react";
import { KIND_LABELS, type Project } from "@/lib/content/schema";
import { FILMS_ADDED } from "@/lib/films";
import { layersOf, toCard, toolsOf } from "@/lib/projects";
import { absolute, formatMonth, SITE_URL } from "@/lib/site";
import { toolPages, toolSlug } from "@/lib/tools";
import { FilmCover, WatchButton } from "./film";
import { Gallery } from "./gallery";
import { Heading } from "./heading";
import { JsonLd } from "./json-ld";
import { LayerList } from "./layer-key";
import { StackExplorer } from "./stack-explorer";
import { StarMark } from "./star-mark";
import { Video } from "./video";
import { Cover, CoverPicture, WorkCard } from "./work-card";

/** The full page for one project. The CMS shows drafts with the same component. */
export function CaseStudy({ project, projects }: { project: Project; projects: Project[] }) {
  const card = toCard(project);
  const layers = layersOf(project);
  const at = projects.findIndex((p) => p.slug === project.slug);
  const others = [...projects.slice(at + 1), ...projects.slice(0, Math.max(0, at))];
  const next = others[0];
  const related = others.filter((p) => p.kind === project.kind && p !== next).slice(0, 3);
  const canExplode = layers.length >= 3 && project.gallery.length > 0;
  const url = `${SITE_URL}/work/${project.slug}`;
  const { film } = card;
  const pages = new Map(toolPages(projects).flatMap((t) => toolsOf(project).filter((name) => toolSlug(name) === t.slug).map((name) => [name, `/work/with/${t.slug}`] as const)));

  return (
    <article>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": project.live ? "SoftwareApplication" : "SoftwareSourceCode",
              name: project.title,
              description: project.description || project.tagline,
              url,
              image: absolute(project.cover || card.tile),
              dateCreated: project.date,
              author: { "@id": `${SITE_URL}/#person` },
              ...(film && { video: { "@id": `${url}#film` } }),
              keywords: toolsOf(project).join(", "),
              ...(project.live
                ? { applicationCategory: "WebApplication", operatingSystem: "Web", sameAs: project.live }
                : { programmingLanguage: toolsOf(project)[0], codeRepository: project.repos[0]?.url }),
            },
            ...(film
              ? [
                  {
                    "@type": "VideoObject",
                    "@id": `${url}#film`,
                    name: `${project.title}, a short film`,
                    description: project.tagline,
                    thumbnailUrl: absolute(project.cover || card.tile),
                    contentUrl: absolute(film.src),
                    uploadDate: FILMS_ADDED,
                    duration: `PT${film.seconds}S`,
                    inLanguage: "en",
                    creator: { "@id": `${SITE_URL}/#person` },
                  },
                ]
              : []),
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "All work", item: `${SITE_URL}/work` },
                { "@type": "ListItem", position: 3, name: project.title, item: url },
              ],
            },
          ],
        }}
      />
      <header className="shell pb-10 pt-8 md:pt-12">
        <Link href="/work" className="underline-grow inline-block py-2 text-ink-soft">
          All work
        </Link>
        <Heading as="h1" className="display mt-6 max-w-[14ch] text-[clamp(2.6rem,9vw,7.5rem)]">
          {project.title}
        </Heading>
        <div className="mt-7 grid items-end gap-x-16 gap-y-8 lg:grid-cols-[1.4fr_1fr]">
          <p className="max-w-[34ch] text-xl leading-snug sm:text-2xl md:text-3xl md:leading-snug">{project.tagline}</p>
          <div className="flex flex-wrap gap-4 lg:justify-end">
            {film && <WatchButton length={film.length} />}
            {project.live && (
              <a href={project.live} target="_blank" rel="noopener" data-magnet className="btn btn-solid">
                Open the live site
              </a>
            )}
            {project.repos.map((r) => (
              <a key={r.url} href={r.url} target="_blank" rel="noopener" data-magnet className="btn btn-line">
                {project.repos.length > 1 ? `${r.label} on GitHub` : "Code on GitHub"}
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="shell">
        <div className="arrive" data-tilt style={{ "--round": "1.5rem" } as CSSProperties}>
          {film ? (
            <FilmCover slug={project.slug} title={project.title} film={film}>
              <CoverPicture project={card} sizes="(max-width: 1376px) 92vw, 1264px" priority />
            </FilmCover>
          ) : (
            <Cover project={card} sizes="(max-width: 1376px) 92vw, 1264px" priority />
          )}
        </div>
      </div>

      <div className="shell grid gap-x-16 gap-y-12 py-16 md:py-24 lg:grid-cols-[1fr_1.9fr]">
        <dl className="grid h-fit grid-cols-2 gap-6 lg:sticky lg:top-28 lg:grid-cols-1" data-reveal>
          {project.role && (
            <div className="col-span-2 lg:col-span-1">
              <dt className="font-bold">My part</dt>
              <dd className="mt-1 text-ink-soft">{project.role}</dd>
            </div>
          )}
          <div>
            <dt className="font-bold">Started</dt>
            <dd className="mt-1 text-ink-soft">{formatMonth(project.date)}</dd>
          </div>
          <div>
            <dt className="font-bold">Type</dt>
            <dd className="mt-1 text-ink-soft">
              {KIND_LABELS[project.kind]}
              {project.isFork && ", forked from another repository"}
            </dd>
          </div>
          {project.docs && (
            <div>
              <dt className="font-bold">Report</dt>
              <dd className="mt-1">
                <a href={project.docs} target="_blank" rel="noopener" className="link">
                  Read the project report
                </a>
              </dd>
            </div>
          )}
        </dl>
        <div className="max-w-[62ch]">
          <div className="space-y-5 text-lg leading-relaxed sm:text-xl md:text-2xl md:leading-relaxed" data-reveal>
            {(project.description || project.tagline).split(/\n{2,}/).map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          {project.features.length > 0 && (
            <>
              <Heading className="display-sm mt-14 text-3xl md:text-4xl">What it does</Heading>
              <ul className="mt-6 border-b border-line text-lg">
                {project.features.map((feature, i) => (
                  <li key={feature} data-reveal="left" className="group flex items-center gap-4 border-t border-line py-4" style={{ "--i": i } as CSSProperties}>
                    <StarMark className="size-4 shrink-0 text-cobalt transition-transform duration-700 ease-glide group-hover:rotate-180" />
                    {feature}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {layers.length > 0 && (
        <section className="bg-paper py-16 md:py-24">
          <div className={`shell ${canExplode ? "grid items-center gap-x-10 gap-y-10 lg:grid-cols-2" : ""}`}>
            <div>
              <Heading className="display text-4xl md:text-7xl">How it’s built</Heading>
              <div className="mt-10">
                <LayerList layers={project.layers} pages={pages} />
              </div>
            </div>
            {canExplode && <StackExplorer item={{ slug: project.slug, title: project.title, layers: project.layers, screen: project.gallery[0] }} />}
          </div>
        </section>
      )}

      {(project.gallery.length > 0 || project.video) && (
        <section className="shell space-y-10 py-16 md:py-24">
          <Heading className="display text-4xl md:text-7xl">{project.gallery.length > 0 ? "Screens" : "Demo"}</Heading>
          {project.video && <Video url={project.video} title={project.title} poster={project.cover || card.tile} />}
          {project.gallery.length > 0 && <Gallery shots={project.gallery} lead={project.kind !== "practice"} />}
        </section>
      )}

      {related.length > 0 && (
        <section className="border-t border-line">
          <div className="shell py-16 md:py-24">
            <Heading className="display text-4xl md:text-6xl">{project.kind === "product" ? "More of my own products" : `More ${KIND_LABELS[project.kind].toLowerCase()}`}</Heading>
            <ul className="mt-12 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
              {related.map((p, i) => (
                <li key={p.slug} data-reveal="tip" style={{ "--i": i } as CSSProperties}>
                  <WorkCard project={toCard(p)} size="sm" sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      {next && (
        <Link href={`/work/${next.slug}`} data-layer={layersOf(next)[0] ?? "interface"} className="fill-row group block border-t border-line">
          <div className="shell flex items-center justify-between gap-8 py-14 md:py-20">
            <div>
              <p className="fill-soft text-lg text-ink-soft">Next project</p>
              <p className="display mt-2 text-4xl transition-transform duration-500 ease-glide md:text-7xl md:group-hover:translate-x-4">{next.title}</p>
            </div>
            <StarMark className="size-12 shrink-0 transition-transform duration-700 ease-glide group-hover:rotate-180 md:size-20" />
          </div>
        </Link>
      )}
    </article>
  );
}
