import type { Project } from "./content/schema";
import { toolsOf } from "./projects";

/** A tool gets a page of its own once this many published projects use it. */
const ENOUGH = 3;

export type Tool = { name: string; slug: string; projects: Project[] };

export const toolSlug = (name: string) =>
  name
    .toLowerCase()
    .replace(/\+/g, "p")
    .replace(/#/g, "sharp")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Tools used in several projects, the most used first. */
export function toolPages(published: Project[]): Tool[] {
  const found = new Map<string, Tool>();
  for (const project of published) {
    for (const name of toolsOf(project)) {
      const slug = toolSlug(name);
      const tool = found.get(slug) ?? { name, slug, projects: [] };
      if (!tool.projects.includes(project)) tool.projects.push(project);
      found.set(slug, tool);
    }
  }
  return [...found.values()].filter((t) => t.slug && t.projects.length >= ENOUGH).sort((a, b) => b.projects.length - a.projects.length || a.name.localeCompare(b.name));
}
