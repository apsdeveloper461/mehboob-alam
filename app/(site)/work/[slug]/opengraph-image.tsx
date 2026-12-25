import { getContent } from "@/lib/content";
import { OG_SIZE, projectCard, siteCard } from "@/lib/og";
import { tileFor } from "@/lib/projects";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Project cover";
export const revalidate = 3600;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { profile, projects } = await getContent();
  const project = projects.find((p) => p.slug === slug && p.published);
  if (!project) return siteCard(profile.name, profile.headline, profile.role);
  return projectCard(project.title, project.tagline, project.cover || tileFor(project), profile.name);
}
