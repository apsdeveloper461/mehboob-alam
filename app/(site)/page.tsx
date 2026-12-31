import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { BookCall } from "@/components/site/book-call";
import { CareerChart } from "@/components/site/career-chart";
import { FilmPlayer, WatchButton } from "@/components/site/film";
import { Heading } from "@/components/site/heading";
import { Headline } from "@/components/site/headline";
import { JsonLd } from "@/components/site/json-ld";
import { LayerStory } from "@/components/site/layer-story";
import { LitText } from "@/components/site/lit-text";
import { Marquee } from "@/components/site/marquee";
import { Odometer } from "@/components/site/odometer";
import { Portrait } from "@/components/site/portrait";
import { ProjectReel } from "@/components/site/project-reel";
import { Roll } from "@/components/site/roll";
import { StarField } from "@/components/site/star-field";
import { StackedWork } from "@/components/site/stacked-work";
import { StarMark } from "@/components/site/star-mark";
import { Sheets, WorkPanel } from "@/components/site/work-card";
import { getContent } from "@/lib/content";
import { LAYERS, type Experience } from "@/lib/content/schema";
import { FILMS_ADDED, INTRO } from "@/lib/films";
import { toCard } from "@/lib/projects";
import { absolute, formatRange, SITE_URL } from "@/lib/site";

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

/** How many projects get a full panel. */
const PANELS = 5;
/** How many of the others slide past in the two rows under them. */
const REEL = 20;

