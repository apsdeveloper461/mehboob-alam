import { notFound } from "next/navigation";
import { CaseStudy } from "@/components/site/case-study";
import { requireAdmin } from "@/lib/auth";
import { readContentFresh } from "@/lib/content";

export const metadata = { title: "Preview" };

/** A project page as visitors will see it, drafts included. */
export default async function PreviewPage({ params }: { params: Promise<{ slug: string }> }) {
  await requireAdmin();
  const { slug } = await params;
  const { projects } = await readContentFresh();
  const project = projects.find((p) => p.slug === slug);
  if (!project) notFound();
  return (
    <>
      <p className="sticky top-0 z-50 bg-saffron px-5 py-2.5 text-center font-semibold text-ink">
        {project.published ? "Preview of a published project." : "Preview of a draft. Only you can see this."}
      </p>
      <main>
        <CaseStudy project={project} projects={projects.filter((p) => p.published)} />
      </main>
    </>
  );
}
