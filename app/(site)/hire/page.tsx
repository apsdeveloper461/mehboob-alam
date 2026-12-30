import type { Metadata } from "next";
import Link from "next/link";
import { BookCall } from "@/components/site/book-call";
import { CalInline } from "@/components/site/cal-inline";
import { Heading } from "@/components/site/heading";
import { JsonLd } from "@/components/site/json-ld";
import { Roll } from "@/components/site/roll";
import { SiteCheck } from "@/components/site/site-check";
import { StarMark } from "@/components/site/star-mark";
import { WorkCard } from "@/components/site/work-card";
import { getContent, getPublishedProjects } from "@/lib/content";
import { LAYERS } from "@/lib/content/schema";
import { BOOKING_URL, CALL_MINUTES, CARE_PLAN, CLIENTS, INDUSTRIES, LAUNCH_NOTE, MONTHLY_DEVELOPER, PACKAGE_GROUPS, PACKAGES, PRODUCT_PLAN, QUESTIONS, STEPS } from "@/lib/offer";
import { toCard } from "@/lib/projects";
import { SITE_URL } from "@/lib/site";

const TITLE = "Websites, apps, MVPs and AI for businesses of every size";
const DESCRIPTION = `Fixed-price websites, MVPs, mobile apps, custom platforms and AI integrations for small businesses, startups and companies in any field. Book a free ${CALL_MINUTES}-minute call.`;

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getContent();
  const title = `Hire ${profile.name}: ${TITLE.toLowerCase()}`;
  return {
    title: { absolute: title },
    description: DESCRIPTION,
    alternates: { canonical: "/hire" },
    openGraph: { type: "website", url: "/hire", title, description: DESCRIPTION },
    twitter: { card: "summary_large_image", title, description: DESCRIPTION },
  };
}