export default async function Home() {
  const { copy, offer, profile, projects, experience, skills, services, updatedAt } = await getContent();
  const published = projects.filter((p) => p.published);
  const featured = published.filter((p) => p.featured);
  const panels = featured.slice(0, PANELS);
  // Other selected work first, then client work and products, then the rest.
  const rank = (p: (typeof published)[number]) => (p.featured ? 0 : p.kind === "client" || p.kind === "product" ? 1 : p.kind === "university" ? 2 : 3);
  const reel = published
    .filter((p) => p.cover && !panels.includes(p))
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, REEL)
    .map((p) => ({ slug: p.slug, title: p.title, cover: p.cover }));
  const stacks = published
    .filter((p) => p.inHero && (p.gallery.length > 0 || p.cover))
    .slice(0, 6)
    .map((p) => ({ slug: p.slug, title: p.title, layers: p.layers, screen: p.gallery[0] ?? { src: p.cover, alt: p.title } }));
  const jobs = (type: Experience["type"]) => experience.filter((e) => e.type === type);
  const repositories = new Set(published.flatMap((p) => p.repos.map((r) => r.url))).size;
  const facts = [
    { n: published.length, label: "projects on this site" },
    { n: published.filter((p) => p.kind === "client").length, label: "built for clients" },
    { n: Object.values(skills).flat().length, label: "tools I work with" },
  ].filter((f) => f.n > 0);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "ProfilePage",
          url: SITE_URL,
          dateModified: updatedAt,
          isPartOf: { "@id": `${SITE_URL}/#website` },
          mainEntity: { "@id": `${SITE_URL}/#person` },
          video: {
            "@type": "VideoObject",
            "@id": `${SITE_URL}/#film`,
            name: INTRO.title,
            description: INTRO.description,
            thumbnailUrl: absolute(INTRO.cover),
            contentUrl: absolute(INTRO.src),
            uploadDate: FILMS_ADDED,
            duration: `PT${INTRO.seconds}S`,
            inLanguage: "en",
            creator: { "@id": `${SITE_URL}/#person` },
          },
        }}
      />
      <div className="relative overflow-clip">
      <StarField className="star-field" />
      <section className="shell relative grid items-center gap-x-10 gap-y-12 pb-14 pt-6 md:grid-cols-[1.25fr_1fr] md:pt-10 lg:min-h-[calc(100dvh-10rem)] lg:pb-20 lg:pt-4">
        <div className="hero-copy relative z-10">
          <Headline name={profile.name} line={profile.headline} />
          <p className="mt-6 max-w-[34rem] text-lg leading-relaxed sm:text-xl sm:leading-relaxed md:text-lg lg:mt-7 lg:text-xl lg:leading-relaxed">{profile.intro}</p>
          <div className="mt-8 flex flex-wrap gap-x-4 gap-y-5 lg:mt-9">
            <Link href="/work" data-magnet className="btn btn-solid">
              <Roll>See the work</Roll>
            </Link>
            <BookCall className="btn btn-line" />
            <WatchButton length={INTRO.length} look="btn-line" />
          </div>
        </div>
        {profile.photo && (
          <Portrait photo={profile.photo} alt={profile.photoAlt || profile.name} work={featured.filter((p) => p.cover).map(toCard)} />
        )}
      </section>
      </div>

      <Marquee skills={skills} />

      <section className="shell pt-16 md:pt-28">
        <div className="mb-9 grid items-end gap-x-16 gap-y-5 md:mb-14 xl:grid-cols-[auto_1fr]">
          <Heading className="display text-[clamp(2.6rem,12.5vw,3.4rem)] md:text-7xl">Meet me in one minute</Heading>
          <p className="max-w-[46ch] text-xl leading-snug xl:max-w-[30ch]" data-reveal>
            {INTRO.description}
          </p>
        </div>
        {/* No reveal here: the watch button brings people straight to a film that is already playing. */}
        <div id="film" className="scroll-mb-10">
          <Sheets layers={[...LAYERS]} className="sheets-out">
            <FilmPlayer title={INTRO.title} film={INTRO} className="aspect-video">
              <Image src={INTRO.cover} alt="Hi, I'm Mehboob. Full-stack AI engineer." fill quality={90} sizes="(max-width: 1376px) 92vw, 1264px" className="object-cover" />
            </FilmPlayer>
          </Sheets>
        </div>
      </section>

      <section id="work" className="pt-16 md:pt-28">
        <div className="shell">
        <Heading className="display mb-9 text-[clamp(2.6rem,12.5vw,3.4rem)] md:mb-16 md:text-8xl">{copy.workHeading}</Heading>
        <StackedWork>
          {panels.map((p) => (
            <WorkPanel key={p.slug} project={toCard(p)} role={p.role} />
          ))}
        </StackedWork>
        </div>
        <div className="shell mt-20 flex flex-wrap items-end justify-between gap-x-10 gap-y-7 md:mt-32">
          <h3 className="flex flex-wrap items-end gap-x-6 gap-y-2">
            <Odometer value={published.length} className="display text-[clamp(6rem,30vw,8rem)] md:text-[13rem]" />
            <span className="display-sm max-w-[15ch] pb-[0.4em] text-2xl md:text-4xl">
              projects{repositories > published.length && `, with code from ${repositories} repositories`}
            </span>
          </h3>
          <Link href="/work" data-magnet className="btn btn-solid text-lg md:mb-8">
            <Roll>Browse all projects</Roll>
          </Link>
        </div>
        {reel.length > 5 && (
          <div className="mt-8 md:mt-10">
            <ProjectReel items={reel} />
          </div>
        )}
      </section>

      <section id="skills" className="pt-20 md:pt-32">
        <div className="shell pb-6 md:pb-10">
          <Heading className="display text-[clamp(2.6rem,12.5vw,3.4rem)] md:text-8xl">{copy.skillsHeading}</Heading>
        </div>
        <LayerStory items={stacks} skills={skills} lines={copy.layerLines} />
      </section>

      <section id="experience" className="open-up mt-16 bg-paper py-16 md:py-28">
        <div className="shell">
          <Heading className="display text-[clamp(2.6rem,12.5vw,3.4rem)] md:text-8xl">{copy.experienceHeading}</Heading>
          <div className="lg:mt-14">
            <CareerChart
              experience={experience}
              projects={published.map((p) => ({ slug: p.slug, title: p.title, date: p.date, main: p.kind === "client" || p.kind === "product" }))}
              now={new Date().toISOString().slice(0, 7)}
            />
          </div>
          <div className="mt-10 grid gap-x-16 gap-y-14 md:mt-14 lg:mt-24 lg:grid-cols-[1.35fr_1fr]">
            <Timeline title="Work" items={jobs("work")} />
            <div className="space-y-16">
              <Timeline title="Leadership" items={jobs("leadership")} />
              <Timeline title="Education" items={jobs("education")} />
            </div>
          </div>
        </div>
      </section>

      {services.length > 0 && (
        <section id="services" className="py-16 md:py-28">
          <div className="shell">
            <Heading className="display max-w-[14ch] text-[clamp(2.6rem,12.5vw,3.4rem)] md:text-8xl">{copy.servicesHeading}</Heading>
          </div>
          <ul className="mt-9 border-b border-line md:mt-14">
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
          <div className="shell mt-10 flex flex-wrap items-center gap-x-6 gap-y-4 md:mt-14" data-reveal>
            {offer.homeLine && <p className="text-xl">{offer.homeLine}</p>}
            <Link href="/hire" data-magnet className="btn btn-line">
              <Roll>See packages and prices</Roll>
            </Link>
          </div>
        </section>
      )}

      <section id="about" className="open-up bg-paper py-16 md:py-28">
        <div className="shell grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.9fr]">
          <Heading className="display h-fit text-[clamp(2.6rem,12.5vw,3.4rem)] md:text-7xl lg:sticky lg:top-28">{copy.aboutHeading}</Heading>
          <div>
            <LitText text={profile.about} className="space-y-5 text-[1.3rem] font-medium leading-normal md:space-y-7 md:text-[1.8rem] md:leading-[1.38]" />
            {profile.focus.length > 0 && (
              <ul className="chips mt-10 flex flex-wrap gap-2.5" aria-label="Main areas of work" data-reveal>
                {profile.focus.map((f, i) => (
                  <li key={f} data-layer={LAYERS[i % LAYERS.length]} style={{ "--i": i } as CSSProperties} className="focus-chip">
                    {f}
                  </li>
                ))}
              </ul>
            )}
            <dl className="mt-12 grid grid-cols-3 gap-x-4 gap-y-8 border-t border-line pt-8 sm:gap-x-8" data-reveal>
              {facts.map((f) => (
                <div key={f.label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 text-sm leading-snug text-ink-soft sm:text-base">{f.label}</dt>
                  <dd className="display text-5xl tabular-nums sm:text-6xl md:text-7xl" data-count={f.n}>
                    {f.n}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-12 flex flex-wrap gap-4" data-reveal>
              {profile.cv && (
                <a href={profile.cv} data-magnet className="btn btn-solid">
                  <Roll>Download CV</Roll>
                </a>
              )}
              {profile.socials.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="me noopener" data-magnet className="btn btn-line">
                  <Roll>{s.label}</Roll>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
