import type { Metadata } from "next";
import { Heading } from "@/components/site/heading";
import { JsonLd } from "@/components/site/json-ld";
import { ToolLinks } from "@/components/site/tool-links";
import { WorkBrowser } from "@/components/site/work-browser";
import { WorkCard } from "@/components/site/work-card";
import { getContent, getPublishedProjects } from "@/lib/content";
import { toCard } from "@/lib/projects";
import { SITE_URL } from "@/lib/site";
import { toolPages } from "@/lib/tools";

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getContent();
  const projects = await getPublishedProjects();
  const title = `Projects by ${profile.name}`;
  const description = `All ${projects.length} projects by ${profile.name}: client work, own products, university projects and open-source repositories in Next.js, Node.js, Python, C# and C++.`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: "/work" },
    openGraph: { type: "website", url: "/work", title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function WorkPage() {
  const projects = await getPublishedProjects();
  const { copy } = await getContent();
  return (
    <div className="shell pb-28 pt-12 md:pt-16">
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          url: `${SITE_URL}/work`,
          name: "Projects",
          author: { "@id": `${SITE_URL}/#person` },
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: projects.length,
            itemListElement: projects.map((p, i) => ({
              "@type": "ListItem",
              position: i + 1,
              name: p.title,
              url: `${SITE_URL}/work/${p.slug}`,
            })),
          },
        }}
      />
      <Heading as="h1" className="display text-[clamp(2.8rem,14vw,4rem)] md:text-9xl">
        {copy.allWorkHeading}
      </Heading>
      {copy.allWorkIntro && <p className="mt-5 max-w-[56ch] text-xl">{copy.allWorkIntro}</p>}
      <WorkBrowser
        items={projects.map((p, i) => {
          const card = toCard(p);
          return {
            card,
            node: <WorkCard as="h2" project={card} size="sm" sizes="(max-width: 640px) 92vw, (max-width: 1024px) 46vw, 30vw" priority={i < 3} />,
          };
        })}
      />
      <section className="mt-24 border-t border-line pt-10">
        <h2 className="display-sm mb-5 text-2xl md:text-3xl">Projects by tool</h2>
        <ToolLinks tools={toolPages(projects)} label="Projects by tool" />
      </section>
    </div>
  );
}
