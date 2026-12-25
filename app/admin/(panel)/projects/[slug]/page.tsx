import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/admin/panel";
import { ProjectEditor } from "@/components/admin/project-editor";
import { requireAdmin } from "@/lib/auth";
import { fingerprint, readContentFresh } from "@/lib/content";
import type { Project } from "@/lib/content/schema";

export const metadata = { title: "Edit project" };

const blank = (): Project => ({
  slug: "",
  title: "",
  tagline: "",
  description: "",
  kind: "client",
  date: new Date().toISOString().slice(0, 7),
  role: "",
  published: false,
  featured: false,
  inHero: false,
  isFork: false,
  cover: "",
  gallery: [],
  layers: { interface: { tools: [], note: "" }, api: { tools: [], note: "" }, data: { tools: [], note: "" }, services: { tools: [], note: "" } },
  features: [],
  live: "",
  repos: [],
  video: "",
  docs: "", changed: "",
});

export default async function EditProject({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const isNew = slug === "new";
  const project = isNew ? blank() : (await readContentFresh()).projects.find((p) => p.slug === slug);
  if (!project) notFound();
  return (
    <>
      <PageTitle
        title={isNew ? "New project" : project.title}
        actions={
          <Link href="/admin/projects" className="link font-semibold">
            All projects
          </Link>
        }
      />
      <ProjectEditor key={slug} project={project} base={fingerprint(project)} isNew={isNew} />
    </>
  );
}
