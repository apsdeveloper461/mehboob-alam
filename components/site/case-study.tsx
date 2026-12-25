import Link from "next/link";
import { KIND_LABELS, type Project } from "@/lib/content/schema";
import { layersOf, toCard, toolsOf } from "@/lib/projects";
import { absolute, formatMonth, SITE_URL } from "@/lib/site";
import { Gallery } from "./gallery";
import { JsonLd } from "./json-ld";
import { LayerList } from "./layer-key";
import { StackExplorer } from "./stack-explorer";
import { Video } from "./video";
import { Cover, WorkCard } from "./work-card";

/** The full page for one project. The CMS shows drafts with the same component. */
export function CaseStudy({ project, projects }: { project: Project; projects: Project[] }) {
  const card = toCard(project);
  const layers = layersOf(project);
  const at = projects.findIndex((p) => p.slug === project.slug);
  const related = [...projects.slice(at + 1), ...projects.slice(0, Math.max(0, at))].filter((p) => p.kind === project.kind).slice(0, 2);
  const canExplode = layers.length >= 3 && project.gallery.length > 0;
  const url = `${SITE_URL}/work/${project.slug}`;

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
              keywords: toolsOf(project).join(", "),
              ...(project.live
                ? { applicationCategory: "WebApplication", operatingSystem: "Web", sameAs: project.live }
                : { programmingLanguage: toolsOf(project)[0], codeRepository: project.repos[0]?.url }),
            },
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
      <header className="shell pb-12 pt-8 md:pt-12">
        <Link href="/work" className="link text-ink-soft">
          All work
        </Link>
        <h1 className="display mt-6 max-w-[14ch] text-[clamp(2.6rem,8vw,6.5rem)]">{project.title}</h1>
        <div className="mt-6 grid items-end gap-x-16 gap-y-8 lg:grid-cols-[1.4fr_1fr]">
          <p className="max-w-[34ch] text-2xl leading-snug md:text-3xl md:leading-snug">{project.tagline}</p>
          <div className="flex flex-wrap gap-4 lg:justify-end">
            {project.live && (
              <a href={project.live} target="_blank" rel="noopener" className="btn btn-solid">
                Open the live site
              </a>
            )}
            {project.repos.map((r) => (
              <a key={r.url} href={r.url} target="_blank" rel="noopener" className="btn btn-line">
                {project.repos.length > 1 ? `${r.label} on GitHub` : "Code on GitHub"}
              </a>
            ))}
          </div>
        </div>
      </header>

      <div className="shell">
        <Cover project={card} sizes="(max-width: 1376px) 92vw, 1264px" priority />
      </div>

      <div className="shell grid gap-x-16 gap-y-12 py-16 md:py-24 lg:grid-cols-[1.4fr_1fr]">
        <div className="max-w-[62ch] space-y-5 text-xl leading-relaxed">
          {(project.description || project.tagline).split(/\n{2,}/).map((p) => (
            <p key={p}>{p}</p>
          ))}
          {project.features.length > 0 && (
            <>
              <h2 className="display-sm pt-6 text-3xl">What it does</h2>
              <ul className="border-b border-line text-lg">
                {project.features.map((feature) => (
                  <li key={feature} className="border-t border-line py-3">
                    {feature}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <dl className="h-fit space-y-6">
          {project.role && (
            <div>
              <dt className="font-bold">My part</dt>
              <dd className="mt-1">{project.role}</dd>
            </div>
          )}
          <div>
            <dt className="font-bold">Started</dt>
            <dd className="mt-1">{formatMonth(project.date)}</dd>
          </div>
          <div>
            <dt className="font-bold">Type</dt>
            <dd className="mt-1">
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
      </div>

      {layers.length > 0 && (
        <section className="bg-paper py-16 md:py-24">
          <div className={`shell ${canExplode ? "grid items-center gap-x-10 gap-y-10 lg:grid-cols-2" : ""}`}>
            <div>
              <h2 className="display text-4xl md:text-6xl">How it&rsquo;s built</h2>
              <div className="mt-10">
                <LayerList layers={project.layers} />
              </div>
            </div>
            {canExplode && (
              <StackExplorer
                items={[{ slug: project.slug, title: project.title, layers: project.layers, screen: project.gallery[0], tile: card.tile }]}
              />
            )}
          </div>
        </section>
      )}

      {(project.gallery.length > 0 || project.video) && (
        <section className="shell space-y-8 py-16 md:py-24">
          <h2 className="display text-4xl md:text-6xl">{project.gallery.length > 0 ? "Screens" : "Demo"}</h2>
          {project.video && <Video url={project.video} title={project.title} poster={project.cover || card.tile} />}
          {project.gallery.length > 0 && <Gallery shots={project.gallery} />}
        </section>
      )}

      {related.length > 0 && (
        <section className="border-t border-line">
          <div className="shell py-16 md:py-24">
            <h2 className="display text-4xl md:text-6xl">More {KIND_LABELS[project.kind].toLowerCase()}</h2>
            <div className="mt-12 grid gap-x-12 gap-y-14 md:grid-cols-2">
              {related.map((p) => (
                <WorkCard key={p.slug} project={toCard(p)} sizes="(max-width: 768px) 92vw, 44vw" />
              ))}
            </div>
          </div>
        </section>
      )}
    </article>
  );
}
