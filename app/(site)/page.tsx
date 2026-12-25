import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CareerChart } from "@/components/site/career-chart";
import { LayerBands } from "@/components/site/layer-bands";
import { StackExplorer } from "@/components/site/stack-explorer";
import { WorkCard } from "@/components/site/work-card";
import { getContent } from "@/lib/content";
import type { Experience } from "@/lib/content/schema";
import { tileFor, toCard } from "@/lib/projects";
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

function Entry({ e }: { e: Experience }) {
  return (
    <li className="grid gap-x-10 gap-y-2 border-t border-line py-7 md:grid-cols-[12rem_1fr_1.5fr]">
      <p className="text-ink-soft">{formatRange(e.start, e.end, e.type === "education")}</p>
      <div>
        <h4 className="text-xl font-bold leading-snug">{e.role}</h4>
        <p>{e.org}</p>
        {e.location && <p className="text-base text-ink-soft">{e.location}</p>}
      </div>
      {e.points.length > 0 && (
        <ul className="space-y-1.5">
          {e.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

const GROUPS = [
  { type: "work", title: "Work" },
  { type: "leadership", title: "Leadership" },
  { type: "education", title: "Education" },
] as const;

/** Two cards a row, with the wide one swapping sides. */
const wide = (i: number) => i % 4 === 0 || i % 4 === 3;

export default async function Home() {
  const { copy, profile, projects, experience, skills, services } = await getContent();
  const published = projects.filter((p) => p.published);
  const featured = published.filter((p) => p.featured).slice(0, 8);
  const stacks = published
    .filter((p) => p.inHero && (p.gallery.length > 0 || p.cover))
    .slice(0, 6)
    .map((p) => ({
      slug: p.slug,
      title: p.title,
      layers: p.layers,
      screen: p.gallery[0] ?? { src: p.cover, alt: p.title },
      tile: tileFor(p),
    }));
  const words = profile.headline.split(" ");
  const headline = words.length > 2 ? [words.slice(0, -1).join(" "), words.at(-1)] : [profile.headline];

  return (
    <>
      <section className="shell grid items-center gap-x-6 gap-y-6 pb-16 pt-8 lg:grid-cols-[1fr_1.12fr] lg:pb-24 lg:pt-2">
        <div className="relative z-10">
          <h1 className="display text-[clamp(2.6rem,11.6vw,4.6rem)] lg:text-[clamp(3.4rem,5.7vw,5.7rem)]">
            <span className="headline-line">{profile.name}</span>{" "}
            {headline.map((line) => (
              <span key={line} className="headline-line">
                {line}{" "}
              </span>
            ))}
          </h1>
          <p className="mt-7 max-w-[34rem] text-xl leading-relaxed">{profile.intro}</p>
          <div className="mt-9 flex flex-wrap gap-4">
            <Link href="/work" className="btn btn-solid">
              See the work
            </Link>
            <Link href="/#contact" className="btn btn-line">
              Contact me
            </Link>
          </div>
        </div>
        {stacks.length > 0 && <StackExplorer items={stacks} priority />}
      </section>

      <section id="work" className="shell py-16 md:py-24">
        <h2 className="display text-5xl md:text-7xl">{copy.workHeading}</h2>
        <div className="mt-12 grid gap-x-10 gap-y-16 md:mt-16 md:grid-cols-12 md:gap-y-24 lg:gap-x-16">
          {featured.map((p, i) => (
            <div key={p.slug} className={wide(i) ? "md:col-span-7" : "self-end md:col-span-5"}>
              <WorkCard
                project={toCard(p)}
                size={wide(i) ? "lg" : "md"}
                sizes={wide(i) ? "(max-width: 768px) 92vw, 56vw" : "(max-width: 768px) 92vw, 38vw"}
              />
            </div>
          ))}
        </div>
        <div className="mt-20">
          <Link href="/work" className="btn btn-solid">
            Browse all {published.length} projects
          </Link>
        </div>
      </section>

      <section id="experience" className="bg-paper py-20 md:py-28">
        <div className="shell">
          <h2 className="display text-5xl md:text-7xl">{copy.experienceHeading}</h2>
          <div className="mt-12">
            <CareerChart
              experience={experience}
              projects={published.map((p) => ({ slug: p.slug, title: p.title, date: p.date, main: p.kind === "client" || p.kind === "product" }))}
              now={new Date().toISOString().slice(0, 7)}
            />
          </div>
          {GROUPS.map((g) => {
            const items = experience.filter((e) => e.type === g.type);
            return items.length ? (
              <div key={g.type} className="mt-14">
                <h3 className="display-sm mb-5 text-3xl">{g.title}</h3>
                <ul className="border-b border-line">
                  {items.map((e) => (
                    <Entry key={e.id} e={e} />
                  ))}
                </ul>
              </div>
            ) : null;
          })}
        </div>
      </section>

      <section id="skills" className="pt-20 md:pt-28">
        <h2 className="shell display pb-12 text-5xl md:text-7xl">{copy.skillsHeading}</h2>
        <LayerBands skills={skills} lines={copy.layerLines} />
      </section>

      {services.length > 0 && (
        <section id="services" className="relative bg-glaze py-20 md:py-28">
          <div className="shell grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.6fr]">
            <h2 className="display text-5xl md:text-6xl">{copy.servicesHeading}</h2>
            <dl className="grid gap-x-12 gap-y-10 sm:grid-cols-2">
              {services.map((s) => (
                <div key={s.title}>
                  <dt className="display-sm text-2xl">{s.title}</dt>
                  <dd className="mt-2 text-ink-soft">{s.body}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      )}

      <section id="about" className="relative bg-paper py-20 md:py-28">
        <div className="shell grid items-center gap-x-20 gap-y-14 md:grid-cols-[1fr_1.35fr]">
          {profile.photo && (
            <div className="relative mr-6 max-w-md md:mr-0">
              <span className="absolute inset-0 translate-x-6 translate-y-6 bg-pomegranate" />
              <span className="absolute inset-0 translate-x-4 translate-y-4 bg-saffron" />
              <span className="absolute inset-0 translate-x-2 translate-y-2 bg-turquoise" />
              <Image
                src={profile.photo}
                alt={profile.photoAlt || profile.name}
                width={642}
                height={702}
                sizes="(max-width: 768px) 80vw, 34vw"
                className="relative aspect-[10/11] w-full object-cover object-top"
              />
            </div>
          )}
          <div>
            <h2 className="display text-5xl md:text-7xl">{copy.aboutHeading}</h2>
            <div className="mt-7 max-w-[60ch] space-y-5 text-xl leading-relaxed">
              {profile.about.split(/\n{2,}/).map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <div className="mt-9 flex flex-wrap gap-4">
              {profile.cv && (
                <a href={profile.cv} className="btn btn-solid">
                  Download CV
                </a>
              )}
              {profile.socials.map((s) => (
                <a key={s.url} href={s.url} target="_blank" rel="me noopener" className="btn btn-line">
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
