import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CaseStudy } from "@/components/site/case-study";
import { getContent, getPublishedProjects } from "@/lib/content";
import { toolsOf } from "@/lib/projects";

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getPublishedProjects()).map((p) => ({ slug: p.slug }));
}

const find = async (slug: string) => (await getPublishedProjects()).find((p) => p.slug === slug);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const project = await find((await params).slug);
  if (!project) return {};
  const { profile } = await getContent();
  const main = toolsOf(project).slice(0, 2).join(" and ");
  const long = `${project.title}: ${main} project by ${profile.name}`;
  // Search results cut a title off after about 65 letters.
  const title = main && long.length <= 68 ? long : `${project.title} by ${profile.name}`;
  const opening = project.description.split(/(?<=[.!?])\s/)[0];
  const built = (n: number) => (n ? ` Built with ${toolsOf(project).slice(0, n).join(", ")}.` : "");
  // The fullest version that search results show without cutting it off.
  const options = [`${project.tagline} ${opening}${built(5)}`, `${project.tagline}${built(5)}`, `${project.tagline}${built(3)}`, project.tagline];
  const description = options.find((o) => o.length <= 165) ?? project.tagline;
  return {
    title: { absolute: title },
    description,
    keywords: [project.title, ...toolsOf(project), profile.name],
    alternates: { canonical: `/work/${project.slug}` },
    openGraph: { type: "article", url: `/work/${project.slug}`, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function ProjectPage({ params }: Props) {
  const { slug } = await params;
  const projects = await getPublishedProjects();
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();

  return <CaseStudy project={project} projects={projects} />;
}
