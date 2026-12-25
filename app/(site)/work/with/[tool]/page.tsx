import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { CSSProperties } from "react";
import { Heading } from "@/components/site/heading";
import { JsonLd } from "@/components/site/json-ld";
import { ToolLinks } from "@/components/site/tool-links";
import { WorkCard } from "@/components/site/work-card";
import { getContent, getPublishedProjects } from "@/lib/content";
import { toCard } from "@/lib/projects";
import { SITE_URL } from "@/lib/site";
import { toolPages } from "@/lib/tools";

type Props = { params: Promise<{ tool: string }> };

const all = async () => toolPages(await getPublishedProjects());

export async function generateStaticParams() {
  return (await all()).map((t) => ({ tool: t.slug }));
}

/** "Mama & Mini, FeastPop and Prodexa" */
const listed = (names: string[]) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { tool: slug } = await params;
  const tool = (await all()).find((t) => t.slug === slug);
  if (!tool) return {};
  const { profile } = await getContent();
  const title = `${tool.name} projects by ${profile.name}`;
  const describe = (n: number) => `${tool.projects.length} projects ${profile.name} built with ${tool.name}, including ${listed(tool.projects.slice(0, n).map((p) => p.title))}. See the screens and the code.`;
  const description = [3, 2].map(describe).find((d) => d.length <= 165) ?? describe(1);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `/work/with/${slug}` },
    openGraph: { type: "website", url: `/work/with/${slug}`, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ToolPage({ params }: Props) {
  const { tool: slug } = await params;
  const tools = await all();
  const tool = tools.find((t) => t.slug === slug);
  if (!tool) notFound();
  const url = `${SITE_URL}/work/with/${slug}`;
  const others = tools.filter((t) => t !== tool);

  return (
    <div className="shell pb-28 pt-8 md:pt-12">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "CollectionPage",
              url,
              name: `${tool.name} projects`,
              author: { "@id": `${SITE_URL}/#person` },
              mainEntity: {
                "@type": "ItemList",
                numberOfItems: tool.projects.length,
                itemListElement: tool.projects.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.title, url: `${SITE_URL}/work/${p.slug}` })),
              },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "All work", item: `${SITE_URL}/work` },
                { "@type": "ListItem", position: 3, name: tool.name, item: url },
              ],
            },
          ],
        }}
      />
      <Link href="/work" className="underline-grow inline-block py-2 text-ink-soft">
        All work
      </Link>
      <Heading as="h1" className="display mt-4 text-[clamp(2.4rem,9vw,7rem)]">
        {`${tool.name} projects`}
      </Heading>
      <p className="mt-5 max-w-[56ch] text-xl">
        {tool.projects.length} projects I built with {tool.name}, from {tool.projects[0].title} to {tool.projects.at(-1)!.title}.
      </p>
      <ul className="mt-12 grid gap-x-10 gap-y-14 sm:grid-cols-2 lg:grid-cols-3">
        {tool.projects.map((p, i) => (
          <li key={p.slug} data-reveal="tip" style={{ "--i": i % 3 } as CSSProperties}>
            <WorkCard as="h2" project={toCard(p)} size="sm" sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw" priority={i < 3} />
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <section className="mt-20 border-t border-line pt-10">
          <h2 className="display-sm mb-5 text-2xl">Projects by other tools</h2>
          <ToolLinks tools={others} label="Projects by other tools" />
        </section>
      )}
    </div>
  );
}
