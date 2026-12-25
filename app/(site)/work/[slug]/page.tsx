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
  const title = `${project.title} by ${profile.name}`;
  const tools = toolsOf(project).slice(0, 5).join(", ");
  const description = `${project.tagline}${tools ? ` Built with ${tools}.` : ""}`;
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
