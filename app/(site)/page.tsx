import type { Metadata } from "next";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CareerChart } from "@/components/site/career-chart";
import { Heading } from "@/components/site/heading";
import { Headline } from "@/components/site/headline";
import { LayerStory } from "@/components/site/layer-story";
import { LitText } from "@/components/site/lit-text";
import { Marquee } from "@/components/site/marquee";
import { Portrait } from "@/components/site/portrait";
import { StackedWork } from "@/components/site/stacked-work";
import { StarMark } from "@/components/site/star-mark";
import { WorkCard, WorkPanel } from "@/components/site/work-card";
import { getContent } from "@/lib/content";
import { LAYERS, type Experience } from "@/lib/content/schema";
import { toCard } from "@/lib/projects";
import { formatRange } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const { seo, profile } = await getContent();
  return {
    title: { absolute: seo.title },
    description: seo.description,
    keywords: seo.keywords,
    authors: [{ name: profile.name }],
    alternates: { canonical: "/" },
    openGraph: { type: "profile", url: "/", title: seo.title, description: seo.description, siteName: profile.name },
    twitter: { card: "summary_large_image", title: seo.title, description: seo.description },
  };
}

function Timeline({ title, items }: { title: string; items: Experience[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h3 className="display-sm mb-8 text-3xl" data-reveal>
        {title}
      </h3>
      <ol className="timeline space-y-11">
        {items.map((e) => (
          <li key={e.id} className="relative" data-reveal>
            <StarMark className="timeline-dot" />
            <p className="text-base text-ink-soft">{formatRange(e.start, e.end, e.type === "education")}</p>
            <h4 className="mt-1 text-2xl font-bold leading-snug">{e.role}</h4>
            <p className="text-lg">
              {e.org}
              {e.location && <span className="text-ink-soft">, {e.location}</span>}
            </p>
            {e.points.length > 0 && (
              <ul className="mt-3 max-w-[60ch] space-y-1.5">
                {e.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** How many projects get a full panel. The rest of the featured ones follow as cards. */
const PANELS = 5;

export default async function Home() {
  const { copy, profile, projects, experience, skills, services } = await getContent();
  const published = projects.filter((p) => p.published);
  const featured = published.filter((p) => p.featured).slice(0, PANELS + 3);
  const cards = featured.slice(PANELS).map(toCard);
  const stacks = published
    .filter((p) => p.inHero && (p.gallery.length > 0 || p.cover))
    .slice(0, 6)
    .map((p) => ({ slug: p.slug, title: p.title, layers: p.layers, screen: p.gallery[0] ?? { src: p.cover, alt: p.title } }));
  const jobs = (type: Experience["type"]) => experience.filter((e) => e.type === type);
  const facts = [
    { n: published.length, label: "projects on this site" },
    { n: published.filter((p) => p.kind === "client").length, label: "built for clients" },
    { n: Object.values(skills).flat().length, label: "tools I work with" },
  ].filter((f) => f.n > 0);

  return (
    <>
      <section className="shell grid items-center gap-x-10 gap-y-14 pb-16 pt-8 md:pt-12 lg:min-h-[calc(100dvh-10rem)] lg:grid-cols-[1.25fr_1fr] lg:pb-20 lg:pt-4">
        <div className="hero-copy relative z-10">
          <Headline name={profile.name} line={profile.headline} />
          <p className="mt-7 max-w-[34rem] text-xl leading-relaxed">{profile.intro}</p>
          <div className="mt-9 flex flex-wrap gap-4">
            <Link href="/work" data-magnet className="btn btn-solid">
              See the work
            </Link>
            <Link href="/#contact" data-magnet className="btn btn-line">
              Contact me
            </Link>
          </div>
        </div>
        {profile.photo && (
          <Portrait photo={profile.photo} alt={profile.photoAlt || profile.name} work={featured.filter((p) => p.cover).map(toCard)} />
        )}
      </section>

      <Marquee skills={skills} />

      <section id="work" className="shell py-20 md:py-28">
        <Heading className="display mb-12 text-5xl md:mb-16 md:text-8xl">{copy.workHeading}</Heading>
        <StackedWork>
          {featured.slice(0, PANELS).map((p) => (
            <WorkPanel key={p.slug} project={toCard(p)} role={p.role} />
          ))}
        </StackedWork>
        {cards.length > 0 && (
          <ul className="mt-20 grid gap-x-10 gap-y-14 md:mt-28 md:grid-cols-3">
            {cards.map((p, i) => (
              <li key={p.slug} data-reveal="tip" style={{ "--i": i } as CSSProperties}>
                <WorkCard project={p} sizes="(max-width: 768px) 92vw, 30vw" />
              </li>
            ))}
          </ul>
        )}
        <div className="mt-16 md:mt-20" data-reveal>
          <Link href="/work" data-magnet className="btn btn-solid text-lg">
            Browse all {published.length} projects
          </Link>
        </div>
      </section>

      <section id="skills" className="border-t border-line pt-20 md:pt-28">
        <div className="shell pb-10">
          <Heading className="display text-5xl md:text-8xl">{copy.skillsHeading}</Heading>
        </div>
        <LayerStory items={stacks} skills={skills} lines={copy.layerLines} />
      </section>

      <section id="experience" className="mt-16 bg-paper py-20 md:py-28">
        <div className="shell">
          <Heading className="display text-5xl md:text-8xl">{copy.experienceHeading}</Heading>
          <div className="mt-14">
            <CareerChart
              experience={experience}
              projects={published.map((p) => ({ slug: p.slug, title: p.title, date: p.date, main: p.kind === "client" || p.kind === "product" }))}
              now={new Date().toISOString().slice(0, 7)}
            />
          </div>
          <div className="mt-16 grid gap-x-16 gap-y-16 md:mt-24 lg:grid-cols-[1.35fr_1fr]">
            <Timeline title="Work" items={jobs("work")} />
            <div className="space-y-16">
              <Timeline title="Leadership" items={jobs("leadership")} />
              <Timeline title="Education" items={jobs("education")} />
            </div>
          </div>
        </div>
      </section>

      {services.length > 0 && (
        <section id="services" className="py-20 md:py-28">
          <div className="shell">
            <Heading className="display max-w-[14ch] text-5xl md:text-8xl">{copy.servicesHeading}</Heading>
          </div>
          <ul className="mt-14 border-b border-line">
            {services.map((s, i) => (
              <li key={s.title} data-layer={LAYERS[i % LAYERS.length]} className="fill-row group border-t border-line">
                <div className="shell grid items-center gap-x-12 gap-y-3 py-9 md:grid-cols-[1.2fr_1fr_3.5rem] md:py-12" data-reveal>
                  <h3 className="display-sm text-3xl transition-transform duration-500 ease-glide md:text-5xl md:group-hover:translate-x-4">{s.title}</h3>
                  <p className="fill-soft text-lg text-ink-soft">{s.body}</p>
                  <StarMark className="hidden size-14 -rotate-90 scale-0 transition-transform duration-700 ease-glide group-hover:rotate-90 group-hover:scale-100 md:block" />
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section id="about" className="bg-paper py-20 md:py-28">
        <div className="shell grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.9fr]">
          <Heading className="display h-fit text-5xl md:text-7xl lg:sticky lg:top-28">{copy.aboutHeading}</Heading>
          <div>
            <LitText text={profile.about} className="space-y-6 text-2xl font-medium leading-snug md:text-[2.1rem] md:leading-[1.32]" />
            <dl className="mt-14 grid gap-8 border-t border-line pt-8 sm:grid-cols-3" data-reveal>
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-ink-soft">{f.label}</dt>
                  <dd className="display text-6xl tabular-nums md:text-7xl" data-count={f.n}>
                    {f.n}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 flex flex-wrap gap-4" data-reveal>
              {profile.cv && (
                <a href={profile.cv} data-magnet className="btn btn-solid">
                  Download CV
                </a>
              )}
              {profile.socials.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="me noopener" data-magnet className="btn btn-line">
                  {s.label}
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