export default async function HirePage() {
  const projects = await getPublishedProjects();
  const proof = projects.filter((p) => p.featured && p.cover).slice(0, 3);

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebPage",
          url: `${SITE_URL}/hire`,
          name: TITLE,
          description: DESCRIPTION,
          isPartOf: { "@id": `${SITE_URL}/#website` },
          mainEntity: {
            "@type": "OfferCatalog",
            name: "Packages",
            itemListElement: PACKAGES.map((p) => ({
              "@type": "Offer",
              name: p.name,
              description: p.gets,
              priceCurrency: "USD",
              price: p.price.replace(/[^\d]/g, ""),
              seller: { "@id": `${SITE_URL}/#person` },
            })),
          },
        }}
      />

      <section className="shell pb-16 pt-10 md:pb-24 md:pt-16">
        <Heading as="h1" className="display max-w-[16ch] text-[clamp(2.6rem,11vw,3.6rem)] md:text-8xl">
          {TITLE}
        </Heading>
        <p className="mt-7 max-w-[44ch] text-xl leading-relaxed md:text-2xl md:leading-relaxed" data-reveal>
          A fixed price before any work starts. Quick wins go live in one to three weeks, full products in four to eight, with a preview every week.
        </p>
        <div className="mt-9 flex flex-wrap gap-x-4 gap-y-5" data-reveal>
          <BookCall />
          <Link href="#packages" data-magnet className="btn btn-line">
            <Roll>See the prices</Roll>
          </Link>
        </div>
      </section>

      <section id="packages" aria-labelledby="packages-heading" className="scroll-mt-20">
        <div className="shell">
          <h2 id="packages-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
            Pick what you need
          </h2>
          <p className="mt-4 max-w-[52ch] text-lg text-ink-soft" data-reveal>
            Every package has one price, agreed in writing before work starts. Not sure which fits? The free call sorts it out.
          </p>
          <p className="mt-3 font-semibold" data-reveal>{LAUNCH_NOTE}</p>
        </div>
        <div className="shell mt-10" data-reveal>
          <div className="grid gap-4 rounded-xl bg-paper p-7 md:grid-cols-[1fr_auto] md:items-center md:p-9">
            <div>
              <h3 className="text-2xl font-bold">Bigger project? Start with a {PRODUCT_PLAN.name}</h3>
              <p className="mt-2 max-w-[56ch] text-lg text-ink-soft">
                {PRODUCT_PLAN.gets}. {PRODUCT_PLAN.credit}
              </p>
            </div>
            <p className="flex items-baseline gap-3 md:flex-col md:items-end md:gap-1">
              <span className="display text-5xl tabular-nums">{PRODUCT_PLAN.price}</span>
              <s className="text-lg text-ink-soft tabular-nums">
                <span className="sr-only">Regular price </span>
                {PRODUCT_PLAN.regular}
              </s>
            </p>
          </div>
        </div>
        {PACKAGE_GROUPS.map((group, g) => (
          <div key={group.title} className="mt-12 md:mt-16">
            <div className="shell flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2" data-reveal>
              <h3 className="text-2xl font-bold md:text-3xl">{group.title}</h3>
              <p className="text-lg text-ink-soft">{group.intro}</p>
            </div>
            <ul className="mt-5 border-b border-line md:mt-6">
              {group.packages.map((p, i) => (
                <li key={p.name} id={p.id} data-layer={LAYERS[(g * group.packages.length + i) % LAYERS.length]} className="fill-row group scroll-mt-24 border-t border-line">
                  <div className="shell grid gap-x-12 gap-y-5 py-9 md:grid-cols-[1.25fr_1fr_auto] md:items-center md:py-12" data-reveal>
                    <div>
                      <p className="fill-soft mb-2 text-ink-soft">{p.audience}</p>
                      <h4 className="display-sm text-3xl md:text-5xl">{p.name}</h4>
                      {p.main && <p className="mt-2 font-semibold">Most small businesses start here</p>}
                      <p className="fill-soft mt-3 max-w-[38ch] text-lg text-ink-soft">{p.gets}</p>
                    </div>
                    <ul className="fill-soft space-y-1.5 text-lg text-ink-soft">
                      {p.includes.map((line) => (
                        <li key={line} className="flex gap-3">
                          <StarMark className="mt-1.5 size-4 shrink-0" />
                          {line}
                        </li>
                      ))}
                    </ul>
                    <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1 md:flex-col md:items-end md:gap-1 md:text-right">
                      {p.price.startsWith("from ") && <span className="fill-soft text-lg text-ink-soft">from</span>}
                      <span className="display text-5xl tabular-nums md:text-7xl">{p.price.replace(/^from /, "")}</span>
                      <s className="fill-soft text-lg text-ink-soft tabular-nums">
                        <span className="sr-only">Regular price </span>
                        {p.regular.replace(/^from /, "")}
                      </s>
                      <span className="fill-soft text-lg text-ink-soft">{p.time}</span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-labelledby="ongoing-heading" className="shell pt-20 md:pt-28">
        <h2 id="ongoing-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Keep it running
        </h2>
        <div className="mt-8 grid gap-6 md:mt-10 md:grid-cols-2">
          {[CARE_PLAN, MONTHLY_DEVELOPER].map((plan) => (
            <div key={plan.name} className="flex flex-col gap-3 rounded-xl bg-paper p-7 md:p-9" data-reveal>
              <h3 className="text-2xl font-bold">{plan.name}</h3>
              <p className="max-w-[40ch] text-lg text-ink-soft">{plan.gets}.</p>
              <p className="mt-auto flex flex-wrap items-baseline gap-x-3 pt-3">
                <span className="display text-4xl tabular-nums">{plan.price}</span>
                <s className="text-lg text-ink-soft tabular-nums">
                  <span className="sr-only">Regular price </span>
                  {plan.regular}
                </s>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="clients-heading" className="shell pt-20 md:pt-32">
        <h2 id="clients-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Who I build for
        </h2>
        <p className="mt-4 max-w-[60ch] text-lg text-ink-soft" data-reveal>
          From one-person shops to companies with their own teams, in any field. Work so far covers {INDUSTRIES.slice(0, -1).join(", ").toLowerCase()} and {INDUSTRIES.at(-1)?.toLowerCase()}.
        </p>
        <dl className="mt-8 grid gap-x-10 gap-y-10 sm:grid-cols-2 md:mt-12 lg:grid-cols-3">
          {CLIENTS.map((c) => (
            <div key={c.who} className="border-t-2 border-ink pt-6" data-reveal>
              <dt className="text-2xl font-bold leading-snug">{c.who}</dt>
              <dd className="mt-3 text-lg text-ink-soft">{c.problem}</dd>
              <dd className="mt-4 font-semibold">
                <a className="underline-grow" href={c.href}>
                  {c.answer}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="check" aria-labelledby="check-heading" className="shell scroll-mt-20 pt-20 md:pt-32">
        <h2 id="check-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Free website check
        </h2>
        <p className="mb-8 mt-4 max-w-[52ch] text-lg text-ink-soft md:mb-10" data-reveal>
          See in about ten seconds how fast your site loads, whether it works on phones, and whether people can book or get in touch from it.
        </p>
        <SiteCheck />
      </section>

      <section aria-labelledby="steps-heading" className="open-up mt-20 bg-paper py-16 md:mt-32 md:py-28">
        <div className="shell">
          <Heading className="display max-w-[14ch] text-[clamp(2.4rem,11vw,3.2rem)] md:text-7xl">How a project runs</Heading>
          <ol className="mt-10 grid gap-x-10 gap-y-10 md:mt-16 md:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} data-reveal>
                <span className="display block text-6xl text-cobalt tabular-nums" aria-hidden="true">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-2xl font-bold leading-snug">{s.title}</h3>
                <p className="mt-2 text-lg text-ink-soft">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="book" aria-labelledby="book-heading" className="shell scroll-mt-20 pt-20 md:pt-32">
        <h2 id="book-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Pick a time for your free call
        </h2>
        <p className="mt-4 max-w-[52ch] text-lg text-ink-soft" data-reveal>
          {CALL_MINUTES} minutes on Google Meet. Times show in your own time zone, and the invite with the link lands in your email.
        </p>
        <div className="mt-8 md:mt-10">
          <CalInline />
        </div>
        <p className="mt-4 text-ink-soft">
          Calendar not showing?{" "}
          <a className="link" href={BOOKING_URL} target="_blank" rel="noopener">
            Book on Cal.com
          </a>
        </p>
      </section>

      {proof.length > 0 && (
        <section aria-labelledby="proof-heading" className="shell pt-20 md:pt-32">
          <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
            <h2 id="proof-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
              Recent work
            </h2>
            <Link href="/work" className="underline-grow text-lg font-semibold">
              See every project
            </Link>
          </div>
          <div className="mt-8 grid gap-x-8 gap-y-14 md:mt-12 md:grid-cols-3">
            {proof.map((p) => (
              <WorkCard key={p.slug} project={toCard(p)} size="sm" sizes="(max-width: 768px) 92vw, 30vw" />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="faq-heading" className="shell pb-20 pt-20 md:pb-32 md:pt-32">
        <h2 id="faq-heading" className="display-sm text-3xl md:text-5xl" data-reveal>
          Questions clients ask
        </h2>
        <div className="mt-8 max-w-3xl border-b border-line md:mt-12">
          {QUESTIONS.map((item) => (
            <details key={item.q} className="group border-t border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-6 text-xl font-bold [&::-webkit-details-marker]:hidden">
                {item.q}
                <span aria-hidden="true" className="text-3xl font-normal leading-none transition-transform duration-300 group-open:rotate-45">
                  +
                </span>
              </summary>
              <p className="max-w-[60ch] pb-6 text-lg text-ink-soft">{item.a}</p>
            </details>
          ))}
        </div>
      </section>
    </>
  );
}
